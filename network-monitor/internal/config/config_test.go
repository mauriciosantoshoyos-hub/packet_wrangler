package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestValidate(t *testing.T) {
	if err := Validate(DefaultDaemon()); err != nil {
		t.Fatal(err)
	}
	bad := []func(*Daemon){
		func(c *Daemon) { c.IntervalSeconds = 1 },
		func(c *Daemon) { c.Port = 80 },
		func(c *Daemon) { c.ScanHours = 0 },
		func(c *Daemon) { c.StaleScanHours = 2 },
		func(c *Daemon) { c.Interface = "../eth0" },
		func(c *Daemon) { c.PortScanPorts = 2 },
	}
	for i, f := range bad {
		c := DefaultDaemon()
		f(&c)
		if Validate(c) == nil {
			t.Errorf("case %d accepted", i)
		}
	}
}

func TestLoadFallsBack(t *testing.T) {
	dir := t.TempDir()
	if c, err := LoadDaemon(dir); err != nil || c != DefaultDaemon() {
		t.Fatal("missing file should give defaults")
	}
	good := DefaultDaemon()
	good.IntervalSeconds = 9
	if err := SaveDaemon(dir, good); err != nil {
		t.Fatal(err)
	}
	if c, _ := LoadDaemon(dir); c.IntervalSeconds != 9 {
		t.Fatal("saved value not read")
	}
	_ = os.WriteFile(filepath.Join(dir, "daemon.json"), []byte("{broken"), 0o600)
	c, err := LoadDaemon(dir)
	if err == nil || c.IntervalSeconds != 9 {
		t.Fatalf("broken file should fall back to last good: %v %+v", err, c)
	}
	bad := good
	bad.IntervalSeconds = 0
	if SaveDaemon(dir, bad) == nil {
		t.Fatal("invalid config saved")
	}
}

func TestResolvePaths(t *testing.T) {
	env := map[string]string{"XDG_CONFIG_HOME": "/x/conf", "XDG_STATE_HOME": "relative/ignored"}
	p := ResolvePaths(func(k string) string { return env[k] }, "/home/m")
	if p.Config != "/x/conf/network-monitor" || p.State != "/home/m/.local/state/network-monitor" || p.Data != "/home/m/.local/share/network-monitor" {
		t.Fatalf("%+v", p)
	}
}

func TestToken(t *testing.T) {
	dir := t.TempDir()
	a, err := LoadOrCreateToken(dir)
	if err != nil || len(a) != 64 {
		t.Fatal(err, a)
	}
	b, _ := LoadOrCreateToken(dir)
	if a != b {
		t.Fatal("token changed")
	}
	st, _ := os.Stat(filepath.Join(dir, "token"))
	if st.Mode().Perm() != 0o600 {
		t.Fatalf("mode %v", st.Mode())
	}
}
