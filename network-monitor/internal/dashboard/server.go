package dashboard

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"net/http/httputil"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/sshkeys"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/tunnel"
)

// Deps is what the server needs from the shell.
type Deps struct {
	Paths   config.Paths
	SSHDir  string
	Log     *slog.Logger
	Web     fs.FS
	Version string
	// Token guards the API: the UI gets it in the URL it is opened with.
	Token string
	// Ctx lives as long as the dashboard; tunnels stop when it ends.
	Ctx context.Context
}

// Server is the dashboard's running state.
type Server struct {
	deps    Deps
	mu      sync.Mutex
	set     Settings
	tunnels *tunnel.Manager
}

// New loads settings and returns a server.
func New(d Deps) (*Server, error) {
	s, err := LoadSettings(d.Paths.Config)
	if err != nil {
		d.Log.Warn("Dashboard settings rejected, using defaults", "ev", "config.rejected", "reason", err.Error())
	}
	return &Server{deps: d, set: s, tunnels: tunnel.NewManager()}, nil
}

// AppKeyPath is the app's own tunnel key (private half).
func (s *Server) AppKeyPath() string {
	return filepath.Join(s.deps.Paths.Data, "ssh", "nm-tunnel_ed25519")
}

func (s *Server) settings() Settings {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.set
}

func (s *Server) update(f func(Settings) (Settings, error)) (Settings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	next, err := f(s.set)
	if err != nil {
		return s.set, err
	}
	if err := SaveSettings(s.deps.Paths.Config, next); err != nil {
		return s.set, err
	}
	s.set = next
	return next, nil
}

type handler func(w http.ResponseWriter, r *http.Request) error

// Handler returns the dashboard's HTTP handler.
func (s *Server) Handler(listenPort int) http.Handler {
	mux := http.NewServeMux()
	api := func(pattern string, h handler) { mux.Handle(pattern, s.guard(h)) }
	api("GET /api/hello", func(w http.ResponseWriter, r *http.Request) error {
		return writeJSON(w, map[string]any{"version": s.deps.Version, "local_id": LocalID})
	})
	api("GET /api/ui", func(w http.ResponseWriter, r *http.Request) error { return writeJSON(w, s.settings().UI) })
	api("PUT /api/ui", s.putUI)
	api("GET /api/machines", s.listMachines)
	api("POST /api/machines", s.saveMachine)
	api("PUT /api/machines/{id}", s.saveMachine)
	api("DELETE /api/machines/{id}", s.deleteMachine)
	api("POST /api/machines/{id}/setup", s.setupMachine)
	api("GET /api/machines/{id}/keys", s.remoteKeys)
	api("POST /api/machines/{id}/keys", s.installKey)
	api("POST /api/machines/{id}/keys/remove", s.removeKey)
	api("GET /api/keys", s.localKeys)
	api("POST /api/keys", s.generateKey)
	api("DELETE /api/keys/{name}", s.retireKey)
	api("GET /api/self-addresses", s.selfAddresses)
	mux.Handle("/api/m/{id}/v1/", s.guard(s.proxy))
	mux.Handle("/", uiHandler(s.deps.Web))
	return hostCheck(listenPort, securityHeaders(mux))
}

// hostCheck refuses requests whose Host isn't this listener, which stops
// DNS-rebinding pages from reaching the API through the browser.
func hostCheck(port int, next http.Handler) http.Handler {
	ok := map[string]bool{"127.0.0.1:" + strconv.Itoa(port): true, "localhost:" + strconv.Itoa(port): true}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !ok[r.Host] {
			http.Error(w, "wrong host", http.StatusMisdirectedRequest)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		next.ServeHTTP(w, r)
	})
}

func (s *Server) guard(h handler) http.Handler {
	want := []byte("Bearer " + s.deps.Token)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), want) != 1 {
			writeError(w, http.StatusUnauthorized, "open the dashboard from its launcher (the link holds its key)")
			return
		}
		defer func() {
			if v := recover(); v != nil {
				s.deps.Log.Error("Dashboard handler panicked", "ev", "api.panic", "path", r.URL.Path)
				writeError(w, http.StatusInternalServerError, "internal error")
			}
		}()
		r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
		if err := h(w, r); err != nil {
			s.fail(w, err)
		}
	})
}

