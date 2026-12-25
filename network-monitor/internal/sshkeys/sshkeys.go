// Package sshkeys manages the user's SSH keys: list and make keys in
// ~/.ssh, and list, add and remove them in a machine's authorized_keys.
// Building lines and checking input is pure; running ssh and ssh-keygen is
// the shell. See spec.md, SSH keys.
package sshkeys

import (
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"net/netip"
	"regexp"
	"strings"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// Key is a public key.
type Key struct {
	// Name is the file name without .pub ("id_ed25519"); empty for keys
	// read from a machine.
	Name        string `json:"name"`
	Type        string `json:"type"`
	Body        string `json:"body"`
	Comment     string `json:"comment"`
	Fingerprint string `json:"fingerprint"`
	// Options are the authorized_keys options in front of the key, if any.
	Options string `json:"options"`
	// IsApp marks the app's own tunnel key.
	IsApp bool `json:"is_app"`
}

func keyTypes() []string {
	return []string{"ssh-ed25519", "ssh-rsa", "ecdsa-sha2-nistp256", "ecdsa-sha2-nistp384", "ecdsa-sha2-nistp521",
		"sk-ssh-ed25519@openssh.com", "sk-ecdsa-sha2-nistp256@openssh.com"}
}

// ParseLine parses one public-key or authorized_keys line. Options before
// the key type are kept. ok is false for comments, blanks and junk.
func ParseLine(line string) (Key, bool) {
	line = strings.TrimSpace(line)
	if line == "" || strings.HasPrefix(line, "#") {
		return Key{}, false
	}
	fields := splitOutsideQuotes(line)
	for i, f := range fields {
		if !isKeyType(f) || i+1 >= len(fields) {
			continue
		}
		raw, err := base64.StdEncoding.DecodeString(fields[i+1])
		if err != nil || len(raw) < 16 {
			return Key{}, false
		}
		sum := sha256.Sum256(raw)
		return Key{
			Type: f, Body: fields[i+1], Comment: strings.Join(fields[i+2:], " "),
			Options:     strings.Join(fields[:i], " "),
			Fingerprint: "SHA256:" + strings.TrimRight(base64.StdEncoding.EncodeToString(sum[:]), "="),
		}, true
	}
	return Key{}, false
}

func isKeyType(s string) bool {
	for _, t := range keyTypes() {
		if s == t {
			return true
		}
	}
	return false
}

// splitOutsideQuotes splits on spaces that aren't inside double quotes, so
// options like command="a b" stay one field.
func splitOutsideQuotes(s string) []string {
	var out []string
	var cur strings.Builder
	quoted := false
	for _, r := range s {
		switch {
		case r == '"':
			quoted = !quoted
			cur.WriteRune(r)
		case (r == ' ' || r == '\t') && !quoted:
			if cur.Len() > 0 {
				out = append(out, cur.String())
				cur.Reset()
			}
		default:
			cur.WriteRune(r)
		}
	}
	if cur.Len() > 0 {
		out = append(out, cur.String())
	}
	return out
}

// ParseAuthorized parses a whole authorized_keys file.
func ParseAuthorized(text string) []Key {
	var out []Key
	for _, line := range strings.Split(text, "\n") {
		if k, ok := ParseLine(line); ok {
			out = append(out, k)
		}
	}
	return out
}

// TunnelLine returns the authorized_keys line for the app's tunnel key: it
// may only be used from allowed addresses, gets no shell, terminal, agent
// or X11, and may only forward to the daemon's port on that machine's
// 127.0.0.1. These options touch only this key, not the rest of SSH.
func TunnelLine(k Key, allowedFrom []string, daemonPort int) (string, error) {
	if len(allowedFrom) == 0 {
		return "", model.Errorf(model.KindInvalid, "list at least one address the dashboard connects from")
	}
	for _, a := range allowedFrom {
		if err := ValidateFrom(a); err != nil {
			return "", err
		}
	}
	return fmt.Sprintf(`from="%s",restrict,port-forwarding,permitopen="127.0.0.1:%d",command="/bin/false" %s %s %s`,
		strings.Join(allowedFrom, ","), daemonPort, k.Type, k.Body, k.Comment), nil
}

// ValidateFrom accepts an IP address or CIDR range.
func ValidateFrom(s string) error {
	if _, err := netip.ParseAddr(s); err == nil {
		return nil
	}
	if _, err := netip.ParsePrefix(s); err == nil {
		return nil
	}
	return model.Errorf(model.KindInvalid, "%q is not an IP address or range", s)
}

var (
	hostRE = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9.:-]{0,252}$`)
	userRE = regexp.MustCompile(`^[a-z_][a-z0-9_.-]{0,31}$`)
	nameRE = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$`)
)

// ValidateHost accepts a host name or IP that can't be read as an ssh
// option (no leading dash, no spaces).
func ValidateHost(h string) error {
	if !hostRE.MatchString(h) {
		return model.Errorf(model.KindInvalid, "host must be a name or IP address")
	}
	return nil
}

// ValidateUser accepts a POSIX user name.
func ValidateUser(u string) error {
	if !userRE.MatchString(u) {
		return model.Errorf(model.KindInvalid, "user must be a plain user name")
	}
	return nil
}

// ValidateKeyName accepts a key file name: letters, digits, dot, dash,
// underscore, no path.
func ValidateKeyName(n string) error {
	if !nameRE.MatchString(n) || strings.HasSuffix(n, ".pub") {
		return model.Errorf(model.KindInvalid, "key name may use letters, digits, '.', '-' and '_'")
	}
	return nil
}

// ValidateBody guards the remote edit scripts: an empty or short body would
// match every line of authorized_keys.
func ValidateBody(b string) error {
	if len(b) < 40 || strings.ContainsAny(b, " \n\t\"'") {
		return model.Errorf(model.KindInvalid, "not a public key")
	}
	return nil
}
