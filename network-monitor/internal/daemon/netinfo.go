package daemon

import (
	"net"
	"net/netip"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/procnet"
)

// NetInfo is what the daemon knows about the network it is on.
type NetInfo struct {
	Iface    string
	Gateway  netip.Addr
	Prefix   netip.Prefix // this machine's IPv4 subnet on Iface
	SelfIP   netip.Addr
	SelfIPs  []netip.Addr
	SelfMACs []model.MAC
}

// Valid reports whether there is an interface with an IPv4 subnet to watch.
func (n NetInfo) Valid() bool { return n.Iface != "" && n.Prefix.IsValid() }

// readNetInfo finds the interface to watch: the configured one, else the
// default route's.
func readNetInfo(procRoot, configured string) NetInfo {
	gw, routeIface, _ := procnet.ReadDefaultGateway(procRoot)
	info := NetInfo{Iface: configured, Gateway: gw}
	if info.Iface == "" {
		info.Iface = routeIface
	}
	ifaces, err := net.Interfaces()
	if err != nil {
		return info
	}
	for _, ifi := range ifaces {
		if ifi.Flags&net.FlagLoopback != 0 {
			continue
		}
		if mac, err := model.ParseMAC(ifi.HardwareAddr.String()); err == nil {
			info.SelfMACs = append(info.SelfMACs, mac)
		}
		addrs, _ := ifi.Addrs()
		for _, a := range addrs {
			p, err := netip.ParsePrefix(a.String())
			if err != nil {
				continue
			}
			info.SelfIPs = append(info.SelfIPs, p.Addr())
			if ifi.Name == info.Iface && p.Addr().Is4() && !info.Prefix.IsValid() {
				info.Prefix, info.SelfIP = p.Masked(), p.Addr()
			}
		}
	}
	return info
}

func isSelf(info NetInfo, a netip.Addr) bool {
	for _, s := range info.SelfIPs {
		if s == a {
			return true
		}
	}
	return a.IsLoopback()
}
