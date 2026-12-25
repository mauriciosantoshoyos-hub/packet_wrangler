// Package tunnel keeps one SSH port-forward open per remote machine, so the
// dashboard can reach that machine's daemon on its 127.0.0.1. It restarts a
// dropped tunnel with backoff. See spec.md, Remote machines.
package tunnel

import (
	"context"
	"fmt"
	"net"
	"os/exec"
	"strconv"
	"sync"
	"syscall"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/sshkeys"
)

// Spec says how to reach one remote daemon.
type Spec struct {
	User       string
	Host       string
	Port       int
	DaemonPort int
	KeyPath    string
}

// State is a tunnel's condition, shown on the Machines tab.
type State struct {
	Up        bool      `json:"up"`
	LocalPort int       `json:"local_port"`
	LastError string    `json:"last_error"`
	Since     time.Time `json:"since"`
}

// Args returns the ssh arguments for a tunnel from 127.0.0.1:local to the
// daemon. -N opens no shell; the key's own options on the remote side
// allow nothing else anyway.
func Args(s Spec, local int) []string {
	return []string{"-N", "-T",
		"-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes",
		"-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=3",
		"-o", "IdentitiesOnly=yes", "-o", "IdentityFile=" + s.KeyPath,
		"-o", "ConnectTimeout=10",
		"-p", strconv.Itoa(s.Port),
		"-L", fmt.Sprintf("127.0.0.1:%d:127.0.0.1:%d", local, s.DaemonPort),
		"--", s.User + "@" + s.Host}
}

// Backoff returns the wait before restart attempt n (0-based): 1s doubling
// to a 60s cap.
func Backoff(n int) time.Duration {
	d := time.Second << min(n, 6)
	return min(d, 60*time.Second)
}

// Manager runs tunnels. It is a small stateful shell object.
type Manager struct {
	mu      sync.Mutex
	tunnels map[string]*running
}

type running struct {
	spec   Spec
	cancel context.CancelFunc
	state  State
}

// NewManager returns a manager with no tunnels.
func NewManager() *Manager { return &Manager{tunnels: map[string]*running{}} }

// Ensure starts the tunnel for id if it isn't running with this spec, and
// returns its local port.
func (m *Manager) Ensure(ctx context.Context, id string, s Spec) (int, error) {
	if err := sshkeys.ValidateHost(s.Host); err != nil {
		return 0, err
	}
	if err := sshkeys.ValidateUser(s.User); err != nil {
		return 0, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if r, ok := m.tunnels[id]; ok && r.spec == s {
		return r.state.LocalPort, nil
	} else if ok {
		r.cancel()
	}
	port, err := freePort()
	if err != nil {
		return 0, err
	}
	tctx, cancel := context.WithCancel(ctx)
	r := &running{spec: s, cancel: cancel, state: State{LocalPort: port}}
	m.tunnels[id] = r
	go m.supervise(tctx, id, r)
	return port, nil
}

// Stop closes the tunnel for id.
func (m *Manager) Stop(id string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if r, ok := m.tunnels[id]; ok {
		r.cancel()
		delete(m.tunnels, id)
	}
}

// State returns id's tunnel state.
func (m *Manager) State(id string) State {
	m.mu.Lock()
	defer m.mu.Unlock()
	if r, ok := m.tunnels[id]; ok {
		return r.state
	}
	return State{}
}

// WaitUp waits until the local end accepts connections or timeout passes.
func WaitUp(ctx context.Context, port int, timeout time.Duration) bool {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) && ctx.Err() == nil {
		c, err := net.DialTimeout("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)), 300*time.Millisecond)
		if err == nil {
			_ = c.Close()
			return true
		}
		time.Sleep(200 * time.Millisecond)
	}
	return false
}

func (m *Manager) supervise(ctx context.Context, id string, r *running) {
	for attempt := 0; ctx.Err() == nil; attempt++ {
		cmd := exec.CommandContext(ctx, "ssh", Args(r.spec, r.state.LocalPort)...)
		// If the dashboard dies without cleaning up, the kernel still
		// stops its tunnels.
		cmd.SysProcAttr = &syscall.SysProcAttr{Pdeathsig: syscall.SIGTERM}
		var errb limited
		cmd.Stderr = &errb
		started := time.Now()
		err := cmd.Start()
		if err == nil {
			m.set(r, func(s State) State { return State{Up: true, LocalPort: s.LocalPort, Since: time.Now()} })
			err = cmd.Wait()
		}
		if ctx.Err() != nil {
			return
		}
		msg := errb.String()
		if msg == "" && err != nil {
			msg = err.Error()
		}
		m.set(r, func(s State) State { return State{LocalPort: s.LocalPort, LastError: msg, Since: time.Now()} })
		if time.Since(started) > 2*time.Minute {
			attempt = 0 // it was up for a while; this is a fresh drop
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(Backoff(attempt)):
		}
	}
}

func (m *Manager) set(r *running, f func(State) State) {
	m.mu.Lock()
	defer m.mu.Unlock()
	r.state = f(r.state)
}

func freePort() (int, error) {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer l.Close()
	return l.Addr().(*net.TCPAddr).Port, nil
}

// limited keeps the last 2 KB of ssh's error output.
type limited struct {
	mu  sync.Mutex
	buf []byte
}

func (l *limited) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.buf = append(l.buf, p...)
	if len(l.buf) > 2048 {
		l.buf = l.buf[len(l.buf)-2048:]
	}
	return len(p), nil
}

func (l *limited) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return string(l.buf)
}