func (s *Server) fail(w http.ResponseWriter, err error) {
	var me model.Error
	if errors.As(err, &me) {
		code := map[model.ErrorKind]int{model.KindInvalid: 400, model.KindNotFound: 404, model.KindUnavailable: 503, model.KindIO: 500}[me.Kind]
		if code == 0 {
			code = 500
		}
		writeError(w, code, me.Msg)
		return
	}
	s.deps.Log.Error("Dashboard request failed", "ev", "api.error", "err", err.Error())
	writeError(w, http.StatusInternalServerError, "internal error")
}

func writeError(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

func writeJSON(w http.ResponseWriter, v any) error {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	return json.NewEncoder(w).Encode(v)
}

func decode(r *http.Request, v any) error {
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	if err := d.Decode(v); err != nil {
		return model.Errorf(model.KindInvalid, "bad request body: %v", err)
	}
	return nil
}

func (s *Server) putUI(w http.ResponseWriter, r *http.Request) error {
	var u UI
	if err := decode(r, &u); err != nil {
		return err
	}
	if err := ValidateUI(u); err != nil {
		return err
	}
	_, err := s.update(func(st Settings) (Settings, error) {
		st.UI = u
		return st, nil
	})
	if err != nil {
		return err
	}
	return writeJSON(w, u)
}

// MachineView is a machine as the UI sees it: no token, plus live state.
type MachineView struct {
	Machine
	Local  bool         `json:"local"`
	Ready  bool         `json:"ready"`
	Tunnel tunnel.State `json:"tunnel"`
}

func (s *Server) listMachines(w http.ResponseWriter, r *http.Request) error {
	host, _ := os.Hostname()
	out := []MachineView{{Machine: Machine{ID: LocalID, Name: host + " (this machine)", Host: "127.0.0.1", DaemonPort: config.DefaultDaemonPort}, Local: true, Ready: true}}
	for _, m := range s.settings().Machines {
		v := MachineView{Machine: m, Ready: m.Token != "", Tunnel: s.tunnels.State(m.ID)}
		v.Token = ""
		out = append(out, v)
	}
	return writeJSON(w, out)
}

func (s *Server) saveMachine(w http.ResponseWriter, r *http.Request) error {
	var m Machine
	if err := decode(r, &m); err != nil {
		return err
	}
	if id := r.PathValue("id"); id != "" {
		m.ID = id
	} else {
		m.ID = newID()
	}
	if m.ID == LocalID {
		return model.Errorf(model.KindInvalid, "this machine can't be edited")
	}
	if m.Port == 0 {
		m.Port = 22
	}
	if m.DaemonPort == 0 {
		m.DaemonPort = config.DefaultDaemonPort
	}
	m.Name = strings.TrimSpace(m.Name)
	if err := ValidateMachine(m); err != nil {
		return err
	}
	saved, err := s.update(func(st Settings) (Settings, error) {
		if old, ok := FindMachine(st, m.ID); ok {
			m.Token = old.Token
		} else if r.PathValue("id") != "" {
			return st, model.Errorf(model.KindNotFound, "no such machine")
		}
		return WithMachine(st, m), nil
	})
	if err != nil {
		return err
	}
	s.tunnels.Stop(m.ID)
	got, _ := FindMachine(saved, m.ID)
	got.Token = ""
	return writeJSON(w, got)
}

func newID() string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return "m" + hex.EncodeToString(b)
}

func (s *Server) deleteMachine(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	if _, err := s.update(func(st Settings) (Settings, error) {
		if _, ok := FindMachine(st, id); !ok {
			return st, model.Errorf(model.KindNotFound, "no such machine")
		}
		return WithoutMachine(st, id), nil
	}); err != nil {
		return err
	}
	s.tunnels.Stop(id)
	return writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) machine(id string) (Machine, error) {
	m, ok := FindMachine(s.settings(), id)
	if !ok {
		return Machine{}, model.Errorf(model.KindNotFound, "no such machine")
	}
	return m, nil
}

func target(m Machine) sshkeys.Target {
	return sshkeys.Target{User: m.User, Host: m.Host, Port: m.Port}
}

// ensureAppKey makes the tunnel key the first time it is needed.
func (s *Server) ensureAppKey(ctx context.Context) (sshkeys.Key, error) {
	path := s.AppKeyPath()
	if keys := sshkeys.ListLocal(filepath.Join(filepath.Dir(path), "none"), path); len(keys) > 0 && keys[0].IsApp {
		return keys[0], nil
	}
	host, _ := os.Hostname()
	return sshkeys.Generate(ctx, filepath.Dir(path), filepath.Base(path), "ed25519", "network-monitor-tunnel@"+sanitize(host))
}

