// Package daemon is the per-machine background program: it captures this
// machine's traffic, scans the network for devices, runs the detectors and
// serves the history over a local HTTP API. One engine goroutine owns all
// mutable state; capture, scans and the API talk to it over channels.
package daemon

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/netip"
	"os"
	"path/filepath"
	"slices"
	"sync/atomic"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/capture"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/detect"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/oui"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/packet"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/procnet"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/scan"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/store"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/summary"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/traffic"
)

// Status is what the daemon reports about itself (GET /v1/status).
type Status struct {
	Version      string    `json:"version"`
	Host         string    `json:"host"`
	Started      time.Time `json:"started"`
	Iface        string    `json:"iface"`
	SelfIP       string    `json:"self_ip"`
	Subnet       string    `json:"subnet"`
	Gateway      string    `json:"gateway"`
	GatewayMAC   string    `json:"gateway_mac"`
	Capture      string    `json:"capture"` // "running", "no_permission", "error", "no_network"
	CaptureError string    `json:"capture_error"`
	Dropped      uint64    `json:"dropped"`
	LastScan     time.Time `json:"last_scan"`
	Scanning     bool      `json:"scanning"`
	NextScan     time.Time `json:"next_scan"`
	Interval     int       `json:"interval_seconds"`
	LogsHalted   bool      `json:"logs_halted"`
	LogDir       string    `json:"log_dir"`
	Vendors      int       `json:"vendors"`
	Ptrace       bool      `json:"can_see_all_programs"`
}

// Deps is everything the engine needs from the shell.
type Deps struct {
	DB       *sql.DB
	Log      *slog.Logger
	Level    *slog.LevelVar
	Paths    config.Paths
	ProcRoot string
	Version  string
	Halted   func() bool
	LogDir   string
}

// Engine is the running daemon: the shared, read-mostly parts the API uses.
type Engine struct {
	deps    Deps
	status  atomic.Pointer[Status]
	cfg     atomic.Pointer[config.Daemon]
	vendors atomic.Pointer[oui.Table]
	cmds    chan command
}

type command struct {
	kind   string // "scan", "portscan", "config", "device"
	mac    model.MAC
	cfg    config.Daemon
	device model.Device
	reply  chan error
}

// NewEngine returns an engine with cfg as its starting settings.
func NewEngine(deps Deps, cfg config.Daemon) *Engine {
	e := &Engine{deps: deps, cmds: make(chan command, 16)}
	e.cfg.Store(&cfg)
	t := loadVendors(deps.Paths.Data)
	e.vendors.Store(&t)
	host, _ := os.Hostname()
	e.status.Store(&Status{Version: deps.Version, Host: host, Started: time.Now(), Capture: "starting", Interval: cfg.IntervalSeconds, LogDir: deps.LogDir})
	return e
}

func loadVendors(dataDir string) oui.Table {
	for _, p := range []string{filepath.Join(dataDir, oui.FileName), "/usr/share/ieee-data/oui.csv"} {
		f, err := os.Open(p)
		if err != nil {
			continue
		}
		t, err := oui.ParseIEEECSV(f)
		_ = f.Close()
		if err == nil {
			return t
		}
	}
	return oui.Builtin()
}

// Status returns the current status.
func (e *Engine) Status() Status { return *e.status.Load() }

// Config returns the current settings.
func (e *Engine) Config() config.Daemon { return *e.cfg.Load() }

// send passes a command to the engine goroutine and waits for its answer.
func (e *Engine) send(ctx context.Context, c command) error {
	c.reply = make(chan error, 1)
	select {
	case e.cmds <- c:
	case <-ctx.Done():
		return ctx.Err()
	}
	select {
	case err := <-c.reply:
		return err
	case <-ctx.Done():
		return ctx.Err()
	}
}

// state is owned by the engine goroutine alone.
type state struct {
	net       NetInfo
	idx       procnet.Index
	idxAt     time.Time
	acc       traffic.Acc
	accStart  time.Time
	ports     detect.PortScanState
	arp       detect.ARPState
	dhcp      detect.DHCPState
	dnsSeen   map[traffic.DNSKey]time.Time
	flagged   map[model.FlowKey]bool
	capCancel context.CancelFunc
	scanning  bool
	lastScan  time.Time
	wallMono  time.Time // for clock-jump (resume) detection
}

