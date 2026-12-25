// Package logx writes JSON log lines to a size-rotated file, following the
// logging skill: timestamp-first backup names, age, count and folder caps,
// and a halted state when the folder can't be cleaned. See spec.md, Logging.
package logx

import (
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// Limits are the four log caps. Whichever is hit first wins.
type Limits struct {
	MaxFileBytes   int64
	MaxAge         time.Duration
	MaxBackups     int
	MaxFolderBytes int64
}

// DefaultLimits returns the logging skill's defaults.
func DefaultLimits() Limits {
	return Limits{MaxFileBytes: 5 << 20, MaxAge: 10 * 24 * time.Hour, MaxBackups: 20, MaxFolderBytes: 50 << 20}
}

// FileInfo describes one log file for the cleanup planner.
type FileInfo struct {
	Name    string
	Size    int64
	ModTime time.Time
	// Program is the program that owns the file ("daemon").
	Program string
	Live    bool
}

// TimestampName returns the backup name for program rotated at t, with a
// "-N" suffix after the timestamp when n > 1 (two rotations in one second).
func TimestampName(t time.Time, n int, program string) string {
	stamp := t.Format("2006-01-02T150405")
	if n > 1 {
		return fmt.Sprintf("%s-%d-%s.log", stamp, n, program)
	}
	return fmt.Sprintf("%s-%s.log", stamp, program)
}

// ParseName returns the program a log file belongs to and whether it is the
// live file. ok is false for files that aren't this app's logs, so cleanup
// never touches them.
func ParseName(name string) (program string, live bool, ok bool) {
	if !strings.HasSuffix(name, ".log") {
		return "", false, false
	}
	base := strings.TrimSuffix(name, ".log")
	if len(base) > 18 && base[4] == '-' && base[10] == 'T' && base[17] == '-' {
		rest := base[18:]
		// Skip an optional "-N" collision counter.
		if i := strings.IndexByte(rest, '-'); i > 0 && isDigits(rest[:i]) {
			rest = rest[i+1:]
		}
		return rest, false, rest != ""
	}
	if strings.ContainsAny(base, "-. ") {
		return "", false, false
	}
	return base, true, true
}

func isDigits(s string) bool {
	for _, c := range s {
		if c < '0' || c > '9' {
			return false
		}
	}
	return s != ""
}

// PlanCleanup returns the names of backups to delete so the folder meets
// limits: first by age, then by count per program, then oldest-first until
// the folder fits. Live files are never chosen. overCap reports whether the
// folder is still over its cap after the plan (live files alone too big).
func PlanCleanup(files []FileInfo, limits Limits, now time.Time) (remove []string, overCap bool) {
	backups := make([]FileInfo, 0, len(files))
	var total int64
	for _, f := range files {
		total += f.Size
		if !f.Live {
			backups = append(backups, f)
		}
	}
	// Names lead with the timestamp, so sorting by name is oldest first.
	sort.Slice(backups, func(i, j int) bool { return backups[i].Name < backups[j].Name })
	gone := map[string]bool{}
	drop := func(f FileInfo) {
		if !gone[f.Name] {
			gone[f.Name] = true
			remove = append(remove, f.Name)
			total -= f.Size
		}
	}
	for _, f := range backups {
		if now.Sub(f.ModTime) > limits.MaxAge {
			drop(f)
		}
	}
	perProgram := map[string]int{}
	for i := len(backups) - 1; i >= 0; i-- {
		f := backups[i]
		if gone[f.Name] {
			continue
		}
		perProgram[f.Program]++
		if perProgram[f.Program] > limits.MaxBackups {
			drop(f)
		}
	}
	for _, f := range backups {
		if total <= limits.MaxFolderBytes {
			break
		}
		drop(f)
	}
	return remove, total > limits.MaxFolderBytes
}

// Writer is the shell: an io.Writer that appends to dir/program.log and
// rotates it. It owns folder-wide cleanup when Owner is true.
type Writer struct {
	mu       sync.Mutex
	dir      string
	program  string
	limits   Limits
	owner    bool
	file     *os.File
	size     int64
	failures int
	halted   bool
}

// Open creates dir (0700) and opens the live log for program.
//
// owner says whether this program runs folder-wide cleanup; exactly one
// program of the app should.
func Open(dir, program string, limits Limits, owner bool) (*Writer, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, fmt.Errorf("log folder: %w", err)
	}
	// MkdirAll leaves an existing folder's mode alone; logs stay private.
	if err := os.Chmod(dir, 0o700); err != nil {
		return nil, fmt.Errorf("log folder mode: %w", err)
	}
	w := &Writer{dir: dir, program: program, limits: limits, owner: owner}
	if err := w.open(); err != nil {
		return nil, err
	}
	if owner {
		w.Cleanup()
	}
	return w, nil
}