func sanitize(s string) string {
	return strings.Map(func(r rune) rune {
		if r == '"' || r == '\n' || r == ' ' {
			return '-'
		}
		return r
	}, s)
}

// setupMachine installs the restricted tunnel key on the machine with the
// user's own SSH access, fetches the daemon token, then opens the tunnel.
func (s *Server) setupMachine(w http.ResponseWriter, r *http.Request) error {
	m, err := s.machine(r.PathValue("id"))
	if err != nil {
		return err
	}
	if len(m.AllowedFrom) == 0 {
		return model.Errorf(model.KindInvalid, "add the addresses this dashboard connects from first")
	}
	key, err := s.ensureAppKey(r.Context())
	if err != nil {
		return err
	}
	line, err := sshkeys.TunnelLine(key, m.AllowedFrom, m.DaemonPort)
	if err != nil {
		return err
	}
	if err := sshkeys.InstallLine(r.Context(), target(m), key.Body, line); err != nil {
		return err
	}
	tok, err := sshkeys.FetchToken(r.Context(), target(m))
	if err != nil {
		return err
	}
	if _, err := s.update(func(st Settings) (Settings, error) {
		m.Token = tok
		return WithMachine(st, m), nil
	}); err != nil {
		return err
	}
	s.tunnels.Stop(m.ID)
	s.deps.Log.Info("Remote machine set up", "ev", "machine.setup", "machine", m.ID)
	return writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) localKeys(w http.ResponseWriter, r *http.Request) error {
	keys := sshkeys.ListLocal(s.deps.SSHDir, s.AppKeyPath())
	if keys == nil {
		keys = []sshkeys.Key{}
	}
	return writeJSON(w, keys)
}

func (s *Server) generateKey(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		Name    string `json:"name"`
		Type    string `json:"type"`
		Comment string `json:"comment"`
	}
	if err := decode(r, &body); err != nil {
		return err
	}
	k, err := sshkeys.Generate(r.Context(), s.deps.SSHDir, body.Name, body.Type, body.Comment)
	if err != nil {
		return err
	}
	s.deps.Log.Info("SSH key created", "ev", "sshkey.created", "name", k.Name)
	return writeJSON(w, k)
}

func (s *Server) retireKey(w http.ResponseWriter, r *http.Request) error {
	name := r.PathValue("name")
	if filepath.Join(s.deps.SSHDir, name) == s.AppKeyPath() {
		return model.Errorf(model.KindInvalid, "the tunnel key can't be removed here")
	}
	where, err := sshkeys.Retire(s.deps.SSHDir, name, time.Now())
	if err != nil {
		return err
	}
	s.deps.Log.Info("SSH key moved aside", "ev", "sshkey.retired", "name", name)
	return writeJSON(w, map[string]string{"moved_to": where})
}

func (s *Server) remoteKeys(w http.ResponseWriter, r *http.Request) error {
	m, err := s.machine(r.PathValue("id"))
	if err != nil {
		return err
	}
	keys, err := sshkeys.ListRemote(r.Context(), target(m))
	if err != nil {
		return err
	}
	if keys == nil {
		keys = []sshkeys.Key{}
	}
	return writeJSON(w, keys)
}

