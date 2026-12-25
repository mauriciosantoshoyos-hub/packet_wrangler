package packet

import (
	"bytes"
	"encoding/binary"
	"net/netip"
	"strconv"
	"strings"
)

// DNSQuestion is the first question of a DNS query.
type DNSQuestion struct {
	Name string
	Type string
}

// ParseDNSQuery returns the first question of a DNS query message.
//
// It returns ok=false for responses (QR bit set), messages with no
// question and malformed names.
func ParseDNSQuery(b []byte) (DNSQuestion, bool) {
	if len(b) < 12 || b[2]&0x80 != 0 || binary.BigEndian.Uint16(b[4:6]) == 0 {
		return DNSQuestion{}, false
	}
	name, next, ok := readName(b, 12)
	if !ok || next+4 > len(b) {
		return DNSQuestion{}, false
	}
	return DNSQuestion{Name: name, Type: dnsTypeName(binary.BigEndian.Uint16(b[next : next+2]))}, true
}

// readName reads an uncompressed DNS name starting at off. Questions in a
// query are never compressed, so a compression pointer is treated as the end.
func readName(b []byte, off int) (string, int, bool) {
	labels := make([]string, 0, 8)
	for steps := 0; steps < 128; steps++ {
		if off >= len(b) {
			return "", 0, false
		}
		n := int(b[off])
		switch {
		case n == 0:
			return strings.Join(labels, "."), off + 1, len(labels) > 0
		case n&0xc0 == 0xc0:
			return strings.Join(labels, "."), off + 2, len(labels) > 0
		case off+1+n > len(b):
			return "", 0, false
		}
		labels = append(labels, strings.ToLower(string(b[off+1:off+1+n])))
		off += 1 + n
	}
	return "", 0, false
}

func dnsTypeName(t uint16) string {
	switch t {
	case 1:
		return "A"
	case 28:
		return "AAAA"
	case 5:
		return "CNAME"
	case 15:
		return "MX"
	case 16:
		return "TXT"
	case 12:
		return "PTR"
	case 33:
		return "SRV"
	case 65:
		return "HTTPS"
	}
	return "TYPE" + strconv.Itoa(int(t))
}

// DHCP message types the detector cares about.
const (
	DHCPOffer uint8 = 2
	DHCPAck   uint8 = 5
)

// DHCPServerReply is a DHCP offer or acknowledgement: proof that some
// machine is acting as a DHCP server.
type DHCPServerReply struct {
	MsgType  uint8
	ServerID netip.Addr
}

// ParseDHCPServerReply decodes a BOOTP/DHCP payload (UDP from port 67).
//
// It returns ok=false for anything other than an OFFER or ACK, so client
// requests never look like servers.
func ParseDHCPServerReply(b []byte) (DHCPServerReply, bool) {
	const optStart = 240
	if len(b) < optStart || b[0] != 2 || !bytes.Equal(b[236:240], []byte{99, 130, 83, 99}) {
		return DHCPServerReply{}, false
	}
	r := DHCPServerReply{ServerID: netip.AddrFrom4([4]byte(b[20:24]))}
	for i := optStart; i < len(b); {
		code := b[i]
		if code == 255 {
			break
		}
		if code == 0 {
			i++
			continue
		}
		if i+1 >= len(b) || i+2+int(b[i+1]) > len(b) {
			break
		}
		val := b[i+2 : i+2+int(b[i+1])]
		switch {
		case code == 53 && len(val) == 1:
			r.MsgType = val[0]
		case code == 54 && len(val) == 4:
			r.ServerID = netip.AddrFrom4([4]byte(val))
		}
		i += 2 + len(val)
	}
	if r.MsgType != DHCPOffer && r.MsgType != DHCPAck {
		return DHCPServerReply{}, false
	}
	return r, true
}

// Cleartext is a sign that a login is being sent without encryption.
type Cleartext struct {
	Protocol string
	// Detail says what was seen. It never includes the user name or secret.
	Detail string
}

// DetectCleartextLogin looks at the first bytes of an outbound TCP payload
// sent to dstPort and reports a login sent in clear text.
//
// Telnet is reported for any data, because every keystroke of a telnet
// session, the password included, is unencrypted.
func DetectCleartextLogin(dstPort uint16, payload []byte) (Cleartext, bool) {
	if len(payload) == 0 {
		return Cleartext{}, false
	}
	head := payload[:min(len(payload), 2048)]
	upper := bytes.ToUpper(head)
	switch dstPort {
	case 23:
		return Cleartext{"telnet", "telnet session (everything typed is readable)"}, true
	case 21:
		if bytes.HasPrefix(upper, []byte("PASS ")) {
			return Cleartext{"ftp", "FTP password sent"}, true
		}
	case 110:
		if bytes.HasPrefix(upper, []byte("PASS ")) {
			return Cleartext{"pop3", "POP3 password sent"}, true
		}
	case 143:
		if bytes.Contains(upper, []byte(" LOGIN ")) {
			return Cleartext{"imap", "IMAP LOGIN command sent"}, true
		}
	case 25, 587:
		if bytes.HasPrefix(upper, []byte("AUTH PLAIN")) || bytes.HasPrefix(upper, []byte("AUTH LOGIN")) {
			return Cleartext{"smtp", "SMTP login without TLS"}, true
		}
	}
	return detectHTTPLogin(upper)
}

// detectHTTPLogin works on any port, since plain HTTP often runs on 8080,
// 8000 and router admin ports.
func detectHTTPLogin(upper []byte) (Cleartext, bool) {
	if !isHTTPRequest(upper) {
		return Cleartext{}, false
	}
	if bytes.Contains(upper, []byte("\nAUTHORIZATION: BASIC ")) {
		return Cleartext{"http", "HTTP Basic login header"}, true
	}
	if bytes.HasPrefix(upper, []byte("POST ")) {
		for _, field := range [][]byte{[]byte("PASSWORD="), []byte("PASSWD="), []byte("&PASS="), []byte("PWD=")} {
			if bytes.Contains(upper, field) {
				return Cleartext{"http", "password field in an HTTP form"}, true
			}
		}
	}
	return Cleartext{}, false
}

func isHTTPRequest(upper []byte) bool {
	for _, m := range []string{"GET ", "POST ", "PUT ", "HEAD "} {
		if bytes.HasPrefix(upper, []byte(m)) && bytes.Contains(upper, []byte(" HTTP/1.")) {
			return true
		}
	}
	return false
}
