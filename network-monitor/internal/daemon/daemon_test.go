package daemon

import (
	"context"
	"encoding/binary"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/capture"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/detect"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/logx"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/store"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/traffic"
)

func newTestEngine(t *testing.T) *Engine {
	t.Helper()
	dir := t.TempDir()
	db, err := store.Open(filepath.Join(dir, "h.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	paths := config.Paths{Config: filepath.Join(dir, "c"), State: filepath.Join(dir, "s"), Data: filepath.Join(dir, "d")}
	return NewEngine(Deps{DB: db, Log: logx.Discard(), Level: new(slog.LevelVar), Paths: paths, ProcRoot: filepath.Join(dir, "noproc"), Version: "test"}, config.DefaultDaemon())
}

func TestAPIAuthAndValidation(t *testing.T) {
	e := newTestEngine(t)
	srv := httptest.NewServer(e.Handler("secret-token"))
	defer srv.Close()
	call := func(method, path, tok, body string) (int, string) {
		req, _ := http.NewRequest(method, srv.URL+path, strings.NewReader(body))
		if tok != "" {
			req.Header.Set("Authorization", "Bearer "+tok)
		}
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		res, err := http.DefaultClient.Do(req.WithContext(ctx))
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		return res.StatusCode, string(b)
	}
	if code, _ := call("GET", "/v1/status", "", ""); code != 401 {
		t.Fatalf("no token: %d", code)
	}
	if code, _ := call("GET", "/v1/status", "wrong", ""); code != 401 {
		t.Fatalf("wrong token: %d", code)
	}
	if code, body := call("GET", "/v1/hello", "secret-token", ""); code != 200 || !strings.Contains(body, `"api":1`) {
		t.Fatalf("hello: %d %s", code, body)
	}
	for _, p := range []string{"/v1/overview", "/v1/traffic?minutes=30", "/v1/dns", "/v1/devices", "/v1/alerts", "/v1/summary", "/v1/cleartext"} {
		if code, body := call("GET", p, "secret-token", ""); code != 200 || strings.Contains(body, "null") {
			t.Fatalf("%s: %d %s", p, code, body)
		}
	}
	if code, _ := call("PATCH", "/v1/devices/not-a-mac", "secret-token", `{"name":"x"}`); code != 400 {
		t.Fatalf("bad mac: %d", code)
	}
	if code, _ := call("PATCH", "/v1/devices/aa:bb:cc:dd:ee:ff", "secret-token", `{"name":"x"}`); code != 404 {
		t.Fatalf("missing device: %d", code)
	}
	if code, _ := call("PUT", "/v1/config", "secret-token", `{"interval_seconds":1}`); code != 400 {
		t.Fatalf("bad config: %d", code)
	}
	if code, _ := call("PUT", "/v1/config", "secret-token", `{"bogus":1}`); code != 400 {
		t.Fatalf("unknown field: %d", code)
	}
	if code, _ := call("GET", "/v1/dns?q="+strings.Repeat("a", 300), "secret-token", ""); code != 400 {
		t.Fatalf("long search: %d", code)
	}
	if code, _ := call("POST", "/v1/alerts/read", "secret-token", `{}`); code != 400 {
		t.Fatalf("empty read: %d", code)
	}
}

func frame(outgoing bool, etype uint16, body []byte) capture.Packet {
	b := make([]byte, 14)
	binary.BigEndian.PutUint16(b[12:14], etype)
	return capture.Packet{Data: append(b, body...), Outgoing: outgoing, ToUs: !outgoing, At: time.Now()}
}

func arpReply(ip [4]byte, mac [6]byte) []byte {
	a := make([]byte, 28)
	binary.BigEndian.PutUint16(a[0:2], 1)
	binary.BigEndian.PutUint16(a[2:4], 0x0800)
	a[4], a[5] = 6, 4
	binary.BigEndian.PutUint16(a[6:8], 2)
	copy(a[8:14], mac[:])
	copy(a[14:18], ip[:])
	return a
}

func syn(src [4]byte, dport uint16) []byte {
	ip := make([]byte, 40)
	ip[0] = 0x45
	binary.BigEndian.PutUint16(ip[2:4], 40)
	ip[9] = 6
	copy(ip[12:16], src[:])
	copy(ip[16:20], []byte{192, 168, 1, 2})
	binary.BigEndian.PutUint16(ip[20:22], 50000)
	binary.BigEndian.PutUint16(ip[22:24], dport)
	ip[32] = 5 << 4
	ip[33] = 0x02
	return ip
}

func TestEngineDetectsAttacksFromPackets(t *testing.T) {
	e := newTestEngine(t)
	ctx := context.Background()
	gw := netip.MustParseAddr("192.168.1.1")
	st := state{acc: traffic.NewAcc(), ports: detect.NewPortScanState(), dnsSeen: map[traffic.DNSKey]time.Time{}, flagged: map[model.FlowKey]bool{},
		net: NetInfo{Iface: "eth0", Gateway: gw, SelfIPs: []netip.Addr{netip.MustParseAddr("192.168.1.2")}}, arp: detect.ARPState{Gateway: gw}}
	st = e.handlePacket(ctx, st, frame(false, 0x0806, arpReply([4]byte{192, 168, 1, 1}, [6]byte{0xaa, 1, 1, 1, 1, 1})))
	st = e.handlePacket(ctx, st, frame(false, 0x0806, arpReply([4]byte{192, 168, 1, 1}, [6]byte{0xbb, 6, 6, 6, 6, 6})))
	for p := uint16(1); p <= 20; p++ {
		st = e.handlePacket(ctx, st, frame(false, 0x0800, syn([4]byte{192, 168, 1, 66}, p)))
	}
	alerts, err := store.Alerts(ctx, e.deps.DB, time.Now().Add(-time.Minute), false)
	if err != nil {
		t.Fatal(err)
	}
	kinds := map[model.AlertKind]int{}
	for _, a := range alerts {
		kinds[a.Kind]++
	}
	if kinds[model.AlertARPSpoof] != 1 || kinds[model.AlertPortScan] != 1 {
		t.Fatalf("alerts: %+v", kinds)
	}
	snap := traffic.Finish(st.acc, time.Now(), time.Now())
	if len(snap.Programs) != 1 || snap.Programs[0].Program != model.UnknownProgram || snap.Programs[0].BytesIn != 20*40 {
		t.Fatalf("traffic: %+v", snap.Programs)
	}
}
