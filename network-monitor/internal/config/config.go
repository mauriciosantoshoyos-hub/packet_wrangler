// Package config holds the daemon's settings, their validation, the XDG
// paths both programs use, and atomic file writes. See spec.md, Settings.
package config

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// App is the folder name used under every XDG directory.
const App = "network-monitor"

// DefaultDaemonPort is where each daemon listens on 127.0.0.1.
const DefaultDaemonPort = 47820

// DefaultDashboardPort is where the dashboard listens on 127.0.0.1.
const DefaultDashboardPort = 47821

// Daemon is the daemon's settings file, daemon.json.
type Daemon struct {
	// IntervalSeconds is how often traffic is snapshotted (2–300).
	IntervalSeconds int `json:"interval_seconds"`
	// Interface to watch; empty means the default route's interface.
	Interface string `json:"interface"`
	// Port the API listens on, on 127.0.0.1 only.
	Port int `json:"port"`
	// ScanHours is how often the network is scanned for devices (1–48).
	ScanHours int `json:"scan_hours"`
	// StaleScanHours: at startup, scan right away if the last scan is older.
	StaleScanHours int `json:"stale_scan_hours"`
	// PortScanPorts is how many ports in a minute count as a port scan.
	PortScanPorts int `json:"port_scan_ports"`
	// LogDNS turns the DNS lookup log on or off.
	LogDNS bool `json:"log_dns"`
	// Debug turns on debug logging.
	Debug bool `json:"debug"`
}

// DefaultDaemon returns the settings a fresh install starts with.
func DefaultDaemon() Daemon {
	return Daemon{IntervalSeconds: 5, Port: DefaultDaemonPort, ScanHours: 6, StaleScanHours: 12, PortScanPorts: 15, LogDNS: true}
}

// Validate returns an error of kind "invalid" naming the first bad field.
func Validate(c Daemon) error {
	switch {
	case c.IntervalSeconds < 2 || c.IntervalSeconds > 300:
		return model.Errorf(model.KindInvalid, "interval_seconds must be 2 to 300")
	case c.Port < 1024 || c.Port > 65535:
		return model.Errorf(model.KindInvalid, "port must be 1024 to 65535")
	case c.ScanHours < 1 || c.ScanHours > 48:
		return model.Errorf(model.KindInvalid, "scan_hours must be 1 to 48")
	case c.StaleScanHours < c.ScanHours || c.StaleScanHours > 168:
		return model.Errorf(model.KindInvalid, "stale_scan_hours must be at least scan_hours and at most 168")
	case c.PortScanPorts < 5 || c.PortScanPorts > 1000:
		return model.Errorf(model.KindInvalid, "port_scan_ports must be 5 to 1000")
	case strings.ContainsAny(c.Interface, "/ \t\n") || len(c.Interface) > 15:
		return model.Errorf(model.KindInvalid, "interface name is not valid")
	}
	return nil
}

// Paths are the folders a program uses.
type Paths struct {
	Config string
	State  string
	Data   string
}

// ResolvePaths returns XDG paths for the app from env (a lookup like
// os.Getenv) and home.
func ResolvePaths(env func(string) string, home string) Paths {
	xdg := func(key, fallback string) string {
		if v := env(key); v != "" && filepath.IsAbs(v) {
			return filepath.Join(v, App)
		}
		return filepath.Join(home, fallback, App)
	}
	return Paths{
		Config: xdg("XDG_CONFIG_HOME", ".config"),
		State:  xdg("XDG_STATE_HOME", ".local/state"),
		Data:   xdg("XDG_DATA_HOME", ".local/share"),
	}
}

// LoadDaemon reads daemon.json from dir. A missing file gives the defaults.
// A broken or invalid file falls back to the last good copy, then to the
// defaults, and the error says why, so the daemon keeps running.
func LoadDaemon(dir string) (Daemon, error) {
	c, err := readDaemon(filepath.Join(dir, "daemon.json"))
	if err == nil {
		return c, nil
	}
	if errors.Is(err, os.ErrNotExist) {
		return DefaultDaemon(), nil
	}
	if good, gerr := readDaemon(filepath.Join(dir, "daemon.last-good.json")); gerr == nil {
		return good, fmt.Errorf("daemon.json rejected, using last good copy: %w", err)
	}
	return DefaultDaemon(), fmt.Errorf("daemon.json rejected, using defaults: %w", err)
}

func readDaemon(path string) (Daemon, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return Daemon{}, err
	}
	c := DefaultDaemon()
	if err := json.Unmarshal(b, &c); err != nil {
		return Daemon{}, model.Errorf(model.KindInvalid, "not valid JSON: %v", err)
	}
	return c, Validate(c)
}

// SaveDaemon validates c and writes it atomically, keeping a last-good copy.
func SaveDaemon(dir string, c Daemon) error {
	if err := Validate(c); err != nil {
		return err
	}
	b, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	if err := WriteFileAtomic(filepath.Join(dir, "daemon.json"), b, 0o600); err != nil {
		return err
	}
	return WriteFileAtomic(filepath.Join(dir, "daemon.last-good.json"), b, 0o600)
}

// WriteFileAtomic writes data to path via a temp file, fsync and rename, so
// a reader never sees half a file.
func WriteFileAtomic(path string, data []byte, perm os.FileMode) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
	if err != nil {
		return err
	}
	tmp := f.Name()
	defer os.Remove(tmp)
	if _, err := f.Write(data); err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Chmod(perm); err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Sync(); err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// LoadOrCreateToken returns the API token in dir/token, creating a random
// one (0600) on first run. Clients send it as a Bearer token; it keeps
// other local users and web pages out of the daemon's API.
func LoadOrCreateToken(dir string) (string, error) {
	path := filepath.Join(dir, "token")
	if b, err := os.ReadFile(path); err == nil && len(strings.TrimSpace(string(b))) >= 32 {
		return strings.TrimSpace(string(b)), nil
	}
	tok, err := NewToken()
	if err != nil {
		return "", err
	}
	return tok, WriteFileAtomic(path, []byte(tok+"\n"), 0o600)
}

// NewToken returns 32 random bytes as hex.
func NewToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
