// Package detect holds the pure alert detectors: port scans against this
// machine, ARP spoofing of the gateway, rogue DHCP servers, and the merge of
// device scans into history that finds new devices. Each detector takes its
// old state and an event and returns new state plus any alert; nothing here
// reads the clock or the network. See spec.md, Alerts.
package detect

import (
	"fmt"
	"maps"
	"net/netip"
	"slices"
	"sort"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// PortScanConfig tunes the port-scan detector.
type PortScanConfig struct {
	// Ports is how many distinct ports one source must probe within Window.
	Ports  int
	Window time.Duration
}

// DefaultPortScan returns 15 ports in 60 seconds: far more than any normal
// client opens to one machine, far fewer than any scanner tries.
func DefaultPortScan() PortScanConfig {
	return PortScanConfig{Ports: 15, Window: 60 * time.Second}
}

type probe struct {
	port uint16
	at   time.Time
}

// PortScanState is the recent connection attempts per source address.
type PortScanState struct {
	probes map[netip.Addr][]probe
}

// NewPortScanState returns an empty state.
func NewPortScanState() PortScanState {
	return PortScanState{probes: map[netip.Addr][]probe{}}
}

// FeedPortScan records one inbound connection attempt (a TCP SYN) from src
// to port at time at.
//
// It returns the new state and, when src has now probed cfg.Ports distinct
// ports inside cfg.Window, an alert. The source's history is cleared after
// an alert so one scan raises one alert.
func FeedPortScan(st PortScanState, cfg PortScanConfig, src netip.Addr, port uint16, at time.Time) (PortScanState, *model.Alert) {
	kept := make([]probe, 0, 16)
	for _, p := range st.probes[src] {
		if at.Sub(p.at) <= cfg.Window {
			kept = append(kept, p)
		}
	}
	kept = append(kept, probe{port: port, at: at})
	distinct := map[uint16]bool{}
	for _, p := range kept {
		distinct[p.port] = true
	}
	next := PortScanState{probes: maps.Clone(st.probes)}
	pruneOld(next.probes, cfg.Window, at)
	if len(distinct) < cfg.Ports {
		next.probes[src] = kept
		return next, nil
	}
	delete(next.probes, src)
	return next, &model.Alert{
		At: at, Kind: model.AlertPortScan, Severity: model.SevCritical, Subject: src.String(),
		Title:  fmt.Sprintf("%s is port-scanning this machine", src),
		Detail: fmt.Sprintf("%d different ports probed in %s.", len(distinct), cfg.Window),
	}
}

// pruneOld drops sources with no probe inside the window. It edits next,
// which is the caller's fresh clone, so nothing outside sees it.
func pruneOld(next map[netip.Addr][]probe, window time.Duration, at time.Time) {
	for src, ps := range next {
		if len(ps) == 0 || at.Sub(ps[len(ps)-1].at) > window {
			delete(next, src)
		}
	}
}

// ARPState is what the gateway's hardware address should be.
type ARPState struct {
	Gateway    netip.Addr
	GatewayMAC model.MAC
}

// FeedARP checks one ARP message against the learned gateway address.
//
// The first reply from the gateway teaches its MAC when none is known. A
// later message that claims the gateway's IP from a different MAC is the
// signature of ARP spoofing (a man-in-the-middle), and returns an alert.
// The learned MAC is kept, so the attacker can't teach a new one.
func FeedARP(st ARPState, senderIP netip.Addr, senderMAC model.MAC, at time.Time) (ARPState, *model.Alert) {
	if !st.Gateway.IsValid() || senderIP != st.Gateway || senderMAC == "" {
		return st, nil
	}
	if st.GatewayMAC == "" {
		return ARPState{Gateway: st.Gateway, GatewayMAC: senderMAC}, nil
	}
	if senderMAC == st.GatewayMAC {
		return st, nil
	}
	return st, &model.Alert{
		At: at, Kind: model.AlertARPSpoof, Severity: model.SevCritical, Subject: string(senderMAC),
		Title:  fmt.Sprintf("Someone is pretending to be the router (%s)", st.Gateway),
		Detail: fmt.Sprintf("The router is %s, but %s claimed its address. This is how traffic gets intercepted.", st.GatewayMAC, senderMAC),
	}
}

// DHCPState is the set of DHCP servers seen and trusted.
type DHCPState struct {
	Trusted []netip.Addr
}

// FeedDHCP checks one DHCP offer or acknowledgement from server.
//
// With no trusted server yet, the first one seen is trusted (it is almost
// always the router). Any other server returns an alert and is then added,
// so it alerts once, not on every lease.
func FeedDHCP(st DHCPState, server netip.Addr, at time.Time) (DHCPState, *model.Alert) {
	if !server.IsValid() || slices.Contains(st.Trusted, server) {
		return st, nil
	}
	next := DHCPState{Trusted: append(slices.Clone(st.Trusted), server)}
	if len(st.Trusted) == 0 {
		return next, nil
	}
	return next, &model.Alert{
		At: at, Kind: model.AlertRogueDHCP, Severity: model.SevCritical, Subject: server.String(),
		Title:  fmt.Sprintf("A second DHCP server appeared (%s)", server),
		Detail: fmt.Sprintf("Expected only %s. A rogue DHCP server can send devices to a fake router or DNS.", st.Trusted[0]),
	}
}

// MergeInput is what MergeScan needs besides the scan itself.
type MergeInput struct {
	Known     map[model.MAC]model.Device
	Sightings []model.Sighting
	At        time.Time
	Gateway   netip.Addr
	SelfMACs  []model.MAC
	Vendor    func(model.MAC) string
	// Baseline is true for the first scan ever: every device found is
	// recorded as normal and none alerts, so a fresh install doesn't flood.
	Baseline bool
}

// MergeResult is the device history after a scan.
type MergeResult struct {
	Devices map[model.MAC]model.Device
	New     []model.Device
}

// MergeScan folds one scan's sightings into device history. Devices never
// seen before are returned in New (unless the scan is the baseline).
func MergeScan(in MergeInput) MergeResult {
	out := maps.Clone(in.Known)
	if out == nil {
		out = map[model.MAC]model.Device{}
	}
	var fresh []model.Device
	for _, s := range in.Sightings {
		old, seen := out[s.MAC]
		d := old
		if !seen {
			d = model.Device{MAC: s.MAC, FirstSeen: in.At, Known: in.Baseline, Vendor: in.Vendor(s.MAC)}
		}
		d.IP = s.IP.String()
		d.LastSeen = in.At
		d.IsGateway = s.IP == in.Gateway
		d.IsSelf = slices.Contains(in.SelfMACs, s.MAC)
		if d.Vendor == "" {
			d.Vendor = in.Vendor(s.MAC)
		}
		d.Kind = GuessKind(d)
		out[s.MAC] = d
		if !seen && !in.Baseline && !d.IsSelf {
			fresh = append(fresh, d)
		}
	}
	sort.Slice(fresh, func(i, j int) bool { return fresh[i].IP < fresh[j].IP })
	return MergeResult{Devices: out, New: fresh}
}

// NewDeviceAlert returns the alert for a device seen for the first time.
func NewDeviceAlert(d model.Device, at time.Time) model.Alert {
	who := d.Vendor
	if who == "" {
		who = "unknown maker"
		if d.MAC.IsLocallyAdministered() {
			who = "private (randomized) address, often a phone"
		}
	}
	return model.Alert{
		At: at, Kind: model.AlertNewDevice, Severity: model.SevWarning, Subject: string(d.MAC),
		Title:  fmt.Sprintf("New device on the network: %s", d.IP),
		Detail: fmt.Sprintf("%s (%s). A quick port scan was started.", d.MAC, who),
	}
}
