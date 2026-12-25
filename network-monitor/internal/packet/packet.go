// Package packet decodes the parts of Ethernet frames the daemon needs:
// ARP, IPv4/IPv6, TCP/UDP ports and flags, DNS questions, DHCP server
// replies, and signs of logins sent in clear text. Every function is pure:
// bytes in, values out. Malformed input returns ok=false, never a panic.
package packet

import (
	"encoding/binary"
	"net/netip"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// EtherTypes the decoder understands.
const (
	EtherIPv4 uint16 = 0x0800
	EtherARP  uint16 = 0x0806
	EtherVLAN uint16 = 0x8100
	EtherIPv6 uint16 = 0x86DD
)

// IP protocol numbers.
const (
	ProtoTCP uint8 = 6
	ProtoUDP uint8 = 17
)

// TCP flag bits.
const (
	FlagFIN uint8 = 0x01
	FlagSYN uint8 = 0x02
	FlagRST uint8 = 0x04
	FlagACK uint8 = 0x10
)

// ARP opcodes.
const (
	ARPRequest uint16 = 1
	ARPReply   uint16 = 2
)

// ARP is a decoded IPv4-over-Ethernet ARP message.
type ARP struct {
	Op        uint16
	SenderMAC model.MAC
	SenderIP  netip.Addr
	TargetMAC model.MAC
	TargetIP  netip.Addr
}

// Transport is the IP and TCP/UDP part of a frame.
type Transport struct {
	Proto   model.Proto
	Src     model.Endpoint
	Dst     model.Endpoint
	Flags   uint8 // TCP only
	Payload []byte
	// Length is the IP packet's length in bytes, counted as traffic.
	Length int
}

// Frame is a decoded Ethernet frame. Only one of HasARP and HasTransport is
// true; both false means a frame the daemon ignores.
type Frame struct {
	SrcMAC       model.MAC
	DstMAC       model.MAC
	HasARP       bool
	ARP          ARP
	HasTransport bool
	Transport    Transport
}

// Decode decodes one Ethernet frame.
//
// It returns ok=false for frames too short or of a kind the daemon does not
// track (IPv6 extension headers, ICMP and others); that is normal traffic,
// not an error.
func Decode(b []byte) (Frame, bool) {
	if len(b) < 14 {
		return Frame{}, false
	}
	f := Frame{DstMAC: model.MACFromBytes(b[0:6]), SrcMAC: model.MACFromBytes(b[6:12])}
	etype := binary.BigEndian.Uint16(b[12:14])
	body := b[14:]
	if etype == EtherVLAN && len(body) >= 4 {
		etype = binary.BigEndian.Uint16(body[2:4])
		body = body[4:]
	}
	switch etype {
	case EtherARP:
		a, ok := decodeARP(body)
		f.HasARP, f.ARP = ok, a
		return f, ok
	case EtherIPv4:
		t, ok := decodeIPv4(body)
		f.HasTransport, f.Transport = ok, t
		return f, ok
	case EtherIPv6:
		t, ok := decodeIPv6(body)
		f.HasTransport, f.Transport = ok, t
		return f, ok
	}
	return f, false
}

func decodeARP(b []byte) (ARP, bool) {
	// Only Ethernet (1) / IPv4 (0x0800) with 6- and 4-byte addresses.
	if len(b) < 28 || binary.BigEndian.Uint16(b[0:2]) != 1 ||
		binary.BigEndian.Uint16(b[2:4]) != EtherIPv4 || b[4] != 6 || b[5] != 4 {
		return ARP{}, false
	}
	return ARP{
		Op:        binary.BigEndian.Uint16(b[6:8]),
		SenderMAC: model.MACFromBytes(b[8:14]),
		SenderIP:  netip.AddrFrom4([4]byte(b[14:18])),
		TargetMAC: model.MACFromBytes(b[18:24]),
		TargetIP:  netip.AddrFrom4([4]byte(b[24:28])),
	}, true
}

func decodeIPv4(b []byte) (Transport, bool) {
	if len(b) < 20 || b[0]>>4 != 4 {
		return Transport{}, false
	}
	ihl := int(b[0]&0x0f) * 4
	total := int(binary.BigEndian.Uint16(b[2:4]))
	if ihl < 20 || total < ihl || len(b) < ihl {
		return Transport{}, false
	}
	// A fragment other than the first has no transport header.
	if binary.BigEndian.Uint16(b[6:8])&0x1fff != 0 {
		return Transport{}, false
	}
	end := min(total, len(b))
	src := netip.AddrFrom4([4]byte(b[12:16]))
	dst := netip.AddrFrom4([4]byte(b[16:20]))
	return decodeTransport(b[9], src, dst, b[ihl:end], total)
}

func decodeIPv6(b []byte) (Transport, bool) {
	if len(b) < 40 || b[0]>>4 != 6 {
		return Transport{}, false
	}
	payloadLen := int(binary.BigEndian.Uint16(b[4:6]))
	end := min(40+payloadLen, len(b))
	src := netip.AddrFrom16([16]byte(b[8:24]))
	dst := netip.AddrFrom16([16]byte(b[24:40]))
	return decodeTransport(b[6], src, dst, b[40:end], 40+payloadLen)
}

func decodeTransport(proto uint8, src, dst netip.Addr, b []byte, length int) (Transport, bool) {
	switch proto {
	case ProtoTCP:
		if len(b) < 20 {
			return Transport{}, false
		}
		off := int(b[12]>>4) * 4
		if off < 20 || off > len(b) {
			return Transport{}, false
		}
		return Transport{
			Proto:   model.TCP,
			Src:     model.Endpoint{Addr: src, Port: binary.BigEndian.Uint16(b[0:2])},
			Dst:     model.Endpoint{Addr: dst, Port: binary.BigEndian.Uint16(b[2:4])},
			Flags:   b[13],
			Payload: b[off:],
			Length:  length,
		}, true
	case ProtoUDP:
		if len(b) < 8 {
			return Transport{}, false
		}
		return Transport{
			Proto:   model.UDP,
			Src:     model.Endpoint{Addr: src, Port: binary.BigEndian.Uint16(b[0:2])},
			Dst:     model.Endpoint{Addr: dst, Port: binary.BigEndian.Uint16(b[2:4])},
			Payload: b[8:],
			Length:  length,
		}, true
	}
	return Transport{}, false
}

// IsSYNOnly reports whether a TCP packet opens a connection (SYN without
// ACK), the packet a port scanner sends to each port.
func IsSYNOnly(t Transport) bool {
	return t.Proto == model.TCP && t.Flags&FlagSYN != 0 && t.Flags&FlagACK == 0
}
