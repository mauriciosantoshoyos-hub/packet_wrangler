// Command nm is the network monitor dashboard: a small local server for the
// Svelte UI, opened as an app window in the browser. It runs as the user
// with no extra privileges. See ../../spec.md.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/dashboard"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/logx"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/web"
)

// version is set at build time with -ldflags "-X main.version=...".
var version = "dev"

func main() {
	port := flag.Int("port", config.DefaultDashboardPort, "port on 127.0.0.1 to serve the dashboard on")
	open := flag.Bool("open", false, "open the dashboard window once the server is up")
	showVersion := flag.Bool("version", false, "print the version and exit")
	flag.Parse()
	if *showVersion {
		fmt.Println(version)
		return
	}
	os.Exit(run(*port, *open))
}

func run(port int, open bool) int {
	home, _ := os.UserHomeDir()
	paths := config.ResolvePaths(os.Getenv, home)
	level := new(slog.LevelVar)
	lw, err := logx.Open(paths.State, "dashboard", logx.DefaultLimits(), false)
	var log *slog.Logger
	if err != nil {
		log = logx.NewLogger(os.Stderr, "dashboard", level)
	} else {
		defer lw.Close()
		log = logx.NewLogger(lw, "dashboard", level)
	}

	addr := net.JoinHostPort("127.0.0.1", strconv.Itoa(port))
	if url, ok := runningURL(); ok && answers(addr) {
		// Already running: just open another window onto it.
		fmt.Println(url)
		if open {
			openWindow(url, log)
		}
		return 0
	}

	token, err := config.NewToken()
	if err != nil {
		fmt.Fprintln(os.Stderr, "nm:", err)
		return 1
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
	defer stop()
	srv, err := dashboard.New(dashboard.Deps{Paths: paths, SSHDir: filepath.Join(home, ".ssh"), Log: log, Web: web.Dist(), Version: version, Token: token, Ctx: ctx})
	if err != nil {
		fmt.Fprintln(os.Stderr, "nm:", err)
		return 1
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		fmt.Fprintln(os.Stderr, "nm: could not listen on", addr+":", err)
		return 1
	}
	url := fmt.Sprintf("http://%s/#k=%s", addr, token)
	writeURL(url)
	defer removeURL()
	hs := &http.Server{Handler: srv.Handler(port), ReadHeaderTimeout: 5 * time.Second}
	go func() {
		if err := hs.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("Dashboard server stopped", "ev", "dashboard.error", "err", err.Error())
			stop()
		}
	}()
	log.Info("Dashboard started", "ev", "dashboard.start", "version", version, "addr", addr)
	fmt.Println("Network Monitor dashboard:", url)
	if open {
		openWindow(url, log)
	}
	<-ctx.Done()
	sctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = hs.Shutdown(sctx)
	log.Info("Dashboard stopped", "ev", "dashboard.stop", "reason", "signal")
	return 0
}

func runtimeFile() string {
	dir := os.Getenv("XDG_RUNTIME_DIR")
	if dir == "" {
		dir = filepath.Join(os.TempDir(), fmt.Sprintf("%s-%d", config.App, os.Getuid()))
	} else {
		dir = filepath.Join(dir, config.App)
	}
	return filepath.Join(dir, "dashboard-url")
}

// The URL holds the session key, so it lives in the 0700 runtime dir only.
func writeURL(url string) { _ = config.WriteFileAtomic(runtimeFile(), []byte(url), 0o600) }

func removeURL() { _ = os.Remove(runtimeFile()) }

func runningURL() (string, bool) {
	b, err := os.ReadFile(runtimeFile())
	return string(b), err == nil && len(b) > 0
}

func answers(addr string) bool {
	c, err := net.DialTimeout("tcp", addr, 300*time.Millisecond)
	if err == nil {
		_ = c.Close()
	}
	return err == nil
}

// openWindow opens url as an app window: $NM_BROWSER if set, else a
// Chromium-family browser in --app mode (a window with no tabs or address
// bar), else whatever xdg-open picks. The browser outlives nm.
func openWindow(url string, log *slog.Logger) {
	var cmd *exec.Cmd
	if b := os.Getenv("NM_BROWSER"); b != "" {
		cmd = exec.Command(b, url)
	} else {
		for _, b := range []string{"ungoogled-chromium", "chromium", "chromium-browser", "google-chrome"} {
			if p, err := exec.LookPath(b); err == nil {
				cmd = exec.Command(p, "--app="+url, "--class=network-monitor")
				break
			}
		}
		if cmd == nil {
			cmd = exec.Command("xdg-open", url)
		}
	}
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	if err := cmd.Start(); err != nil {
		log.Warn("Could not open a browser window", "ev", "dashboard.open_failed", "err", err.Error())
		fmt.Println("Open this address in your browser:", url)
		return
	}
	go func() { _ = cmd.Wait() }()
}
