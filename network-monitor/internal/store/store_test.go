package store

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

func TestRoundTrips(t *testing.T) {
	ctx := context.Background()
	db, err := Open(filepath.Join(t.TempDir(), "h.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	now := time.Now().Truncate(time.Second)
	snap := model.Snapshot{End: now, Programs: []model.ProgramTraffic{{Program: "firefox", BytesOut: 10, BytesIn: 90, Flows: 2}}}
	for i := 0; i < 3; i++ {
		if err := SaveSnapshot(ctx, db, snap); err != nil {
			t.Fatal(err)
		}
	}
	tot, _ := ProgramTotals(ctx, db, now.Add(-time.Minute))
	hour, _ := HourlyTotals(ctx, db, now.Add(-time.Hour))
	if len(tot) != 1 || tot[0].BytesIn != 270 || len(hour) != 1 || hour[0].BytesOut != 30 {
		t.Fatalf("totals %+v hourly %+v", tot, hour)
	}
	if err := SaveDNS(ctx, db, []model.DNSQuery{{At: now, Name: "a_b.example", Type: "A", Program: "curl"}, {At: now, Name: "other.org", Type: "A"}}); err != nil {
		t.Fatal(err)
	}
	q, _ := RecentDNS(ctx, db, "a_b", 10)
	if len(q) != 1 {
		t.Fatalf("filter: %+v", q)
	}
	q, _ = RecentDNS(ctx, db, "%", 10)
	if len(q) != 0 {
		t.Fatal("% not escaped")
	}
	d := model.Device{MAC: "aa:bb:cc:dd:ee:ff", IP: "192.168.1.5", FirstSeen: now, LastSeen: now, OpenPorts: []uint16{22}, Known: true}
	if err := SaveDevices(ctx, db, []model.Device{d}); err != nil {
		t.Fatal(err)
	}
	ds, _ := Devices(ctx, db)
	if got := ds[d.MAC]; !got.Known || len(got.OpenPorts) != 1 || got.OpenPorts[0] != 22 {
		t.Fatalf("device %+v", got)
	}
	a, err := SaveAlert(ctx, db, model.Alert{At: now, Kind: model.AlertPortScan, Severity: model.SevCritical, Title: "x", Subject: "1.2.3.4"})
	if err != nil || a.ID == 0 {
		t.Fatal(err)
	}
	if dup, _ := RecentAlertExists(ctx, db, model.AlertPortScan, "1.2.3.4", now.Add(-time.Hour)); !dup {
		t.Fatal("dup not found")
	}
	_ = MarkAlertsRead(ctx, db, []int64{a.ID})
	if un, _ := Alerts(ctx, db, now.Add(-time.Hour), true); len(un) != 0 {
		t.Fatal("still unread")
	}
	if err := SetKV(ctx, db, "k", "v1"); err != nil {
		t.Fatal(err)
	}
	_ = SetKV(ctx, db, "k", "v2")
	if v, _ := GetKV(ctx, db, "k"); v != "v2" {
		t.Fatal(v)
	}
	if err := Prune(ctx, db, now.Add(3*24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if tot, _ := ProgramTotals(ctx, db, time.Time{}); len(tot) != 0 {
		t.Fatal("raw traffic not pruned after 48 h")
	}
	if hour, _ := HourlyTotals(ctx, db, time.Time{}); len(hour) != 1 {
		t.Fatal("hourly totals pruned too early")
	}
}