type scanResult struct {
	sightings []model.Sighting
	at        time.Time
}

type portResult struct {
	mac   model.MAC
	ports []uint16
}

// Run runs the engine until ctx ends.
func (e *Engine) Run(ctx context.Context) error {
	log := e.deps.Log
	db := e.deps.DB
	packets := make(chan capture.Packet, 4096)
	scans := make(chan scanResult, 1)
	portScans := make(chan portResult, 8)
	capErrs := make(chan error, 1)

	st := state{acc: traffic.NewAcc(), accStart: time.Now(), ports: detect.NewPortScanState(),
		dnsSeen: map[traffic.DNSKey]time.Time{}, flagged: map[model.FlowKey]bool{}, wallMono: time.Now()}
	st.net = readNetInfo(e.deps.ProcRoot, e.Config().Interface)
	st.arp, st.dhcp = e.loadDetectorState(ctx, st.net)
	st.lastScan, _ = store.LastScan(ctx, db)
	if v, _ := store.GetKV(ctx, db, "first_start"); v == "" {
		_ = store.SetKV(ctx, db, "first_start", time.Now().Format(time.RFC3339))
	}
	st = e.refreshIndex(st, time.Now())
	st = e.startCapture(ctx, st, packets, capErrs)
	e.maybeUpdateVendors(ctx)

	cfg := e.Config()
	if scan.ScanDue(st.lastScan, time.Now(), hours(cfg.ScanHours), hours(cfg.StaleScanHours), true) {
		st = e.startScan(ctx, st, scans)
	}
	interval := time.NewTicker(time.Duration(cfg.IntervalSeconds) * time.Second)
	defer interval.Stop()
	house := time.NewTicker(time.Minute)
	defer house.Stop()
	e.publish(st, nil)
	log.Info("Engine started", "ev", "engine.start", "iface", st.net.Iface)

	for {
		select {
		case <-ctx.Done():
			e.flush(context.Background(), st, time.Now())
			if st.capCancel != nil {
				st.capCancel()
			}
			return nil
		case p := <-packets:
			st = e.handlePacket(ctx, st, p)
		case now := <-interval.C:
			st = e.flush(ctx, st, now)
			st = e.refreshIndex(st, now)
			e.publish(st, nil)
		case now := <-house.C:
			st = e.housekeeping(ctx, st, now, packets, capErrs, scans)
		case err := <-capErrs:
			log.Error("Packet capture stopped", "ev", "capture.error", "err", err.Error())
			st.capCancel = nil
			e.publish(st, &Status{Capture: "error", CaptureError: err.Error()})
		case r := <-scans:
			st = e.finishScan(ctx, st, r, portScans)
		case r := <-portScans:
			e.finishPortScan(ctx, r)
		case c := <-e.cmds:
			st = e.handleCommand(ctx, st, c, scans, portScans, interval)
		}
	}
}

func hours(n int) time.Duration { return time.Duration(n) * time.Hour }

func (e *Engine) loadDetectorState(ctx context.Context, n NetInfo) (detect.ARPState, detect.DHCPState) {
	arp := detect.ARPState{Gateway: n.Gateway}
	if v, _ := store.GetKV(ctx, e.deps.DB, "gateway_mac:"+n.Gateway.String()); v != "" {
		arp.GatewayMAC = model.MAC(v)
	} else {
		for _, r := range procnet.ReadARPTable(e.deps.ProcRoot) {
			if r.IP == n.Gateway {
				arp.GatewayMAC = r.MAC
				_ = store.SetKV(ctx, e.deps.DB, "gateway_mac:"+n.Gateway.String(), string(r.MAC))
			}
		}
	}
	var dhcp detect.DHCPState
	if v, _ := store.GetKV(ctx, e.deps.DB, "dhcp_trusted"); v != "" {
		var list []string
		if json.Unmarshal([]byte(v), &list) == nil {
			for _, s := range list {
				if a, err := netip.ParseAddr(s); err == nil {
					dhcp.Trusted = append(dhcp.Trusted, a)
				}
			}
		}
	}
	return arp, dhcp
}

