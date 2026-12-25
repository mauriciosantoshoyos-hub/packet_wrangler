package sshkeys

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// Target is a machine to run ssh against with the user's own keys and agent.
type Target struct {
	User string
	Host string
	Port int
}

func (t Target) validate() error {
	if err := ValidateHost(t.Host); err != nil {
		return err
	}
	if t.Port < 1 || t.Port > 65535 {
		return model.Errorf(model.KindInvalid, "port must be 1 to 65535")
	}
	return ValidateUser(t.User)
}

// Remote scripts take their data on stdin, never in the command line, so
// nothing the user typed is ever parsed by the remote shell.
const (
	installScript = `umask 077; mkdir -p ~/.ssh; f=~/.ssh/authorized_keys; touch "$f"; IFS= read -r body; IFS= read -r line; ` +
		`[ ${#body} -ge 40 ] || exit 3; grep -vF -- "$body" "$f" > "$f.nm-tmp"; printf '%s\n' "$line" >> "$f.nm-tmp"; mv "$f.nm-tmp" "$f"`
	removeScript = `f=~/.ssh/authorized_keys; [ -f "$f" ] || exit 0; IFS= read -r body; [ ${#body} -ge 40 ] || exit 3; ` +
		`umask 077; grep -vF -- "$body" "$f" > "$f.nm-tmp"; mv "$f.nm-tmp" "$f"`
	listScript  = `cat ~/.ssh/authorized_keys 2>/dev/null; exit 0`
	tokenScript = `cat "${XDG_CONFIG_HOME:-$HOME/.config}/network-monitor/token"`
)

// runSSH runs script on t with stdin, using the user's normal SSH setup in
// batch mode (no password prompts: there is no terminal). A host seen for
// the first time is accepted and remembered, like a first manual connect.
func runSSH(ctx context.Context, t Target, script, stdin string) (string, error) {
	if err := t.validate(); err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ssh", "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new",
		"-o", "ConnectTimeout=10", "-p", strconv.Itoa(t.Port), "--", t.User+"@"+t.Host, script)
	cmd.Stdin = strings.NewReader(stdin)
	var out, errb limitedBuffer
	cmd.Stdout, cmd.Stderr = &out, &errb
	if err := cmd.Run(); err != nil {
		return "", sshError(errb.String(), err)
	}
	return out.String(), nil
}

func sshError(stderr string, err error) error {
	s := strings.TrimSpace(stderr)
	switch {
	case strings.Contains(s, "Permission denied"):
		return model.Errorf(model.KindUnavailable, "SSH refused your keys. Add one of your keys to the machine first (for example with ssh-copy-id in a terminal).")
	case strings.Contains(s, "Host key verification failed"), strings.Contains(s, "REMOTE HOST IDENTIFICATION HAS CHANGED"):
		return model.Errorf(model.KindUnavailable, "the machine's host key does not match known_hosts; check it in a terminal")
	case strings.Contains(s, "Could not resolve"), strings.Contains(s, "timed out"), strings.Contains(s, "No route"), strings.Contains(s, "refused"):
		return model.Errorf(model.KindUnavailable, "could not reach the machine: %s", firstLine(s))
	}
	if s == "" {
		s = err.Error()
	}
	return model.Errorf(model.KindUnavailable, "ssh failed: %s", firstLine(s))
}

func firstLine(s string) string {
	line, _, _ := strings.Cut(s, "\n")
	return line[:min(len(line), 200)]
}

// limitedBuffer keeps at most 256 KB, so a strange remote can't fill memory.
type limitedBuffer struct{ bytes.Buffer }

func (b *limitedBuffer) Write(p []byte) (int, error) {
	if room := 256<<10 - b.Len(); room > 0 {
		b.Buffer.Write(p[:min(len(p), room)])
	}
	return len(p), nil
}

// InstallLine adds line to t's authorized_keys, replacing any line with the
// same key body (so new options replace old ones).
func InstallLine(ctx context.Context, t Target, body, line string) error {
	if err := ValidateBody(body); err != nil {
		return err
	}
	if strings.ContainsAny(line, "\n\r") {
		return model.Errorf(model.KindInvalid, "key line has a line break")
	}
	_, err := runSSH(ctx, t, installScript, body+"\n"+line+"\n")
	return err
}

