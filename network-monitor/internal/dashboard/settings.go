// Package dashboard is the desktop app's server: it serves the Svelte UI on
// 127.0.0.1, keeps the list of machines, proxies the UI's requests to each
// machine's daemon (through an SSH tunnel for remote ones) and runs SSH key
// management. See spec.md, Dashboard.
package dashboard

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/sshkeys"
)

// LocalID is the machine ID of the machine the dashboard runs on.
const LocalID = "local"

// Machine is one machine with a daemon the dashboard can show.
type Machine struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	User        string   `json:"user"`
	Host        string   `json:"host"`
	Port        int      `json:"port"`
	DaemonPort  int      `json:"daemon_port"`
	AllowedFrom []string `json:"allowed_from"`
	// Token is the remote daemon's API token, fetched during setup. It is
	// never sent to the UI.
	Token string `json:"token,omitempty"`
}

// UI is the look-and-feel settings, kept across launches.
type UI struct {
	Tooltips bool   `json:"tooltips"`
	Theme    string `json:"theme"` // "dark" or "light"
	FontSize int    `json:"font_size"`
}

// Settings is dashboard.json.
type Settings struct {
	Machines []Machine `json:"machines"`
	UI       UI        `json:"ui"`
}

// DefaultSettings returns a fresh install's settings.
func DefaultSettings() Settings {
	return Settings{Machines: []Machine{}, UI: DefaultUI()}
}

// DefaultUI returns tooltips on, the dark theme and 15 pt text.
func DefaultUI() UI { return UI{Tooltips: true, Theme: "dark", FontSize: 15} }

// ValidateUI checks the UI settings.
func ValidateUI(u UI) error {
	if u.Theme != "dark" && u.Theme != "light" {
		return model.Errorf(model.KindInvalid, "theme must be dark or light")
	}
	if u.FontSize < 10 || u.FontSize > 24 {
		return model.Errorf(model.KindInvalid, "font size must be 10 to 24")
	}
	return nil
}

// ValidateMachine checks a machine's fields.
func ValidateMachine(m Machine) error {
	if strings.TrimSpace(m.Name) == "" || len(m.Name) > 64 {
		return model.Errorf(model.KindInvalid, "name must be 1 to 64 characters")
	}
	if err := sshkeys.ValidateHost(m.Host); err != nil {
		return err
	}
	if err := sshkeys.ValidateUser(m.User); err != nil {
		return err
	}
	if m.Port < 1 || m.Port > 65535 || m.DaemonPort < 1024 || m.DaemonPort > 65535 {
		return model.Errorf(model.KindInvalid, "ports must be valid (SSH 1-65535, daemon 1024-65535)")
	}
	for _, a := range m.AllowedFrom {
		if err := sshkeys.ValidateFrom(a); err != nil {
			return err
		}
	}
	return nil
}

// WithMachine returns s with m added or replaced (by ID).
func WithMachine(s Settings, m Machine) Settings {
	next := s
	next.Machines = slices.Clone(s.Machines)
	for i, x := range next.Machines {
		if x.ID == m.ID {
			next.Machines[i] = m
			return next
		}
	}
	next.Machines = append(next.Machines, m)
	return next
}

// WithoutMachine returns s without the machine id.
func WithoutMachine(s Settings, id string) Settings {
	next := s
	next.Machines = slices.DeleteFunc(slices.Clone(s.Machines), func(m Machine) bool { return m.ID == id })
	return next
}

// FindMachine returns the machine with id.
func FindMachine(s Settings, id string) (Machine, bool) {
	for _, m := range s.Machines {
		if m.ID == id {
			return m, true
		}
	}
	return Machine{}, false
}

// LoadSettings reads dashboard.json from dir; missing gives the defaults.
func LoadSettings(dir string) (Settings, error) {
	b, err := os.ReadFile(filepath.Join(dir, "dashboard.json"))
	if errors.Is(err, os.ErrNotExist) {
		return DefaultSettings(), nil
	}
	if err != nil {
		return DefaultSettings(), err
	}
	s := DefaultSettings()
	if err := json.Unmarshal(b, &s); err != nil {
		return DefaultSettings(), model.Errorf(model.KindInvalid, "dashboard.json is not valid JSON: %v", err)
	}
	if ValidateUI(s.UI) != nil {
		s.UI = DefaultUI()
	}
	return s, nil
}

// SaveSettings writes dashboard.json atomically (0600: it holds tokens).
func SaveSettings(dir string, s Settings) error {
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	return config.WriteFileAtomic(filepath.Join(dir, "dashboard.json"), b, 0o600)
}