func (e *Engine) refreshIndex(st state, now time.Time) state {
	st.idx = procnet.BuildIndex(procnet.ReadSockets(e.deps.ProcRoot), procnet.ReadOwners(e.deps.ProcRoot))
	st.idxAt = now
	return st
}

func (e *Engine) startCapture(ctx context.Context, st state, out chan<- capture.Packet, errs chan<- error) state {
	if !st.net.Valid() {
		e.publish(st, &Status{Capture: "no_network"})
		return st
	}
	src, err := capture.Open(st.net.Iface)
	if err != nil {
		kind := "error"
		if errors.Is(err, capture.ErrNoPermission) {
			kind = "no_permission"
			e.raise(ctx, model.Alert{At: time.Now(), Kind: model.AlertCaptureDown, Severity: model.SevInfo, Subject: "capture",
				Title:  "Traffic watching is off",
				Detail: "The daemon needs the cap_net_raw privilege to see traffic, DNS lookups and attacks. Device scans still work. See the README."}, 24*time.Hour)
		}
		e.deps.Log.Warn("Packet capture unavailable", "ev", "capture.unavailable", "err", err.Error())
		e.publish(st, &Status{Capture: kind, CaptureError: err.Error()})
		return st
	}
	cctx, cancel := context.WithCancel(ctx)
	st.capCancel = cancel
	go func() {
		defer src.Close()
		defer func() {
			if r := recover(); r != nil {
				errs <- fmt.Errorf("capture panic: %v", r)
			}
		}()
		if err := src.Run(cctx, out); err != nil {
			errs <- err
		}
	}()
	e.publish(st, &Status{Capture: "running"})
	e.deps.Log.Info("Packet capture started", "ev", "capture.start", "iface", st.net.Iface)
	return st
}

func (e *Engine) handlePacket(ctx context.Context, st state, p capture.Packet) state {
	f, ok := packet.Decode(p.Data)
	if !ok {
		return st
	}
	if f.HasARP {
		next, alert := detect.FeedARP(st.arp, f.ARP.SenderIP, f.ARP.SenderMAC, p.At)
		if next.GatewayMAC != st.arp.GatewayMAC {
			_ = store.SetKV(ctx, e.deps.DB, "gateway_mac:"+next.Gateway.String(), string(next.GatewayMAC))
		}
		st.arp = next
		e.raiseIf(ctx, alert, time.Hour)
		return st
	}
	if !f.HasTransport || (!p.Outgoing && !p.ToUs) {
		return st
	}
	t := f.Transport
	key := model.FlowKey{Proto: t.Proto, Local: t.Dst, Remote: t.Src}
	if p.Outgoing {
		key = model.FlowKey{Proto: t.Proto, Local: t.Src, Remote: t.Dst}
	}
	prog, st := e.owner(st, key, p.At)
	traffic.Add(st.acc, prog, key, p.Outgoing, t.Length)

	switch {
	case p.Outgoing && t.Proto == model.UDP && t.Dst.Port == 53:
		st = e.handleDNS(ctx, st, t, prog, p.At)
	case !p.Outgoing && t.Proto == model.UDP && t.Src.Port == 67:
		if r, ok := packet.ParseDHCPServerReply(t.Payload); ok {
			next, alert := detect.FeedDHCP(st.dhcp, r.ServerID, p.At)
			if len(next.Trusted) != len(st.dhcp.Trusted) {
				e.saveDHCP(ctx, next)
			}
			st.dhcp = next
			e.raiseIf(ctx, alert, time.Hour)
		}
	case !p.Outgoing && packet.IsSYNOnly(t) && !isSelf(st.net, t.Src.Addr):
		next, alert := detect.FeedPortScan(st.ports, detect.PortScanConfig{Ports: e.Config().PortScanPorts, Window: time.Minute}, t.Src.Addr, t.Dst.Port, p.At)
		st.ports = next
		e.raiseIf(ctx, alert, time.Hour)
	case p.Outgoing && t.Proto == model.TCP && len(t.Payload) > 0 && !st.flagged[key]:
		if c, ok := packet.DetectCleartextLogin(t.Dst.Port, t.Payload); ok {
			st.flagged = cloneSet(st.flagged, key)
			e.handleCleartext(ctx, c, key, prog, p.At)
		}
	}
	return st
}

