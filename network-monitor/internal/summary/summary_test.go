package summary

import (
	"strings"
	"testing"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

func TestBuildAndMarkdown(t *testing.T) {
	to := time.Date(2026, 12, 25, 9, 0, 0, 0, time.Local)
	from := to.Add(-7 * 24 * time.Hour)
	in := Input{Host: "desk", From: from, To: to,
		Devices: []model.Device{
			{MAC: "aa:00:00:00:00:01", IP: "192.168.1.1", FirstSeen: from.Add(-time.Hour), LastSeen: to},
			{MAC: "aa:00:00:00:00:02", IP: "192.168.1.50", Vendor: "Espressif Inc.", FirstSeen: from.Add(time.Hour), LastSeen: to},
			{MAC: "aa:00:00:00:00:03", IP: "192.168.1.60", FirstSeen: from.Add(-30 * 24 * time.Hour), LastSeen: from.Add(-24 * time.Hour)},
		},
		Programs: []model.ProgramTraffic{{Program: "firefox", BytesOut: 2048, BytesIn: 1 << 20}},
		Alerts:   []model.Alert{{Kind: model.AlertPortScan, Severity: model.SevCritical, Title: "scan!"}, {Kind: model.AlertNewDevice, Severity: model.SevWarning}},
	}
	s := Build(in)
	if len(s.NewDevices) != 1 || s.DeviceCount != 2 || s.TotalIn != 1<<20 || s.AlertCounts["port_scan"] != 1 || len(s.Critical) != 1 {
		t.Fatalf("%+v", s)
	}
	md := Markdown(s)
	for _, want := range []string{"# Weekly network summary for desk", "192.168.1.50", "firefox: 2.0 KiB sent, 1.0 MiB received", "scan!"} {
		if !strings.Contains(md, want) {
			t.Fatalf("missing %q in\n%s", want, md)
		}
	}
	if FileName(to) != "2026-12-25T090000-weekly-summary.md" {
		t.Fatal(FileName(to))
	}
}

func TestDue(t *testing.T) {
	now := time.Date(2026, 12, 25, 0, 0, 0, 0, time.UTC)
	if Due(time.Time{}, now.Add(-time.Hour), now) || !Due(time.Time{}, now.Add(-8*24*time.Hour), now) || !Due(now.Add(-7*24*time.Hour), now, now) {
		t.Fatal("due")
	}
}

func TestBytes(t *testing.T) {
	for n, want := range map[uint64]string{0: "0 B", 1023: "1023 B", 1536: "1.5 KiB", 5 << 30: "5.0 GiB"} {
		if got := Bytes(n); got != want {
			t.Errorf("%d: %s", n, got)
		}
	}
}