// RemoveKey deletes every line with body from t's authorized_keys.
func RemoveKey(ctx context.Context, t Target, body string) error {
	if err := ValidateBody(body); err != nil {
		return err
	}
	_, err := runSSH(ctx, t, removeScript, body+"\n")
	return err
}

// ListRemote returns the keys in t's authorized_keys.
func ListRemote(ctx context.Context, t Target) ([]Key, error) {
	out, err := runSSH(ctx, t, listScript, "")
	if err != nil {
		return nil, err
	}
	return ParseAuthorized(out), nil
}

// FetchToken reads the remote daemon's API token.
func FetchToken(ctx context.Context, t Target) (string, error) {
	out, err := runSSH(ctx, t, tokenScript, "")
	if err != nil {
		return "", model.Errorf(model.KindUnavailable, "could not read the daemon token on %s; is nmd installed and started there? (%v)", t.Host, err)
	}
	tok := strings.TrimSpace(out)
	if len(tok) != 64 {
		return "", model.Errorf(model.KindUnavailable, "the daemon token on %s looks wrong", t.Host)
	}
	return tok, nil
}

// ListLocal returns the public keys in dir (normally ~/.ssh), plus the
// app's tunnel key at appKey (its private key path).
func ListLocal(dir, appKey string) []Key {
	var out []Key
	entries, _ := os.ReadDir(dir)
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".pub") {
			continue
		}
		if k, ok := readPub(filepath.Join(dir, e.Name())); ok {
			k.Name = strings.TrimSuffix(e.Name(), ".pub")
			out = append(out, k)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	if k, ok := readPub(appKey + ".pub"); ok {
		k.Name, k.IsApp = filepath.Base(appKey), true
		out = append([]Key{k}, out...)
	}
	return out
}

func readPub(path string) (Key, bool) {
	b, err := os.ReadFile(path)
	if err != nil {
		return Key{}, false
	}
	return ParseLine(string(b))
}

// Generate makes a new key pair at dir/name with no passphrase (keys with a
// passphrase are made in a terminal, where it can be typed safely).
// kind is "ed25519" or "rsa".
func Generate(ctx context.Context, dir, name, kind, comment string) (Key, error) {
	if err := ValidateKeyName(name); err != nil {
		return Key{}, err
	}
	if strings.ContainsAny(comment, "\n\r\"") || len(comment) > 100 {
		return Key{}, model.Errorf(model.KindInvalid, "comment must be one line under 100 characters")
	}
	args := []string{"-q", "-t", "ed25519"}
	if kind == "rsa" {
		args = []string{"-q", "-t", "rsa", "-b", "4096"}
	} else if kind != "ed25519" {
		return Key{}, model.Errorf(model.KindInvalid, "type must be ed25519 or rsa")
	}
	path := filepath.Join(dir, name)
	if _, err := os.Stat(path); err == nil {
		return Key{}, model.Errorf(model.KindInvalid, "a key named %s already exists", name)
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return Key{}, err
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ssh-keygen", append(args, "-N", "", "-C", comment, "-f", path)...)
	if out, err := cmd.CombinedOutput(); err != nil {
		return Key{}, model.Errorf(model.KindIO, "ssh-keygen failed: %s", firstLine(string(out)))
	}
	k, ok := readPub(path + ".pub")
	if !ok {
		return Key{}, model.Errorf(model.KindIO, "ssh-keygen made no readable public key")
	}
	k.Name = name
	return k, nil
}

// Retire moves a local key pair out of dir into dir/.network-monitor-removed
// with a timestamp-first name, instead of deleting it: a removed key can
// still be put back by hand.
func Retire(dir, name string, now time.Time) (string, error) {
	if err := ValidateKeyName(name); err != nil {
		return "", err
	}
	trash := filepath.Join(dir, ".network-monitor-removed")
	if err := os.MkdirAll(trash, 0o700); err != nil {
		return "", err
	}
	stamp := now.Format("2006-01-02T150405")
	moved := false
	for _, suffix := range []string{"", ".pub"} {
		src := filepath.Join(dir, name+suffix)
		if _, err := os.Stat(src); err != nil {
			continue
		}
		if err := os.Rename(src, filepath.Join(trash, fmt.Sprintf("%s-%s%s", stamp, name, suffix))); err != nil {
			return "", err
		}
		moved = true
	}
	if !moved {
		return "", model.Errorf(model.KindNotFound, "no key named %s", name)
	}
	return trash, nil
}