func cloneSet(m map[model.FlowKey]bool, k model.FlowKey) map[model.FlowKey]bool {
	next := make(map[model.FlowKey]bool, len(m)+1)
	for key, v := range m {
		next[key] = v
	}
	next[k] = true
	return next
}

// owner finds the program for key, re-reading /proc at most once a second
// on a miss, since short connections often start between refreshes.
func (e *Engine) owner(st state, key model.FlowKey, at time.Time) (string, state) {
	if n, ok := procnet.Lookup(st.idx, key); ok {
		return n, st
	}
	if at.Sub(st.idxAt) > time.Second {
		st = e.refreshIndex(st, at)
		if n, ok := procnet.Lookup(st.idx, key); ok {
			return n, st
		}
	}
	return model.UnknownProgram, st
}

func (e *Engine) handleDNS(ctx context.Context, st state, t packet.Transport, prog string, at time.Time) state {
	if !e.Config().LogDNS {
		return st
	}
	q, ok := packet.ParseDNSQuery(t.Payload)
	if !ok {
		return st
	}
	next, log := traffic.ShouldLogDNS(st.dnsSeen, traffic.DNSKey{Name: q.Name, Program: prog}, at, time.Minute)
	st.dnsSeen = next
	if log {
		if err := store.SaveDNS(ctx, e.deps.DB, []model.DNSQuery{{At: at, Name: q.Name, Type: q.Type, Server: t.Dst.Addr.String(), Program: prog}}); err != nil {
			e.deps.Log.Error("Saving a DNS lookup failed", "ev", "store.error", "err", err.Error())
		}
	}
	return st
}

func (e *Engine) handleCleartext(ctx context.Context, c packet.Cleartext, key model.FlowKey, prog string, at time.Time) {
	remote := netip.AddrPortFrom(key.Remote.Addr, key.Remote.Port).String()
	if err := store.SaveCleartext(ctx, e.deps.DB, model.CleartextLogin{At: at, Protocol: c.Protocol, Remote: remote, Program: prog, Detail: c.Detail}); err != nil {
		e.deps.Log.Error("Saving a clear-text login failed", "ev", "store.error", "err", err.Error())
	}
	e.raise(ctx, model.Alert{At: at, Kind: model.AlertCleartext, Severity: model.SevWarning, Subject: c.Protocol + " " + key.Remote.Addr.String(),
		Title:  fmt.Sprintf("Unencrypted login: %s to %s", c.Protocol, remote),
		Detail: fmt.Sprintf("%s by %s. Anyone on the path can read it.", c.Detail, prog)}, time.Hour)
}

func (e *Engine) saveDHCP(ctx context.Context, d detect.DHCPState) {
	list := make([]string, 0, len(d.Trusted))
	for _, a := range d.Trusted {
		list = append(list, a.String())
	}
	b, _ := json.Marshal(list)
	_ = store.SetKV(ctx, e.deps.DB, "dhcp_trusted", string(b))
}

func (e *Engine) raiseIf(ctx context.Context, a *model.Alert, cooldown time.Duration) {
	if a != nil {
		e.raise(ctx, *a, cooldown)
	}
}

// raise stores a unless the same kind and subject alerted within cooldown.
func (e *Engine) raise(ctx context.Context, a model.Alert, cooldown time.Duration) {
	if dup, err := store.RecentAlertExists(ctx, e.deps.DB, a.Kind, a.Subject, a.At.Add(-cooldown)); err == nil && dup {
		return
	}
	if _, err := store.SaveAlert(ctx, e.deps.DB, a); err != nil {
		e.deps.Log.Error("Saving an alert failed", "ev", "store.error", "err", err.Error())
		return
	}
	e.deps.Log.Info("Alert raised", "ev", "alert.raised", "kind", string(a.Kind), "subject", a.Subject)
}