func (w *Writer) open() error {
	f, err := os.OpenFile(filepath.Join(w.dir, w.program+".log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return fmt.Errorf("open log: %w", err)
	}
	st, err := f.Stat()
	if err != nil {
		_ = f.Close()
		return fmt.Errorf("stat log: %w", err)
	}
	w.file, w.size = f, st.Size()
	return nil
}

// Write appends one line. A failed write never returns an error to the
// caller, because logging must not stop real work; after three failures in a
// row it runs cleanup, which may halt.
func (w *Writer) Write(p []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.file == nil {
		return len(p), nil
	}
	if w.size+int64(len(p)) > w.limits.MaxFileBytes {
		w.rotate()
	}
	n, err := w.file.Write(p)
	w.size += int64(n)
	if err != nil {
		w.failures++
		if w.failures >= 3 {
			w.cleanupLocked()
		}
		return len(p), nil
	}
	w.failures = 0
	return len(p), nil
}

func (w *Writer) rotate() {
	now := time.Now()
	for n := 1; n < 100; n++ {
		target := filepath.Join(w.dir, TimestampName(now, n, w.program))
		if _, err := os.Stat(target); err == nil {
			continue
		}
		_ = w.file.Close()
		if err := os.Rename(filepath.Join(w.dir, w.program+".log"), target); err != nil {
			w.failures++
		}
		if err := w.open(); err != nil {
			w.file = nil
		}
		break
	}
	if w.owner {
		w.cleanupLocked()
	}
}

// Cleanup applies PlanCleanup to the folder. It sets the halted state when
// files can't be removed or the folder stays over its cap.
func (w *Writer) Cleanup() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.cleanupLocked()
}

func (w *Writer) cleanupLocked() {
	files, err := listLogs(w.dir)
	if err != nil {
		w.halted = true
		return
	}
	remove, over := PlanCleanup(files, w.limits, time.Now())
	failed := false
	for _, name := range remove {
		if err := os.Remove(filepath.Join(w.dir, name)); err != nil && !os.IsNotExist(err) {
			failed = true
		}
	}
	w.halted = failed || over
}

// Halted reports whether logs are full and could not be cleaned.
func (w *Writer) Halted() bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.halted
}

// Dir returns the log folder.
func (w *Writer) Dir() string { return w.dir }

// Close closes the live file.
func (w *Writer) Close() error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.file == nil {
		return nil
	}
	err := w.file.Close()
	w.file = nil
	return err
}

func listLogs(dir string) ([]FileInfo, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	out := make([]FileInfo, 0, len(entries))
	for _, e := range entries {
		prog, live, ok := ParseName(e.Name())
		if !ok || e.IsDir() {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		out = append(out, FileInfo{Name: e.Name(), Size: info.Size(), ModTime: info.ModTime(), Program: prog, Live: live})
	}
	return out, nil
}

// NewLogger returns a slog.Logger that writes the skill's JSON line format
// (t, lvl, src, ev, msg) to w. level can be changed live.
func NewLogger(w io.Writer, src string, level *slog.LevelVar) *slog.Logger {
	h := slog.NewJSONHandler(w, &slog.HandlerOptions{Level: level, ReplaceAttr: replaceAttr})
	return slog.New(h).With("src", src)
}

func replaceAttr(groups []string, a slog.Attr) slog.Attr {
	if len(groups) > 0 {
		return a
	}
	switch a.Key {
	case slog.TimeKey:
		return slog.String("t", a.Value.Time().Format("2006-01-02T15:04:05.000Z07:00"))
	case slog.LevelKey:
		return slog.String("lvl", strings.ToLower(a.Value.String()))
	case "err":
		s := a.Value.String()
		if len(s) > 400 {
			s = s[:400] + "…"
		}
		return slog.String("err", s)
	}
	return a
}

// Discard returns a logger that drops everything, for tests.
func Discard() *slog.Logger {
	return slog.New(slog.NewJSONHandler(io.Discard, nil))
}