func (s *Server) installKey(w http.ResponseWriter, r *http.Request) error {
	m, err := s.machine(r.PathValue("id"))
	if err != nil {
		return err
	}
	var body struct {
		Name string `json:"name"`
	}
	if err := decode(r, &body); err != nil {
		return err
	}
	var key sshkeys.Key
	for _, k := range sshkeys.ListLocal(s.deps.SSHDir, s.AppKeyPath()) {
		if k.Name == body.Name {
			key = k
		}
	}
	if key.Body == "" {
		return model.Errorf(model.KindNotFound, "no local key named %s", body.Name)
	}
	if key.IsApp {
		return model.Errorf(model.KindInvalid, "use Set up on the Machines tab for the tunnel key, so it gets its limits")
	}
	line := strings.TrimSpace(key.Type + " " + key.Body + " " + key.Comment)
	if err := sshkeys.InstallLine(r.Context(), target(m), key.Body, line); err != nil {
		return err
	}
	s.deps.Log.Info("SSH key added to machine", "ev", "sshkey.installed", "machine", m.ID, "name", key.Name)
	return writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) removeKey(w http.ResponseWriter, r *http.Request) error {
	m, err := s.machine(r.PathValue("id"))
	if err != nil {
		return err
	}
	var body struct {
		Body string `json:"body"`
	}
	if err := decode(r, &body); err != nil {
		return err
	}
	if err := sshkeys.RemoveKey(r.Context(), target(m), body.Body); err != nil {
		return err
	}
	s.deps.Log.Info("SSH key removed from machine", "ev", "sshkey.removed", "machine", m.ID)
	return writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) selfAddresses(w http.ResponseWriter, r *http.Request) error {
	var out []string
	ifaces, _ := net.Interfaces()
	for _, ifi := range ifaces {
		if ifi.Flags&net.FlagLoopback != 0 || ifi.Flags&net.FlagUp == 0 {
			continue
		}
		addrs, _ := ifi.Addrs()
		for _, a := range addrs {
			if p, err := netip.ParsePrefix(a.String()); err == nil && !p.Addr().IsLinkLocalUnicast() {
				out = append(out, p.Addr().String())
			}
		}
	}
	if out == nil {
		out = []string{}
	}
	return writeJSON(w, out)
}

// proxy forwards /api/m/{id}/v1/... to that machine's daemon, swapping in
// the daemon's token, so the UI never holds daemon tokens.
func (s *Server) proxy(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	port, token, err := s.daemonEndpoint(r.Context(), id)
	if err != nil {
		return err
	}
	rest := strings.TrimPrefix(r.URL.Path, "/api/m/"+id)
	target := &url.URL{Scheme: "http", Host: net.JoinHostPort("127.0.0.1", strconv.Itoa(port))}
	rp := &httputil.ReverseProxy{
		Rewrite: func(pr *httputil.ProxyRequest) {
			pr.SetURL(target)
			pr.Out.URL.Path = rest
			pr.Out.URL.RawPath = ""
			pr.Out.Host = target.Host
			pr.Out.Header.Set("Authorization", "Bearer "+token)
		},
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			writeError(w, http.StatusBadGateway, "the daemon on this machine isn't answering; is nmd running?")
		},
	}
	rp.ServeHTTP(w, r)
	return nil
}

func (s *Server) daemonEndpoint(ctx context.Context, id string) (int, string, error) {
	if id == LocalID {
		b, err := os.ReadFile(filepath.Join(s.deps.Paths.Config, "token"))
		if err != nil {
			return 0, "", model.Errorf(model.KindUnavailable, "the local daemon has not run yet (no token); start nmd")
		}
		cfg, _ := config.LoadDaemon(s.deps.Paths.Config)
		return cfg.Port, strings.TrimSpace(string(b)), nil
	}
	m, err := s.machine(id)
	if err != nil {
		return 0, "", err
	}
	if m.Token == "" {
		return 0, "", model.Errorf(model.KindUnavailable, "this machine isn't set up yet; use Set up on the Machines tab")
	}
	port, err := s.tunnels.Ensure(s.deps.Ctx, m.ID, tunnel.Spec{User: m.User, Host: m.Host, Port: m.Port, DaemonPort: m.DaemonPort, KeyPath: s.AppKeyPath()})
	if err != nil {
		return 0, "", err
	}
	if !tunnel.WaitUp(ctx, port, 8*time.Second) {
		st := s.tunnels.State(m.ID)
		return 0, "", model.Errorf(model.KindUnavailable, "the SSH tunnel to %s isn't up yet: %s", m.Host, firstLine(st.LastError))
	}
	return port, m.Token, nil
}

func firstLine(s string) string {
	line, _, _ := strings.Cut(strings.TrimSpace(s), "\n")
	if line == "" {
		return "still connecting"
	}
	return line[:min(len(line), 200)]
}

// uiHandler serves the built UI, or a note when it hasn't been built.
func uiHandler(web fs.FS) http.Handler {
	if _, err := fs.Stat(web, "index.html"); err != nil {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write([]byte(`<!doctype html><meta charset="utf-8"><title>Network Monitor</title>` +
				`<p>The UI hasn't been built. Run ./start.scm, or "npm run build" in web/ and rebuild nm.</p>`))
		})
	}
	return http.FileServerFS(web)
}
