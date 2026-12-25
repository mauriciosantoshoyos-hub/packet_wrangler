package dashboard

import (
	"context"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/logx"
)

const tok = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func setup(t *testing.T) (*Server, config.Paths) {
	t.Helper()
	dir := t.TempDir()
	paths := config.Paths{Config: filepath.Join(dir, "c"), State: filepath.Join(dir, "s"), Data: filepath.Join(dir, "d")}
	s, err := New(Deps{Paths: paths, SSHDir: filepath.Join(dir, "ssh"), Log: logx.Discard(), Web: fstest.MapFS{"index.html": {Data: []byte("<p>ui</p>")}}, Version: "t", Token: tok, Ctx: context.Background()})
	if err != nil {
		t.Fatal(err)
	}
	return s, paths
}

func do(t *testing.T, h http.Handler, method, path, host, auth, body string) (int, string) {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Host = host
	if auth != "" {
		req.Header.Set("Authorization", "Bearer "+auth)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Code, rec.Body.String()
}

func TestGuards(t *testing.T) {
	s, _ := setup(t)
	h := s.Handler(47821)
	if code, _ := do(t, h, "GET", "/api/hello", "evil.example:47821", tok, ""); code != http.StatusMisdirectedRequest {
		t.Fatalf("rebinding host allowed: %d", code)
	}
	if code, _ := do(t, h, "GET", "/api/hello", "127.0.0.1:47821", "", ""); code != 401 {
		t.Fatalf("no token: %d", code)
	}
	if code, body := do(t, h, "GET", "/", "localhost:47821", "", ""); code != 200 || !strings.Contains(body, "ui") {
		t.Fatalf("static: %d %s", code, body)
	}
	if code, _ := do(t, h, "GET", "/api/hello", "127.0.0.1:47821", tok, ""); code != 200 {
		t.Fatalf("hello: %d", code)
	}
}

func TestUIAndMachines(t *testing.T) {
	s, paths := setup(t)
	h := s.Handler(47821)
	host := "127.0.0.1:47821"
	if code, _ := do(t, h, "PUT", "/api/ui", host, tok, `{"tooltips":false,"theme":"light","font_size":18}`); code != 200 {
		t.Fatalf("ui: %d", code)
	}
	if code, _ := do(t, h, "PUT", "/api/ui", host, tok, `{"tooltips":false,"theme":"purple","font_size":18}`); code != 400 {
		t.Fatalf("bad theme: %d", code)
	}
	reloaded, _ := LoadSettings(paths.Config)
	if reloaded.UI.Theme != "light" || reloaded.UI.FontSize != 18 || reloaded.UI.Tooltips {
		t.Fatalf("not remembered: %+v", reloaded.UI)
	}
	if code, _ := do(t, h, "POST", "/api/machines", host, tok, `{"name":"pad","user":"m","host":"-oProxyCommand=sh","allowed_from":[]}`); code != 400 {
		t.Fatalf("option-looking host accepted: %d", code)
	}
	code, body := do(t, h, "POST", "/api/machines", host, tok, `{"name":"pad","user":"m","host":"192.168.1.20","allowed_from":["192.168.1.10"]}`)
	if code != 200 {
		t.Fatalf("add: %d %s", code, body)
	}
	code, body = do(t, h, "GET", "/api/machines", host, tok, "")
	if code != 200 || !strings.Contains(body, `"name":"pad"`) || !strings.Contains(body, `"local":true`) || strings.Contains(body, `"token":"`) {
		t.Fatalf("list: %s", body)
	}
	st, _ := os.Stat(filepath.Join(paths.Config, "dashboard.json"))
	if st.Mode().Perm() != 0o600 {
		t.Fatalf("settings mode %v", st.Mode())
	}
	id := s.settings().Machines[0].ID
	if code, body := do(t, h, "GET", "/api/m/"+id+"/v1/status", host, tok, ""); code != 503 || !strings.Contains(body, "isn't set up") {
		t.Fatalf("unset machine proxy: %d %s", code, body)
	}
	if code, _ := do(t, h, "DELETE", "/api/machines/"+id, host, tok, ""); code != 200 {
		t.Fatal("delete")
	}
}

func TestProxyToLocalDaemon(t *testing.T) {
	s, paths := setup(t)
	var gotAuth, gotPath string
	fake := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth, gotPath = r.Header.Get("Authorization"), r.URL.Path+"?"+r.URL.RawQuery
		_, _ = io.WriteString(w, `{"ok":true}`)
	}))
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	fake.Listener = ln
	fake.Start()
	defer fake.Close()
	port := ln.Addr().(*net.TCPAddr).Port
	cfg := config.DefaultDaemon()
	cfg.Port = port
	_ = os.MkdirAll(paths.Config, 0o700)
	if err := config.SaveDaemon(paths.Config, cfg); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(paths.Config, "token"), []byte("daemon-token\n"), 0o600)
	code, body := do(t, s.Handler(47821), "GET", "/api/m/local/v1/dns?q=x", "127.0.0.1:47821", tok, "")
	if code != 200 || body != `{"ok":true}` {
		t.Fatalf("proxy: %d %s", code, body)
	}
	if gotAuth != "Bearer daemon-token" || gotPath != "/v1/dns?q=x" {
		t.Fatalf("daemon saw %q %q (port %s)", gotAuth, gotPath, strconv.Itoa(port))
	}
}
