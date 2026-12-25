package logx

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
	"time"
)

func TestTimestampNames(t *testing.T) {
	at := time.Date(2026, 12, 21, 12, 39, 0, 0, time.Local)
	if got := TimestampName(at, 1, "daemon"); got != "2026-12-21T123900-daemon.log" {
		t.Fatal(got)
	}
	if got := TimestampName(at, 2, "daemon"); got != "2026-12-21T123900-2-daemon.log" {
		t.Fatal(got)
	}
	names := []string{TimestampName(at.Add(time.Hour), 1, "daemon"), TimestampName(at, 2, "daemon"), TimestampName(at, 1, "daemon")}
	sort.Strings(names)
	if names[2] != TimestampName(at.Add(time.Hour), 1, "daemon") {
		t.Fatal("names don't sort by time")
	}
	for _, n := range names {
		if p, live, ok := ParseName(n); !ok || live || p != "daemon" {
			t.Fatalf("parse %s: %s %v %v", n, p, live, ok)
		}
	}
	if p, live, ok := ParseName("daemon.log"); !ok || !live || p != "daemon" {
		t.Fatal("live name")
	}
	if _, _, ok := ParseName("notes.txt"); ok {
		t.Fatal("foreign file accepted")
	}
}

func TestPlanCleanup(t *testing.T) {
	now := time.Date(2026, 12, 25, 0, 0, 0, 0, time.UTC)
	lim := Limits{MaxFileBytes: 10, MaxAge: 48 * time.Hour, MaxBackups: 2, MaxFolderBytes: 100}
	files := []FileInfo{
		{Name: "daemon.log", Size: 10, Live: true, Program: "daemon", ModTime: now},
		{Name: "2026-12-20T000000-daemon.log", Size: 10, Program: "daemon", ModTime: now.Add(-5 * 24 * time.Hour)},
		{Name: "2026-12-24T010000-daemon.log", Size: 10, Program: "daemon", ModTime: now.Add(-23 * time.Hour)},
		{Name: "2026-12-24T020000-daemon.log", Size: 10, Program: "daemon", ModTime: now.Add(-22 * time.Hour)},
		{Name: "2026-12-24T030000-daemon.log", Size: 10, Program: "daemon", ModTime: now.Add(-21 * time.Hour)},
	}
	rm, over := PlanCleanup(files, lim, now)
	sort.Strings(rm)
	if over || len(rm) != 2 || rm[0] != "2026-12-20T000000-daemon.log" || rm[1] != "2026-12-24T010000-daemon.log" {
		t.Fatalf("remove %v over %v", rm, over)
	}
	// Folder cap: only live files fit, so every backup goes and it's still over.
	lim.MaxFolderBytes = 5
	rm, over = PlanCleanup(files, lim, now)
	if !over || len(rm) != 4 {
		t.Fatalf("cap: %v %v", rm, over)
	}
	for _, n := range rm {
		if n == "daemon.log" {
			t.Fatal("live file chosen")
		}
	}
}

func TestWriterRotatesAndFormats(t *testing.T) {
	dir := t.TempDir()
	w, err := Open(dir, "daemon", Limits{MaxFileBytes: 300, MaxAge: time.Hour, MaxBackups: 3, MaxFolderBytes: 10000}, true)
	if err != nil {
		t.Fatal(err)
	}
	defer w.Close()
	log := NewLogger(w, "daemon", new(slog.LevelVar))
	for i := 0; i < 20; i++ {
		log.Info("Something happened", "ev", "test.event", "n", i)
		time.Sleep(time.Millisecond)
	}
	entries, _ := os.ReadDir(dir)
	if len(entries) < 2 {
		t.Fatalf("no rotation: %d files", len(entries))
	}
	if len(entries) > 4 {
		t.Fatalf("backups not capped: %d files", len(entries))
	}
	b, _ := os.ReadFile(filepath.Join(dir, "daemon.log"))
	line, _, _ := bytes.Cut(b, []byte("\n"))
	var m map[string]any
	if err := json.Unmarshal(line, &m); err != nil {
		t.Fatalf("not JSON: %s", line)
	}
	for _, k := range []string{"t", "lvl", "src", "ev", "msg"} {
		if _, ok := m[k]; !ok {
			t.Fatalf("missing %s in %s", k, line)
		}
	}
	if m["lvl"] != "info" || !strings.Contains(m["t"].(string), "T") {
		t.Fatalf("bad fields %v", m)
	}
	if st, _ := os.Stat(dir); st.Mode().Perm() != 0o700 {
		t.Fatalf("folder mode %v", st.Mode().Perm())
	}
}