func (e *Engine) flush(ctx context.Context, st state, now time.Time) state {
	snap := traffic.Finish(st.acc, st.accStart, now)
	if len(snap.Programs) > 0 {
		if err := store.SaveSnapshot(ctx, e.deps.DB, snap); err != nil {
			e.deps.Log.Error("Saving traffic failed", "ev", "store.error", "err", err.Error())
		}
	}
	st.acc, st.accStart = traffic.NewAcc(), now
	return st
}

func (e *Engine) housekeeping(ctx context.Context, st state, now time.Time, packets chan<- capture.Packet, capErrs chan<- error, scans chan scanResult) state {
	// Go's monotonic clock stops during suspend; a gap means we just woke.
	if jump := now.Round(0).Sub(st.wallMono.Round(0)) - now.Sub(st.wallMono); jump > 10*time.Second {
		e.deps.Log.Info("Woke from sleep", "ev", "system.resume", "gap_s", int(jump.Seconds()))
	}
	st.wallMono = now
	n := readNetInfo(e.deps.ProcRoot, e.Config().Interface)
	if n.Iface != st.net.Iface || n.Prefix != st.net.Prefix || n.Gateway != st.net.Gateway {
		e.deps.Log.Info("Network changed", "ev", "network.changed", "iface", n.Iface, "subnet", n.Prefix.String())
		if st.capCancel != nil {
			st.capCancel()
			st.capCancel = nil
		}
		st.net = n
		st.arp, st.dhcp = e.loadDetectorState(ctx, n)
	}
	if st.capCancel == nil && now.Minute()%5 == 0 {
		st = e.startCapture(ctx, st, packets, capErrs)
	}
	cfg := e.Config()
	if !st.scanning && scan.ScanDue(st.lastScan, now, hours(cfg.ScanHours), hours(cfg.StaleScanHours), false) {
		st = e.startScan(ctx, st, scans)
	}
	if now.Minute() == 0 {
		if err := store.Prune(ctx, e.deps.DB, now); err != nil {
			e.deps.Log.Error("Pruning history failed", "ev", "store.error", "err", err.Error())
		}
		e.maybeWriteSummary(ctx, now)
	}
	e.publish(st, nil)
	return st
}

func (e *Engine) startScan(ctx context.Context, st state, out chan<- scanResult) state {
	if st.scanning || !st.net.Valid() {
		return st
	}
	st.scanning = true
	n := st.net
	proc := e.deps.ProcRoot
	go func() {
		sctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
		defer cancel()
		defer func() {
			if r := recover(); r != nil {
				out <- scanResult{at: time.Now()}
			}
		}()
		scan.Sweep(sctx, scan.Hosts(n.Prefix, n.SelfIP), 3*time.Second)
		rows := procnet.ReadARPTable(proc)
		out <- scanResult{sightings: scan.SightingsFromARP(rows, n.Iface, n.Prefix), at: time.Now()}
	}()
	e.deps.Log.Debug("Device scan started", "ev", "scan.start", "subnet", n.Prefix.String())
	e.publish(st, nil)
	return st
}

func (e *Engine) finishScan(ctx context.Context, st state, r scanResult, portScans chan<- portResult) state {
	st.scanning = false
	st.lastScan = r.at
	db := e.deps.DB
	known, err := store.Devices(ctx, db)
	if err != nil {
		e.deps.Log.Error("Reading devices failed", "ev", "store.error", "err", err.Error())
		return st
	}
	baseline, _ := store.GetKV(ctx, db, "baseline_done")
	vendors := *e.vendors.Load()
	res := detect.MergeScan(detect.MergeInput{
		Known: known, Sightings: r.sightings, At: r.at, Gateway: st.net.Gateway, SelfMACs: st.net.SelfMACs,
		Vendor: func(m model.MAC) string { return oui.Lookup(vendors, m) }, Baseline: baseline == "",
	})
	changed := make([]model.Device, 0, len(r.sightings))
	for _, s := range r.sightings {
		changed = append(changed, res.Devices[s.MAC])
	}
	if err := store.SaveDevices(ctx, db, changed); err != nil {
		e.deps.Log.Error("Saving devices failed", "ev", "store.error", "err", err.Error())
	}
	_ = store.SaveScan(ctx, db, r.at, len(r.sightings))
	if baseline == "" && len(r.sightings) > 0 {
		_ = store.SetKV(ctx, db, "baseline_done", r.at.Format(time.RFC3339))
		e.raise(ctx, model.Alert{At: r.at, Kind: model.AlertNewDevice, Severity: model.SevInfo, Subject: "baseline",
			Title:  fmt.Sprintf("Learned %s as normal", plural(len(r.sightings), "device")),
			Detail: "This first scan sets what is normal on this network. Devices that show up later will alert."}, 24*time.Hour*365)
	}
	for _, d := range res.New {
		e.raise(ctx, detect.NewDeviceAlert(d, r.at), 24*time.Hour)
		go e.portScan(ctx, d.MAC, d.IP, portScans)
	}
	if st.arp.GatewayMAC == "" {
		if gw, ok := res.Devices[macFor(r.sightings, st.net.Gateway)]; ok {
			st.arp.GatewayMAC = gw.MAC
		}
	}
	e.deps.Log.Debug("Device scan finished", "ev", "scan.done", "found", len(r.sightings), "new", len(res.New))
	e.publish(st, nil)
	return st
}

