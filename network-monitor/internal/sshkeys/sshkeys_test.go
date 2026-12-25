package sshkeys

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const pub = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGq7Yy8kQx6x3Jw2m8m1Yt3qvJb4bQ2bq0N0uXb1Yt3q m@desktop"

func TestParseLine(t *testing.T) {
	k, ok := ParseLine(pub)
	if !ok || k.Type != "ssh-ed25519" || k.Comment != "m@desktop" || !strings.HasPrefix(k.Fingerprint, "SHA256:") || k.Options != "" {
		t.Fatalf("got %+v %v", k, ok)
	}
	k2, ok := ParseLine(`from="10.0.0.1",command="echo a b" ` + pub)
	if !ok || k2.Options != `from="10.0.0.1",command="echo a b"` || k2.Body != k.Body {
		t.Fatalf("options: %+v", k2)
	}
	for _, bad := range []string{"", "# comment", "ssh-ed25519", "ssh-ed25519 !!!notbase64", "garbage here"} {
		if _, ok := ParseLine(bad); ok {
			t.Fatalf("parsed %q", bad)
		}
	}
	if n := len(ParseAuthorized(pub + "\n\n# x\n" + pub + "\n")); n != 2 {
		t.Fatalf("authorized: %d", n)
	}
}

func TestTunnelLine(t *testing.T) {
	k, _ := ParseLine(pub)
	line, err := TunnelLine(k, []string{"192.168.1.10", "10.0.0.0/24"}, 47820)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`from="192.168.1.10,10.0.0.0/24"`, "restrict", "port-forwarding", `permitopen="127.0.0.1:47820"`, `command="/bin/false"`, k.Body} {
		if !strings.Contains(line, want) {
			t.Fatalf("missing %s in %s", want, line)
		}
	}
	back, ok := ParseLine(line)
	if !ok || back.Body != k.Body {
		t.Fatal("tunnel line doesn't parse back")
	}
	if _, err := TunnelLine(k, nil, 47820); err == nil {
		t.Fatal("empty allow list accepted")
	}
	if _, err := TunnelLine(k, []string{`1.2.3.4",command="sh`}, 47820); err == nil {
		t.Fatal("injection accepted")
	}
}

func TestValidators(t *testing.T) {
	for _, h := range []string{"-oProxyCommand=x", "a b", "", "host;rm"} {
		if ValidateHost(h) == nil {
			t.Errorf("host %q accepted", h)
		}
	}
	for _, h := range []string{"thinkpad.lan", "192.168.1.20", "fe80::1"} {
		if ValidateHost(h) != nil {
			t.Errorf("host %q refused", h)
		}
	}
	if ValidateUser("root;x") == nil || ValidateUser("m") != nil {
		t.Error("user validation")
	}
	if ValidateKeyName("../id") == nil || ValidateKeyName("id_ed25519.pub") == nil || ValidateKeyName("id_ed25519_work") != nil {
		t.Error("key name validation")
	}
	if ValidateBody("") == nil || ValidateBody("short") == nil {
		t.Error("body validation lets an empty match through")
	}
}

func TestRetireMovesWithTimestamp(t *testing.T) {
	dir := t.TempDir()
	_ = os.WriteFile(filepath.Join(dir, "id_test"), []byte("priv"), 0o600)
	_ = os.WriteFile(filepath.Join(dir, "id_test.pub"), []byte(pub), 0o644)
	where, err := Retire(dir, "id_test", time.Date(2026, 12, 25, 10, 0, 0, 0, time.Local))
	if err != nil {
		t.Fatal(err)
	}
	for _, n := range []string{"2026-12-25T100000-id_test", "2026-12-25T100000-id_test.pub"} {
		if _, err := os.Stat(filepath.Join(where, n)); err != nil {
			t.Fatalf("missing %s", n)
		}
	}
	if _, err := Retire(dir, "id_test", time.Now()); err == nil {
		t.Fatal("second retire succeeded")
	}
}
