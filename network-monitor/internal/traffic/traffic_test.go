package traffic

import (
	"net/netip"
	"testing"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

func TestAccumulate(t *testing.T) {
	acc := NewAcc()
	f1 := model.FlowKey{Proto: model.TCP, Local: model.Endpoint{Addr: netip.MustParseAddr("10.0.0.2"), Port: 5000}, Remote: model.Endpoint{Addr: netip.MustParseAddr("1.1.1.1"), Port: 443}}
	f2 := f1
	f2.Local.Port = 5001
	Add(acc, "firefox", f1, true, 100)
	Add(acc, "firefox", f1, false, 1000)
	Add(acc, "firefox", f2, true, 50)
	Add(acc, "ssh", f1, true, 10)
	s := Finish(acc, time.Unix(0, 0), time.Unix(5, 0))
	if len(s.Programs) != 2 || s.Programs[0].Program != "firefox" || s.Programs[0].BytesOut != 150 || s.Programs[0].BytesIn != 1000 || s.Programs[0].Flows != 2 {
		t.Fatalf("%+v", s.Programs)
	}
}

func TestShouldLogDNS(t *testing.T) {
	t0 := time.Unix(1000, 0)
	k := DNSKey{Name: "example.com", Program: "curl"}
	seen, ok := ShouldLogDNS(map[DNSKey]time.Time{}, k, t0, time.Minute)
	if !ok {
		t.Fatal("first lookup not logged")
	}
	if _, ok := ShouldLogDNS(seen, k, t0.Add(30*time.Second), time.Minute); ok {
		t.Fatal("repeat logged")
	}
	next, ok := ShouldLogDNS(seen, k, t0.Add(61*time.Second), time.Minute)
	if !ok || len(seen) != 1 || len(next) != 1 {
		t.Fatal("after window")
	}
}
