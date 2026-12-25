// Package capture reads every frame this machine sends or receives on one
// interface through a Linux AF_PACKET socket. It needs CAP_NET_RAW (see
// spec.md, Privileges). It is shell code: it only copies bytes into a
// bounded channel and returns to the socket.
package capture

import (
	"context"
	"errors"
	"fmt"
	"net"
	"sync/atomic"
	"time"

	"golang.org/x/sys/unix"
)

// SnapBytes is how much of each frame is kept: headers plus enough payload
// to spot a DNS question, a DHCP reply or a login command.
const SnapBytes = 2048

// Packet is one captured frame.
type Packet struct {
	Data []byte
	// Outgoing is true for frames this machine sent.
	Outgoing bool
	// ToUs is true for frames addressed to this machine (unicast,
	// broadcast or multicast); false with Outgoing false means another
	// host's frame seen in promiscuous mode, which is ignored for traffic.
	ToUs bool
	At   time.Time
}

// Source is an open capture.
type Source struct {
	fd      int
	Dropped atomic.Uint64
}

func htons(v uint16) uint16 { return v<<8 | v>>8 }

// Open opens a capture on iface. Its error says whether privileges are the
// problem, so the daemon can show "packet capture needs cap_net_raw".
func Open(iface string) (*Source, error) {
	ifi, err := net.InterfaceByName(iface)
	if err != nil {
		return nil, fmt.Errorf("interface %s: %w", iface, err)
	}
	fd, err := unix.Socket(unix.AF_PACKET, unix.SOCK_RAW|unix.SOCK_CLOEXEC, int(htons(unix.ETH_P_ALL)))
	if err != nil {
		if errors.Is(err, unix.EPERM) || errors.Is(err, unix.EACCES) {
			return nil, fmt.Errorf("%w: %v", ErrNoPermission, err)
		}
		return nil, fmt.Errorf("packet socket: %w", err)
	}
	if err := unix.Bind(fd, &unix.SockaddrLinklayer{Protocol: htons(unix.ETH_P_ALL), Ifindex: ifi.Index}); err != nil {
		_ = unix.Close(fd)
		return nil, fmt.Errorf("bind %s: %w", iface, err)
	}
	// A one-second read timeout lets Run notice cancellation.
	tv := unix.Timeval{Sec: 1}
	if err := unix.SetsockoptTimeval(fd, unix.SOL_SOCKET, unix.SO_RCVTIMEO, &tv); err != nil {
		_ = unix.Close(fd)
		return nil, fmt.Errorf("socket timeout: %w", err)
	}
	return &Source{fd: fd}, nil
}

// ErrNoPermission means the daemon lacks CAP_NET_RAW.
var ErrNoPermission = errors.New("packet capture needs cap_net_raw")

// Run reads frames into out until ctx ends or the socket fails. When out is
// full the frame is dropped and counted, so the socket is never blocked.
func (s *Source) Run(ctx context.Context, out chan<- Packet) error {
	buf := make([]byte, 65536)
	for ctx.Err() == nil {
		n, from, err := unix.Recvfrom(s.fd, buf, 0)
		if err != nil {
			if errors.Is(err, unix.EAGAIN) || errors.Is(err, unix.EINTR) {
				continue
			}
			return fmt.Errorf("capture read: %w", err)
		}
		ll, ok := from.(*unix.SockaddrLinklayer)
		if !ok || n <= 0 {
			continue
		}
		p := Packet{
			Data:     append([]byte(nil), buf[:min(n, SnapBytes)]...),
			Outgoing: ll.Pkttype == unix.PACKET_OUTGOING,
			ToUs:     ll.Pkttype == unix.PACKET_HOST || ll.Pkttype == unix.PACKET_BROADCAST || ll.Pkttype == unix.PACKET_MULTICAST,
			At:       time.Now(),
		}
		select {
		case out <- p:
		default:
			s.Dropped.Add(1)
		}
	}
	return nil
}

// Close closes the socket.
func (s *Source) Close() error { return unix.Close(s.fd) }