func macFor(s []model.Sighting, ip netip.Addr) model.MAC {
	for _, x := range s {
		if x.IP == ip {
			return x.MAC
		}
	}
	return ""
}

func (e *Engine) portScan(ctx context.Context, mac model.MAC, ip string, out chan<- portResult) {
	defer func() { _ = recover() }()
	sctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	open := scan.PortScan(sctx, scan.NetDialer(700*time.Millisecond), ip, scan.CommonPorts())
	select {
	case out <- portResult{mac: mac, ports: open}:
	case <-ctx.Done():
	}
}

func (e *Engine) finishPortScan(ctx context.Context, r portResult) {
	ds, err := store.Devices(ctx, e.deps.DB)
	d, ok := ds[r.mac]
	if err != nil || !ok {
		return
	}
	d.OpenPorts = slices.Clone(r.ports)
	if d.OpenPorts == nil {
		d.OpenPorts = []uint16{}
	}
	d.Kind = detect.GuessKind(d)
	_ = store.SaveDevices(ctx, e.deps.DB, []model.Device{d})
	e.deps.Log.Debug("Port scan finished", "ev", "portscan.done", "open", len(r.ports))
}

func (e *Engine) handleCommand(ctx context.Context, st state, c command, scans chan scanResult, portScans chan portResult, interval *time.Ticker) state {
	switch c.kind {
	case "scan":
		if !st.net.Valid() {
			c.reply <- model.Errorf(model.KindUnavailable, "no network to scan")
			return st
		}
		st = e.startScan(ctx, st, scans)
		c.reply <- nil
	case "portscan":
		ds, err := store.Devices(ctx, e.deps.DB)
		d, ok := ds[c.mac]
		if err != nil || !ok {
			c.reply <- model.Errorf(model.KindNotFound, "no such device")
			return st
		}
		go e.portScan(ctx, d.MAC, d.IP, portScans)
		c.reply <- nil
	case "device":
		c.reply <- store.SaveDevices(ctx, e.deps.DB, []model.Device{c.device})
	case "config":
		if err := config.SaveDaemon(e.deps.Paths.Config, c.cfg); err != nil {
			c.reply <- err
			return st
		}
		old := e.Config()
		cfg := c.cfg
		e.cfg.Store(&cfg)
		if cfg.IntervalSeconds != old.IntervalSeconds {
			interval.Reset(time.Duration(cfg.IntervalSeconds) * time.Second)
		}
		if cfg.Debug {
			e.deps.Level.Set(slog.LevelDebug)
		} else {
			e.deps.Level.Set(slog.LevelInfo)
		}
		e.deps.Log.Info("Settings accepted", "ev", "config.accepted")
		c.reply <- nil
	default:
		c.reply <- model.Errorf(model.KindInvalid, "unknown command")
	}
	e.publish(st, nil)
	return st
}

