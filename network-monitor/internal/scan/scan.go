// Package scan finds devices on the local network and checks a device's
// open TCP ports. Discovery needs no privileges: it sends one tiny UDP
// packet to every address in the subnet, which makes the kernel ARP for
// each one, then reads the answers from the kernel's ARP table.
package scan

import (
	"context"
	"net"
	"net/netip"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/procnet"
)

// MaxHosts caps a sweep. A /22 is the largest home subnet worth sweeping;
// bigger ones are swept around this machine's own address.
const MaxHosts = 1024

// Hosts returns the addresses to probe in prefix, excluding the network and
// broadcast addresses and self, at most MaxHosts of them centred on self.
func Hosts(prefix netip.Prefix, self netip.Addr) []netip.Addr {
	p := prefix.Masked()
	if !p.Addr().Is4() || p.Bits() < 16 {
		return nil
	}
	size := 1 << (32 - p.Bits())
	first := p.Addr()
	if size > MaxHosts {
		// Sweep the MaxHosts block that contains self.
		first = netip.PrefixFrom(self, 32-log2(MaxHosts)).Masked().Addr()
		size = MaxHosts
	}
	out := make([]netip.Addr, 0, size)
	a := first
	for i := 0; i < size; i++ {
		if i != 0 && i != size-1 && a != self {
			out = append(out, a)
		}
		a = a.Next()
	}
	return out
}

func log2(n int) int {
	b := 0
	for ; n > 1; n >>= 1 {
		b++
	}
	return b
}

// SightingsFromARP returns one sighting per MAC from the ARP table rows on
// iface that fall in prefix.
func SightingsFromARP(rows []procnet.ARPEntry, iface string, prefix netip.Prefix) []model.Sighting {
	seen := map[model.MAC]bool{}
	var out []model.Sighting
	for _, r := range rows {
		if r.Device != iface || !prefix.Contains(r.IP) || seen[r.MAC] {
			continue
		}
		seen[r.MAC] = true
		out = append(out, model.Sighting{MAC: r.MAC, IP: r.IP})
	}
	return out
}

// Sweep pokes every host so the kernel resolves it, then waits for answers.
// It returns when ctx ends or after settle. Errors from individual sends
// are expected (unreachable hosts) and ignored.
func Sweep(ctx context.Context, hosts []netip.Addr, settle time.Duration) {
	sem := make(chan struct{}, 64)
	var wg sync.WaitGroup
	for _, h := range hosts {
		if ctx.Err() != nil {
			break
		}
		sem <- struct{}{}
		wg.Add(1)
		go func(h netip.Addr) {
			defer wg.Done()
			defer func() { <-sem }()
			// Port 9 is the discard service; nothing needs to answer, the
			// kernel's ARP request is the point.
			c, err := net.DialTimeout("udp4", net.JoinHostPort(h.String(), "9"), time.Second)
			if err == nil {
				_, _ = c.Write([]byte{0})
				_ = c.Close()
			}
		}(h)
		// Pace the sweep so a home network sees ~200 ARPs a second.
		time.Sleep(5 * time.Millisecond)
	}
	wg.Wait()
	select {
	case <-ctx.Done():
	case <-time.After(settle):
	}
}

// CommonPorts are the TCP ports the quick scan of a new device checks.
func CommonPorts() []uint16 {
	return []uint16{21, 22, 23, 25, 53, 80, 110, 139, 143, 443, 445, 515, 548, 554, 631, 1883,
		3000, 3306, 3389, 5000, 5353, 5900, 7000, 8000, 8008, 8009, 8080, 8443, 8888, 9100, 32400, 49152, 62078}
}

// Dialer opens a TCP connection; tests pass a fake.
type Dialer func(ctx context.Context, address string) (net.Conn, error)

// NetDialer returns a Dialer with the given per-port timeout.
func NetDialer(timeout time.Duration) Dialer {
	d := net.Dialer{Timeout: timeout}
	return func(ctx context.Context, address string) (net.Conn, error) {
		return d.DialContext(ctx, "tcp", address)
	}
}

// PortScan tries each port on ip with dial and returns the open ones in
// order. It is a plain connect scan: it needs no privileges and completes
// the handshake, so the device sees an ordinary connection.
func PortScan(ctx context.Context, dial Dialer, ip string, ports []uint16) []uint16 {
	var mu sync.Mutex
	var open []uint16
	var wg sync.WaitGroup
	sem := make(chan struct{}, 16)
	for _, p := range ports {
		sem <- struct{}{}
		wg.Add(1)
		go func(p uint16) {
			defer wg.Done()
			defer func() { <-sem }()
			c, err := dial(ctx, net.JoinHostPort(ip, strconv.Itoa(int(p))))
			if err != nil {
				return
			}
			_ = c.Close()
			mu.Lock()
			open = append(open, p)
			mu.Unlock()
		}(p)
	}
	wg.Wait()
	slices.Sort(open)
	return open
}

// ScanDue reports whether a device scan should run now, given when the last
// one finished (zero = never). It runs every interval; and right away after
// startup when the last scan is older than stale (the machine was off).
func ScanDue(last, now time.Time, interval, stale time.Duration, atStartup bool) bool {
	if last.IsZero() {
		return true
	}
	age := now.Sub(last)
	if atStartup {
		return age > stale
	}
	return age >= interval
}
