package detect

import (
	"net/netip"
	"testing"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

var t0 = time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)

func TestPortScanAlertsOnceAtThreshold(t *testing.T) {
	st := NewPortScanState()
	cfg := DefaultPortScan()
	src := netip.MustParseAddr("192.168.1.66")
	alerts := 0
	for p := 0; p < 40; p++ {
		var a *model.Alert
		st, a = FeedPortScan(st, cfg, src, uint16(1000+p), t0.Add(time.Duration(p)*time.Second))
		if a != nil {
			alerts++
			if (p+1)%cfg.Ports != 0 {
				t.Fatalf("alerted at probe %d", p)
			}
		}
	}
	if alerts != 2 { // 15 ports, then a fresh 15 after the reset
		t.Fatalf("alerts = %d", alerts)
	}
}

func TestPortScanIgnoresSlowAndRepeated(t *testing.T) {
	st := NewPortScanState()
	cfg := DefaultPortScan()
	src := netip.MustParseAddr("192.168.1.5")
	for i := 0; i < 100; i++ {
		var a *model.Alert
		// Same port over and over (a normal client), then spread-out ports.
		st, a = FeedPortScan(st, cfg, src, 443, t0.Add(time.Duration(i)*time.Second))
		if a != nil {
			t.Fatal("repeated port alerted")
		}
	}
	for i := 0; i < 30; i++ {
		var a *model.Alert
		st, a = FeedPortScan(st, cfg, src, uint16(2000+i), t0.Add(time.Duration(i)*10*time.Second))
		if a != nil {
			t.Fatal("slow distinct ports alerted")
		}
	}
}

func TestFeedPortScanDoesNotMutateInput(t *testing.T) {
	st := NewPortScanState()
	src := netip.MustParseAddr("10.0.0.1")
	next, _ := FeedPortScan(st, DefaultPortScan(), src, 1, t0)
	if len(st.probes) != 0 || len(next.probes) != 1 {
		t.Fatal("input state changed")
	}
}

func TestARPSpoof(t *testing.T) {
	gw := netip.MustParseAddr("192.168.1.1")
	st := ARPState{Gateway: gw}
	st, a := FeedARP(st, gw, "aa:aa:aa:aa:aa:aa", t0)
	if a != nil || st.GatewayMAC != "aa:aa:aa:aa:aa:aa" {
		t.Fatal("first reply should teach")
	}
	if _, a = FeedARP(st, gw, "aa:aa:aa:aa:aa:aa", t0); a != nil {
		t.Fatal("same mac alerted")
	}
	if _, a = FeedARP(st, netip.MustParseAddr("192.168.1.7"), "bb:bb:bb:bb:bb:bb", t0); a != nil {
		t.Fatal("other host alerted")
	}
	next, a := FeedARP(st, gw, "bb:bb:bb:bb:bb:bb", t0)
	if a == nil || a.Kind != model.AlertARPSpoof || next.GatewayMAC != "aa:aa:aa:aa:aa:aa" {
		t.Fatalf("spoof not caught: %+v %+v", a, next)
	}
}

func TestRogueDHCP(t *testing.T) {
	var st DHCPState
	st, a := FeedDHCP(st, netip.MustParseAddr("192.168.1.1"), t0)
	if a != nil {
		t.Fatal("first server alerted")
	}
	st, a = FeedDHCP(st, netip.MustParseAddr("192.168.1.1"), t0)
	if a != nil {
		t.Fatal("trusted server alerted")
	}
	st, a = FeedDHCP(st, netip.MustParseAddr("192.168.1.99"), t0)
	if a == nil || a.Kind != model.AlertRogueDHCP {
		t.Fatal("rogue not caught")
	}
	if _, a = FeedDHCP(st, netip.MustParseAddr("192.168.1.99"), t0); a != nil {
		t.Fatal("rogue alerted twice")
	}
}

func sight(mac, ip string) model.Sighting {
	return model.Sighting{MAC: model.MAC(mac), IP: netip.MustParseAddr(ip)}
}

func TestMergeScan(t *testing.T) {
	vendor := func(m model.MAC) string {
		if m.OUI() == "B827EB" {
			return "Raspberry Pi Foundation"
		}
		return ""
	}
	gw := netip.MustParseAddr("192.168.1.1")
	base := MergeScan(MergeInput{Sightings: []model.Sighting{sight("aa:00:00:00:00:01", "192.168.1.1"), sight("b8:27:eb:00:00:02", "192.168.1.2")},
		At: t0, Gateway: gw, Vendor: vendor, Baseline: true})
	if len(base.New) != 0 || !base.Devices["aa:00:00:00:00:01"].IsGateway || base.Devices["aa:00:00:00:00:01"].Kind != model.KindRouter {
		t.Fatalf("baseline: %+v", base)
	}
	if d := base.Devices["b8:27:eb:00:00:02"]; !d.Known || d.Vendor != "Raspberry Pi Foundation" || d.Kind != model.KindComputer {
		t.Fatalf("pi: %+v", d)
	}
	later := MergeScan(MergeInput{Known: base.Devices, Sightings: []model.Sighting{sight("b8:27:eb:00:00:02", "192.168.1.20"), sight("de:ad:be:ef:00:03", "192.168.1.30")},
		At: t0.Add(6 * time.Hour), Gateway: gw, Vendor: vendor})
	if len(later.New) != 1 || later.New[0].MAC != "de:ad:be:ef:00:03" || later.New[0].Known {
		t.Fatalf("new: %+v", later.New)
	}
	if d := later.Devices["b8:27:eb:00:00:02"]; d.IP != "192.168.1.20" || !d.FirstSeen.Equal(t0) {
		t.Fatalf("moved pi: %+v", d)
	}
	if len(base.Devices) != 2 {
		t.Fatal("merge changed its input")
	}
	// de:ad... is locally administered (bit 1 set), so it looks like a phone.
	if later.Devices["de:ad:be:ef:00:03"].Kind != model.KindPhone {
		t.Fatalf("kind %s", later.Devices["de:ad:be:ef:00:03"].Kind)
	}
}

func TestGuessKindFromPorts(t *testing.T) {
	if k := GuessKind(model.Device{MAC: "00:11:22:33:44:55", OpenPorts: []uint16{80, 631}}); k != model.KindPrinter {
		t.Fatalf("printer: %s", k)
	}
	if k := GuessKind(model.Device{MAC: "00:11:22:33:44:55"}); k != model.KindUnknown {
		t.Fatalf("unknown: %s", k)
	}
}
