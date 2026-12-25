package packet

import (
	"encoding/binary"
	"net/netip"
	"testing"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

func eth(etype uint16, body []byte) []byte {
	b := make([]byte, 14, 14+len(body))
	copy(b[0:6], []byte{0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff})
	copy(b[6:12], []byte{0x11, 0x22, 0x33, 0x44, 0x55, 0x66})
	binary.BigEndian.PutUint16(b[12:14], etype)
	return append(b, body...)
}

func ipv4(proto uint8, src, dst [4]byte, l4 []byte) []byte {
	h := make([]byte, 20)
	h[0] = 0x45
	binary.BigEndian.PutUint16(h[2:4], uint16(20+len(l4)))
	h[9] = proto
	copy(h[12:16], src[:])
	copy(h[16:20], dst[:])
	return append(h, l4...)
}

func tcp(sport, dport uint16, flags uint8, payload []byte) []byte {
	h := make([]byte, 20)
	binary.BigEndian.PutUint16(h[0:2], sport)
	binary.BigEndian.PutUint16(h[2:4], dport)
	h[12] = 5 << 4
	h[13] = flags
	return append(h, payload...)
}

func udp(sport, dport uint16, payload []byte) []byte {
	h := make([]byte, 8)
	binary.BigEndian.PutUint16(h[0:2], sport)
	binary.BigEndian.PutUint16(h[2:4], dport)
	binary.BigEndian.PutUint16(h[4:6], uint16(8+len(payload)))
	return append(h, payload...)
}

func TestDecodeTCP(t *testing.T) {
	f, ok := Decode(eth(EtherIPv4, ipv4(ProtoTCP, [4]byte{10, 0, 0, 2}, [4]byte{1, 1, 1, 1}, tcp(40000, 80, FlagSYN, nil))))
	if !ok || !f.HasTransport {
		t.Fatal("not decoded")
	}
	tr := f.Transport
	if tr.Proto != model.TCP || tr.Src.Port != 40000 || tr.Dst.Port != 80 || tr.Dst.Addr != netip.MustParseAddr("1.1.1.1") || tr.Length != 40 {
		t.Fatalf("bad decode %+v", tr)
	}
	if !IsSYNOnly(tr) {
		t.Fatal("SYN not recognised")
	}
	if f.SrcMAC != "11:22:33:44:55:66" {
		t.Fatalf("src mac %s", f.SrcMAC)
	}
}

func TestDecodeARP(t *testing.T) {
	a := make([]byte, 28)
	binary.BigEndian.PutUint16(a[0:2], 1)
	binary.BigEndian.PutUint16(a[2:4], EtherIPv4)
	a[4], a[5] = 6, 4
	binary.BigEndian.PutUint16(a[6:8], ARPReply)
	copy(a[8:14], []byte{1, 2, 3, 4, 5, 6})
	copy(a[14:18], []byte{192, 168, 1, 1})
	f, ok := Decode(eth(EtherARP, a))
	if !ok || !f.HasARP || f.ARP.Op != ARPReply || f.ARP.SenderIP != netip.MustParseAddr("192.168.1.1") || f.ARP.SenderMAC != "01:02:03:04:05:06" {
		t.Fatalf("bad arp %+v", f.ARP)
	}
}

func TestDecodeRejectsJunk(t *testing.T) {
	for _, b := range [][]byte{nil, {1, 2, 3}, eth(EtherIPv4, []byte{0x45}), eth(EtherIPv4, ipv4(ProtoTCP, [4]byte{}, [4]byte{}, []byte{1, 2})), eth(0x88cc, []byte{1})} {
		if _, ok := Decode(b); ok {
			t.Fatalf("junk decoded: %v", b)
		}
	}
}

func FuzzDecode(f *testing.F) {
	f.Add(eth(EtherIPv4, ipv4(ProtoUDP, [4]byte{1, 2, 3, 4}, [4]byte{5, 6, 7, 8}, udp(5353, 53, []byte{1, 2, 3}))))
	f.Fuzz(func(t *testing.T, b []byte) {
		fr, ok := Decode(b)
		if ok && fr.HasTransport {
			ParseDNSQuery(fr.Transport.Payload)
			ParseDHCPServerReply(fr.Transport.Payload)
			DetectCleartextLogin(fr.Transport.Dst.Port, fr.Transport.Payload)
		}
	})
}

func dnsQuery(name string, qtype uint16) []byte {
	b := []byte{0x12, 0x34, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0}
	for _, label := range splitDots(name) {
		b = append(b, byte(len(label)))
		b = append(b, label...)
	}
	b = append(b, 0, byte(qtype>>8), byte(qtype), 0, 1)
	return b
}

func splitDots(s string) []string {
	var out []string
	cur := ""
	for _, c := range s {
		if c == '.' {
			out = append(out, cur)
			cur = ""
			continue
		}
		cur += string(c)
	}
	return append(out, cur)
}

func TestParseDNSQuery(t *testing.T) {
	q, ok := ParseDNSQuery(dnsQuery("Example.COM", 28))
	if !ok || q.Name != "example.com" || q.Type != "AAAA" {
		t.Fatalf("got %+v %v", q, ok)
	}
	resp := dnsQuery("example.com", 1)
	resp[2] |= 0x80
	if _, ok := ParseDNSQuery(resp); ok {
		t.Fatal("response parsed as query")
	}
	if _, ok := ParseDNSQuery(dnsQuery("a", 1)[:14]); ok {
		t.Fatal("truncated parsed")
	}
}

func dhcpReply(msgType byte, server [4]byte) []byte {
	b := make([]byte, 240)
	b[0] = 2
	copy(b[236:240], []byte{99, 130, 83, 99})
	b = append(b, 53, 1, msgType, 54, 4)
	b = append(b, server[:]...)
	return append(b, 255)
}

func TestParseDHCP(t *testing.T) {
	r, ok := ParseDHCPServerReply(dhcpReply(DHCPOffer, [4]byte{192, 168, 1, 1}))
	if !ok || r.ServerID != netip.MustParseAddr("192.168.1.1") {
		t.Fatalf("got %+v %v", r, ok)
	}
	if _, ok := ParseDHCPServerReply(dhcpReply(3, [4]byte{192, 168, 1, 1})); ok {
		t.Fatal("DHCPREQUEST treated as server reply")
	}
}

func TestCleartextLogin(t *testing.T) {
	cases := []struct {
		port    uint16
		payload string
		want    string
	}{
		{80, "GET / HTTP/1.1\r\nHost: x\r\nAuthorization: Basic dXNlcjpwYXNz\r\n\r\n", "http"},
		{8080, "POST /login HTTP/1.1\r\nHost: r\r\n\r\nuser=a&password=b", "http"},
		{23, "x", "telnet"},
		{21, "PASS hunter2\r\n", "ftp"},
		{143, "a1 LOGIN me secret\r\n", "imap"},
		{25, "AUTH PLAIN AGZvbwBiYXI=\r\n", "smtp"},
	}
	for _, c := range cases {
		got, ok := DetectCleartextLogin(c.port, []byte(c.payload))
		if !ok || got.Protocol != c.want {
			t.Errorf("port %d: got %+v %v", c.port, got, ok)
		}
		for _, secret := range []string{"hunter2", "secret", "dXNlcjpwYXNz"} {
			if contains(got.Detail, secret) {
				t.Errorf("detail leaks secret: %s", got.Detail)
			}
		}
	}
	for _, p := range []string{"GET / HTTP/1.1\r\nHost: x\r\n\r\n", "\x16\x03\x01 tls hello"} {
		if _, ok := DetectCleartextLogin(443, []byte(p)); ok {
			t.Errorf("false positive on %q", p)
		}
	}
}

func contains(s, sub string) bool {
	return len(sub) > 0 && len(s) >= len(sub) && (s == sub || indexOf(s, sub) >= 0)
}

func indexOf(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}
