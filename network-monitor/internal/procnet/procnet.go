// Package procnet reads Linux /proc to tie network sockets to the programs
// that own them, and to find the default gateway and the ARP table. Parsing
// is pure (text in, values out); the Read* functions are the thin shell.
package procnet

import (
	"bufio"
	"encoding/binary"
	"encoding/hex"
	"net/netip"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// Socket is one row of /proc/net/{tcp,tcp6,udp,udp6}.
type Socket struct {
	Proto  model.Proto
	Local  model.Endpoint
	Remote model.Endpoint
	UID    int
	Inode  uint64
}

// ParseSockets parses the text of a /proc/net/tcp-style table for proto.
// Rows that don't parse are skipped: the kernel's format is stable, so a
// bad row means a truncated read, not something to report.
func ParseSockets(text string, proto model.Proto) []Socket {
	lines := strings.Split(text, "\n")
	out := make([]Socket, 0, len(lines))
	for _, line := range lines[min(1, len(lines)):] {
		f := strings.Fields(line)
		if len(f) < 10 {
			continue
		}
		local, ok1 := parseHexEndpoint(f[1])
		remote, ok2 := parseHexEndpoint(f[2])
		uid, err1 := strconv.Atoi(f[7])
		inode, err2 := strconv.ParseUint(f[9], 10, 64)
		if !ok1 || !ok2 || err1 != nil || err2 != nil {
			continue
		}
		out = append(out, Socket{Proto: proto, Local: local, Remote: remote, UID: uid, Inode: inode})
	}
	return out
}

// parseHexEndpoint decodes "0100007F:0035". The kernel prints each 32-bit
// word of the address in host (little-endian) order.
func parseHexEndpoint(s string) (model.Endpoint, bool) {
	addrHex, portHex, ok := strings.Cut(s, ":")
	if !ok {
		return model.Endpoint{}, false
	}
	raw, err := hex.DecodeString(addrHex)
	port, perr := strconv.ParseUint(portHex, 16, 16)
	if err != nil || perr != nil || (len(raw) != 4 && len(raw) != 16) {
		return model.Endpoint{}, false
	}
	fixed := make([]byte, len(raw))
	for i := 0; i < len(raw); i += 4 {
		binary.BigEndian.PutUint32(fixed[i:], binary.LittleEndian.Uint32(raw[i:]))
	}
	var addr netip.Addr
	if len(fixed) == 4 {
		addr = netip.AddrFrom4([4]byte(fixed))
	} else {
		addr = netip.AddrFrom16([16]byte(fixed)).Unmap()
	}
	return model.Endpoint{Addr: addr, Port: uint16(port)}, true
}

// Index finds the program that owns a flow.
type Index struct {
	exact     map[model.FlowKey]string
	byLocal   map[localKey]string
	byPortAny map[localKey]string
}

type localKey struct {
	proto model.Proto
	port  uint16
	addr  netip.Addr
}

// BuildIndex joins sockets with owners (socket inode → program name).
func BuildIndex(sockets []Socket, owners map[uint64]string) Index {
	idx := Index{exact: map[model.FlowKey]string{}, byLocal: map[localKey]string{}, byPortAny: map[localKey]string{}}
	for _, s := range sockets {
		name, ok := owners[s.Inode]
		if !ok || s.Inode == 0 {
			continue
		}
		idx.exact[model.FlowKey{Proto: s.Proto, Local: s.Local, Remote: s.Remote}] = name
		idx.byLocal[localKey{s.Proto, s.Local.Port, s.Local.Addr}] = name
		idx.byPortAny[localKey{proto: s.Proto, port: s.Local.Port}] = name
	}
	return idx
}

// Lookup returns the program for key. It tries the exact connection, then
// the local address and port (unconnected UDP sockets and listeners), then
// the local port alone (sockets bound to 0.0.0.0 or ::).
func Lookup(idx Index, key model.FlowKey) (string, bool) {
	k := model.FlowKey{Proto: key.Proto, Local: key.Local, Remote: key.Remote}
	if n, ok := idx.exact[k]; ok {
		return n, true
	}
	if n, ok := idx.byLocal[localKey{key.Proto, key.Local.Port, key.Local.Addr}]; ok {
		return n, true
	}
	if n, ok := idx.byPortAny[localKey{proto: key.Proto, port: key.Local.Port}]; ok {
		return n, true
	}
	return "", false
}

// ParseSocketLink returns the inode from a /proc/PID/fd link target such as
// "socket:[12345]".
func ParseSocketLink(target string) (uint64, bool) {
	if !strings.HasPrefix(target, "socket:[") || !strings.HasSuffix(target, "]") {
		return 0, false
	}
	n, err := strconv.ParseUint(target[8:len(target)-1], 10, 64)
	return n, err == nil
}

// ParseDefaultGateway returns the gateway and interface of the default
// route from the text of /proc/net/route.
func ParseDefaultGateway(text string) (gw netip.Addr, iface string, ok bool) {
	for _, line := range strings.Split(text, "\n")[1:] {
		f := strings.Fields(line)
		if len(f) < 3 || f[1] != "00000000" {
			continue
		}
		raw, err := hex.DecodeString(f[2])
		if err != nil || len(raw) != 4 {
			continue
		}
		// Host byte order again: reverse the four bytes.
		return netip.AddrFrom4([4]byte{raw[3], raw[2], raw[1], raw[0]}), f[0], true
	}
	return netip.Addr{}, "", false
}

// ARPEntry is one complete row of /proc/net/arp.
type ARPEntry struct {
	IP     netip.Addr
	MAC    model.MAC
	Device string
}

// ParseARPTable returns the complete entries (flag 0x2) of /proc/net/arp.
// Incomplete entries are hosts that didn't answer.
func ParseARPTable(text string) []ARPEntry {
	var out []ARPEntry
	for _, line := range strings.Split(text, "\n")[1:] {
		f := strings.Fields(line)
		if len(f) < 6 {
			continue
		}
		flags, err := strconv.ParseUint(strings.TrimPrefix(f[2], "0x"), 16, 32)
		ip, ierr := netip.ParseAddr(f[0])
		mac, merr := model.ParseMAC(f[3])
		if err != nil || ierr != nil || merr != nil || flags&0x2 == 0 || mac == "00:00:00:00:00:00" {
			continue
		}
		out = append(out, ARPEntry{IP: ip, MAC: mac, Device: f[5]})
	}
	return out
}

// ReadSockets reads all four socket tables. Missing tables (IPv6 disabled)
// are skipped.
func ReadSockets(procRoot string) []Socket {
	var out []Socket
	for _, t := range []struct {
		file  string
		proto model.Proto
	}{{"tcp", model.TCP}, {"tcp6", model.TCP}, {"udp", model.UDP}, {"udp6", model.UDP}} {
		b, err := os.ReadFile(filepath.Join(procRoot, "net", t.file))
		if err == nil {
			out = append(out, ParseSockets(string(b), t.proto)...)
		}
	}
	return out
}

// ReadOwners maps socket inodes to program names by walking /proc/PID/fd.
// Processes the daemon may not inspect (another user's, without
// cap_sys_ptrace) are skipped and their traffic shows as unknown.
func ReadOwners(procRoot string) map[uint64]string {
	owners := map[uint64]string{}
	pids, err := os.ReadDir(procRoot)
	if err != nil {
		return owners
	}
	for _, p := range pids {
		if _, err := strconv.Atoi(p.Name()); err != nil {
			continue
		}
		dir := filepath.Join(procRoot, p.Name())
		fds, err := os.ReadDir(filepath.Join(dir, "fd"))
		if err != nil {
			continue
		}
		name := readComm(dir)
		for _, fd := range fds {
			target, err := os.Readlink(filepath.Join(dir, "fd", fd.Name()))
			if err != nil {
				continue
			}
			if inode, ok := ParseSocketLink(target); ok {
				owners[inode] = name
			}
		}
	}
	return owners
}

func readComm(dir string) string {
	b, err := os.ReadFile(filepath.Join(dir, "comm"))
	if err != nil {
		return model.UnknownProgram
	}
	return strings.TrimSpace(string(b))
}

// ReadDefaultGateway reads /proc/net/route.
func ReadDefaultGateway(procRoot string) (netip.Addr, string, bool) {
	b, err := os.ReadFile(filepath.Join(procRoot, "net", "route"))
	if err != nil {
		return netip.Addr{}, "", false
	}
	return ParseDefaultGateway(string(b))
}

// ReadARPTable reads /proc/net/arp.
func ReadARPTable(procRoot string) []ARPEntry {
	f, err := os.Open(filepath.Join(procRoot, "net", "arp"))
	if err != nil {
		return nil
	}
	defer f.Close()
	var sb strings.Builder
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		sb.WriteString(sc.Text())
		sb.WriteByte('\n')
	}
	return ParseARPTable(sb.String())
}
