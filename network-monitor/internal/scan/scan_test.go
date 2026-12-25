package scan

import (
	"context"
	"errors"
	"net"
	"net/netip"
	"slices"
	"testing"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/procnet"
)

func TestHosts(t *testing.T) {
	h := Hosts(netip.MustParsePrefix("192.168.1.0/24"), netip.MustParseAddr("192.168.1.10"))
	if len(h) != 253 || h[0] != netip.MustParseAddr("192.168.1.1") || slices.Contains(h, netip.MustParseAddr("192.168.1.10")) || slices.Contains(h, netip.MustParseAddr("192.168.1.255")) {
		t.Fatalf("got %d hosts, first %v", len(h), h[0])
	}
	big := Hosts(netip.MustParsePrefix("10.0.0.0/16"), netip.MustParseAddr("10.0.37.5"))
	if len(big) > MaxHosts || !netip.MustParsePrefix("10.0.36.0/22").Contains(big[0]) {
		t.Fatalf("big subnet: %d first %v", len(big), big[0])
	}
	if Hosts(netip.MustParsePrefix("fe80::/64"), netip.MustParseAddr("fe80::1")) != nil {
		t.Fatal("IPv6 swept")
	}
}

func TestSightingsFromARP(t *testing.T) {
	rows := []procnet.ARPEntry{
		{IP: netip.MustParseAddr("192.168.1.1"), MAC: "aa:aa:aa:aa:aa:01", Device: "wlan0"},
		{IP: netip.MustParseAddr("192.168.1.2"), MAC: "aa:aa:aa:aa:aa:01", Device: "wlan0"},
		{IP: netip.MustParseAddr("10.0.0.2"), MAC: "aa:aa:aa:aa:aa:02", Device: "wlan0"},
		{IP: netip.MustParseAddr("192.168.1.3"), MAC: "aa:aa:aa:aa:aa:03", Device: "docker0"},
	}
	s := SightingsFromARP(rows, "wlan0", netip.MustParsePrefix("192.168.1.0/24"))
	if len(s) != 1 || s[0].MAC != "aa:aa:aa:aa:aa:01" {
		t.Fatalf("got %+v", s)
	}
}

func TestScanDue(t *testing.T) {
	now := time.Date(2026, 12, 25, 12, 0, 0, 0, time.UTC)
	if !ScanDue(time.Time{}, now, 6*time.Hour, 12*time.Hour, true) {
		t.Fatal("never scanned")
	}
	if ScanDue(now.Add(-8*time.Hour), now, 6*time.Hour, 12*time.Hour, true) {
		t.Fatal("startup scan before stale")
	}
	if !ScanDue(now.Add(-13*time.Hour), now, 6*time.Hour, 12*time.Hour, true) {
		t.Fatal("stale startup scan skipped")
	}
	if !ScanDue(now.Add(-6*time.Hour), now, 6*time.Hour, 12*time.Hour, false) || ScanDue(now.Add(-5*time.Hour), now, 6*time.Hour, 12*time.Hour, false) {
		t.Fatal("schedule")
	}
}

type fakeConn struct{ net.Conn }

func (fakeConn) Close() error { return nil }

func TestPortScan(t *testing.T) {
	open := map[string]bool{"10.0.0.5:22": true, "10.0.0.5:631": true}
	dial := func(ctx context.Context, addr string) (net.Conn, error) {
		if open[addr] {
			return fakeConn{}, nil
		}
		return nil, errors.New("refused")
	}
	got := PortScan(context.Background(), dial, "10.0.0.5", CommonPorts())
	if !slices.Equal(got, []uint16{22, 631}) {
		t.Fatalf("got %v", got)
	}
}