// publish stores a fresh Status built from st; over overrides capture state.
func (e *Engine) publish(st state, over *Status) {
	old := e.Status()
	s := old
	cfg := e.Config()
	s.Iface, s.SelfIP, s.Gateway, s.GatewayMAC = st.net.Iface, addrStr(st.net.SelfIP), addrStr(st.net.Gateway), string(st.arp.GatewayMAC)
	if st.net.Prefix.IsValid() {
		s.Subnet = st.net.Prefix.String()
	}
	s.LastScan, s.Scanning, s.Interval = st.lastScan, st.scanning, cfg.IntervalSeconds
	if !st.lastScan.IsZero() {
		s.NextScan = st.lastScan.Add(hours(cfg.ScanHours))
	}
	s.Vendors = len(*e.vendors.Load())
	s.Ptrace = canSeeAllPrograms(e.deps.ProcRoot)
	if e.deps.Halted != nil {
		s.LogsHalted = e.deps.Halted()
	}
	if over != nil {
		s.Capture, s.CaptureError = over.Capture, over.CaptureError
	}
	e.status.Store(&s)
}

func addrStr(a netip.Addr) string {
	if !a.IsValid() {
		return ""
	}
	return a.String()
}

// canSeeAllPrograms checks whether PID 1's sockets are readable, which needs
// root or cap_sys_ptrace; without it other users' programs show as unknown.
func canSeeAllPrograms(procRoot string) bool {
	_, err := os.ReadDir(filepath.Join(procRoot, "1", "fd"))
	return err == nil
}

func (e *Engine) maybeWriteSummary(ctx context.Context, now time.Time) {
	db := e.deps.DB
	lastS, _ := store.GetKV(ctx, db, "last_summary")
	firstS, _ := store.GetKV(ctx, db, "first_start")
	last, _ := time.Parse(time.RFC3339, lastS)
	first, err := time.Parse(time.RFC3339, firstS)
	if err != nil || !summary.Due(last, first, now) {
		return
	}
	s, err := BuildSummary(ctx, db, e.Status().Host, now)
	if err != nil {
		e.deps.Log.Error("Building the weekly summary failed", "ev", "summary.error", "err", err.Error())
		return
	}
	dir := filepath.Join(e.deps.Paths.Data, "summaries")
	if err := config.WriteFileAtomic(filepath.Join(dir, summary.FileName(now)), []byte(summary.Markdown(s)), 0o600); err != nil {
		e.deps.Log.Error("Writing the weekly summary failed", "ev", "summary.error", "err", err.Error())
		return
	}
	_ = store.SetKV(ctx, db, "last_summary", now.Format(time.RFC3339))
	e.raise(ctx, model.Alert{At: now, Kind: model.AlertWeekly, Severity: model.SevInfo, Subject: now.Format("2006-01-02"),
		Title: "Your weekly summary is ready", Detail: fmt.Sprintf("%d new devices, %d critical alerts.", len(s.NewDevices), len(s.Critical))}, 24*time.Hour)
}

// BuildSummary gathers the last seven days of history into a Summary.
func BuildSummary(ctx context.Context, db *sql.DB, host string, now time.Time) (summary.Summary, error) {
	from := now.Add(-7 * 24 * time.Hour)
	ds, err := store.Devices(ctx, db)
	if err != nil {
		return summary.Summary{}, err
	}
	progs, err := store.HourlyTotals(ctx, db, from)
	if err != nil {
		return summary.Summary{}, err
	}
	alerts, err := store.Alerts(ctx, db, from, false)
	if err != nil {
		return summary.Summary{}, err
	}
	clear, err := store.RecentCleartext(ctx, db, from)
	if err != nil {
		return summary.Summary{}, err
	}
	top, err := store.TopDomains(ctx, db, from, 10)
	if err != nil {
		return summary.Summary{}, err
	}
	devs := make([]model.Device, 0, len(ds))
	for _, d := range ds {
		devs = append(devs, d)
	}
	names := make([]summary.NameCount, 0, len(top))
	for _, t := range top {
		names = append(names, summary.NameCount{Name: t.Name, Count: t.Count})
	}
	return summary.Build(summary.Input{Host: host, From: from, To: now, Devices: devs, Programs: progs, Alerts: alerts, Cleartext: clear, TopDomains: names}), nil
}

func plural(n int, word string) string {
	if n == 1 {
		return "1 " + word
	}
	return fmt.Sprintf("%d %ss", n, word)
}
