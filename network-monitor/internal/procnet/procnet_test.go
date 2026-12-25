package procnet

import (
	"net/netip"
	"testing"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

const tcpTable = `  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0100007F:0035 00000000:0000 0A 00000000:00000000 00:00000000 00000000   997        0 1234 1 0000000000000000 100 0 0 10 0
   1: 0201A8C0:9C40 22D8B85D:01BB 01 00000000:00000000 02:00000A2F 00000000  1000        0 5678 2 0000000000000000 20 4 30 10 -1
`

func TestParseSockets(t *testing.T) {
	s := ParseSockets(tcpTable, model.TCP)
	if len(s) != 2 {
		t.Fatalf("got %d sockets", len(s))
	}
	if s[0].Local.Addr != netip.MustParseAddr("127.0.0.1") || s[0].Local.Port != 53 || s[0].Inode != 1234 {
		t.Fatalf("row 0: %+v", s[0])
	}
	if s[1].Local.Addr != netip.MustParseAddr("192.168.1.2") || s[1].Remote.Addr != netip.MustParseAddr("93.184.216.34") || s[1].Remote.Port != 443 || s[1].UID != 1000 {
		t.Fatalf("row 1: %+v", s[1])
	}
}

func TestParseIPv6Socket(t *testing.T) {
	text := "header\n 0: 00000000000000000000000001000000:0016 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000 0 0 42 1\n"
	s := ParseSockets(text, model.TCP)
	if len(s) != 1 || s[0].Local.Addr != netip.MustParseAddr("::1") || s[0].Local.Port != 22 {
		t.Fatalf("got %+v", s)
	}
}

func TestIndexLookup(t *testing.T) {
	socks := ParseSockets(tcpTable, model.TCP)
	idx := BuildIndex(socks, map[uint64]string{5678: "firefox", 1234: "dnsmasq"})
	key := model.FlowKey{Proto: model.TCP, Local: socks[1].Local, Remote: socks[1].Remote}
	if n, ok := Lookup(idx, key); !ok || n != "firefox" {
		t.Fatalf("exact: %s %v", n, ok)
	}
	key2 := model.FlowKey{Proto: model.TCP, Local: model.Endpoint{Addr: netip.MustParseAddr("10.9.9.9"), Port: 53}}
	if n, ok := Lookup(idx, key2); !ok || n != "dnsmasq" {
		t.Fatalf("by port: %s %v", n, ok)
	}
	if _, ok := Lookup(idx, model.FlowKey{Proto: model.UDP, Local: model.Endpoint{Port: 9}}); ok {
		t.Fatal("unexpected match")
	}
}

func TestGatewayAndARP(t *testing.T) {
	route := "Iface\tDestination\tGateway \tFlags\nwlan0\t0001A8C0\t00000000\t0001\nwlan0\t00000000\t0101A8C0\t0003\n"
	gw, iface, ok := ParseDefaultGateway(route)
	if !ok || iface != "wlan0" || gw != netip.MustParseAddr("192.168.1.1") {
		t.Fatalf("got %s %s %v", gw, iface, ok)
	}
	arp := "IP address       HW type     Flags       HW address            Mask     Device\n" +
		"192.168.1.1      0x1         0x2         AA:bb:cc:dd:ee:01     *        wlan0\n" +
		"192.168.1.9      0x1         0x0         00:00:00:00:00:00     *        wlan0\n"
	rows := ParseARPTable(arp)
	if len(rows) != 1 || rows[0].MAC != "aa:bb:cc:dd:ee:01" {
		t.Fatalf("got %+v", rows)
	}
	if n, ok := ParseSocketLink("socket:[991]"); !ok || n != 991 {
		t.Fatal("socket link")
	}
	if _, ok := ParseSocketLink("pipe:[3]"); ok {
		t.Fatal("pipe parsed")
	}
}
