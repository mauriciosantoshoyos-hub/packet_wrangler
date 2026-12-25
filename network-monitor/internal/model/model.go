// Package model holds the domain types shared by the daemon, the dashboard
// and the pure detectors. Every type here is a plain value: copy it to change
// it. See spec.md, Glossary, for what each term means.
package model

import (
	"fmt"
	"net/netip"
	"strings"
	"time"
)

// MAC is a hardware address in lower-case colon form, such as "aa:bb:cc:dd:ee:ff".
type MAC string

// ParseMAC returns the MAC for raw, accepting colon or dash separators.
// It returns an error of kind "invalid_mac" when raw is not six hex octets.
func ParseMAC(raw string) (MAC, error) {
	s := strings.ToLower(strings.ReplaceAll(strings.TrimSpace(raw), "-", ":"))
	parts := strings.Split(s, ":")
	if len(parts) != 6 {
		return "", Errorf(KindInvalid, "invalid MAC %q", raw)
	}
	for _, p := range parts {
		if len(p) != 2 || !isHex(p) {
			return "", Errorf(KindInvalid, "invalid MAC %q", raw)
		}
	}
	return MAC(s), nil
}

// MACFromBytes formats six bytes as a MAC.
func MACFromBytes(b []byte) MAC {
	if len(b) < 6 {
		return ""
	}
	return MAC(fmt.Sprintf("%02x:%02x:%02x:%02x:%02x:%02x", b[0], b[1], b[2], b[3], b[4], b[5]))
}

// OUI returns the first three octets of the MAC in upper-case hex without
// separators ("AABBCC"), the key used by the vendor table.
func (m MAC) OUI() string {
	s := strings.ToUpper(strings.ReplaceAll(string(m), ":", ""))
	if len(s) < 6 {
		return ""
	}
	return s[:6]
}

// IsLocallyAdministered reports whether the MAC is a randomized or
// software-assigned address (bit 1 of the first octet), which phones use for
// privacy and which has no real vendor.
func (m MAC) IsLocallyAdministered() bool {
	if len(m) < 2 {
		return false
	}
	var b byte
	_, err := fmt.Sscanf(string(m)[:2], "%02x", &b)
	return err == nil && b&0x02 != 0
}

func isHex(s string) bool {
	for _, c := range s {
		if !strings.ContainsRune("0123456789abcdef", c) {
			return false
		}
	}
	return true
}

// Proto is a transport protocol.
type Proto string

// Transport protocols the daemon tracks.
const (
	TCP Proto = "tcp"
	UDP Proto = "udp"
)

// Endpoint is one side of a connection.
type Endpoint struct {
	Addr netip.Addr
	Port uint16
}

// FlowKey names one conversation from this machine's point of view:
// Local is always an address of this machine.
type FlowKey struct {
	Proto  Proto
	Local  Endpoint
	Remote Endpoint
}

// Direction says whether a packet left this machine or arrived at it.
type Direction int

// Packet directions.
const (
	Outbound Direction = iota
	Inbound
)

// Program names the process that owns a socket. PID 0 means unknown.
type Program struct {
	Name string
	PID  int
}

// UnknownProgram is the program name used when no process owns a flow, or
// the daemon may not look at the owner (another user's process without
// cap_sys_ptrace).
const UnknownProgram = "(unknown)"

// ProgramTraffic is the bytes one program sent and received in one Snapshot.
type ProgramTraffic struct {
	Program  string `json:"program"`
	BytesOut uint64 `json:"bytes_out"`
	BytesIn  uint64 `json:"bytes_in"`
	Flows    int    `json:"flows"`
}

// Snapshot is this machine's traffic over one interval.
type Snapshot struct {
	Start    time.Time        `json:"start"`
	End      time.Time        `json:"end"`
	Programs []ProgramTraffic `json:"programs"`
}

// DNSQuery is one name lookup seen leaving this machine.
type DNSQuery struct {
	At      time.Time `json:"at"`
	Name    string    `json:"name"`
	Type    string    `json:"type"`
	Server  string    `json:"server"`
	Program string    `json:"program"`
}

// CleartextLogin is a login sent without encryption from this machine.
type CleartextLogin struct {
	At       time.Time `json:"at"`
	Protocol string    `json:"protocol"`
	Remote   string    `json:"remote"`
	Program  string    `json:"program"`
	// Detail says what was seen ("HTTP Basic auth header"), never the secret.
	Detail string `json:"detail"`
}

// DeviceKind is a guess at what a device is, used for its map icon.
type DeviceKind string

// Device kinds shown on the network map.
const (
	KindRouter   DeviceKind = "router"
	KindComputer DeviceKind = "computer"
	KindPhone    DeviceKind = "phone"
	KindPrinter  DeviceKind = "printer"
	KindTV       DeviceKind = "tv"
	KindIoT      DeviceKind = "iot"
	KindUnknown  DeviceKind = "unknown"
)

// Device is one machine seen on the local network.
type Device struct {
	MAC       MAC        `json:"mac"`
	IP        string     `json:"ip"`
	Vendor    string     `json:"vendor"`
	Kind      DeviceKind `json:"kind"`
	Name      string     `json:"name"`
	FirstSeen time.Time  `json:"first_seen"`
	LastSeen  time.Time  `json:"last_seen"`
	OpenPorts []uint16   `json:"open_ports"`
	Known     bool       `json:"known"`
	IsGateway bool       `json:"is_gateway"`
	IsSelf    bool       `json:"is_self"`
}

// Sighting is a device found by one scan: what the scan saw, before it is
// merged with history.
type Sighting struct {
	MAC MAC
	IP  netip.Addr
}

// AlertKind names a kind of alert.
type AlertKind string

// Alert kinds (spec: Alerts).
const (
	AlertNewDevice   AlertKind = "new_device"
	AlertPortScan    AlertKind = "port_scan"
	AlertARPSpoof    AlertKind = "arp_spoof"
	AlertRogueDHCP   AlertKind = "rogue_dhcp"
	AlertCleartext   AlertKind = "cleartext_login"
	AlertCaptureDown AlertKind = "capture_unavailable"
	AlertWeekly      AlertKind = "weekly_summary"
)

// Severity says how urgent an alert is.
type Severity string

// Alert severities.
const (
	SevInfo     Severity = "info"
	SevWarning  Severity = "warning"
	SevCritical Severity = "critical"
)

// Alert is one thing the daemon wants the user to look at.
type Alert struct {
	ID       int64     `json:"id"`
	At       time.Time `json:"at"`
	Kind     AlertKind `json:"kind"`
	Severity Severity  `json:"severity"`
	Title    string    `json:"title"`
	Detail   string    `json:"detail"`
	// Subject is what the alert is about (a MAC or an IP); with Kind it
	// suppresses repeats of the same alert within the cooldown.
	Subject string `json:"subject"`
	Read    bool   `json:"read"`
}

// ErrorKind is a short machine-readable error category.
type ErrorKind string

// Error kinds.
const (
	KindInvalid     ErrorKind = "invalid"
	KindNotFound    ErrorKind = "not_found"
	KindUnavailable ErrorKind = "unavailable"
	KindIO          ErrorKind = "io"
)

// Error is an expected failure with a kind.
type Error struct {
	Kind ErrorKind
	Msg  string
}

func (e Error) Error() string { return string(e.Kind) + ": " + e.Msg }

// Errorf returns an Error of kind with a formatted message.
func Errorf(kind ErrorKind, format string, args ...any) error {
	return Error{Kind: kind, Msg: fmt.Sprintf(format, args...)}
}
