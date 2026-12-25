// Command nmd is the network monitor daemon. Run one on every machine you
// want to watch. It stays in the foreground for its supervisor (Shepherd),
// listens on 127.0.0.1 only, and needs cap_net_raw for traffic capture.
// See ../../spec.md.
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
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"golang.org/x/sys/unix"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/daemon"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/logx"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/store"
)

// version is set at build time with -ldflags "-X main.version=...".
var version = "dev"

func main() {
	showVersion := flag.Bool("version", false, "print the version and exit")
	printToken := flag.Bool("print-token", false, "print the API token path and exit")
	flag.Parse()
	if *showVersion {
		fmt.Println(version)
		return
	}
	home, _ := os.UserHomeDir()
	paths := config.ResolvePaths(os.Getenv, home)
	if *printToken {
		fmt.Println(filepath.Join(paths.Config, "token"))
		return
	}
	os.Exit(run(paths))
}

func run(paths config.Paths) int {
	signal.Ignore(syscall.SIGPIPE)
	lock, err := takeLock()
	if err != nil {
		fmt.Fprintln(os.Stderr, "nmd:", err)
		// Exit 0 so a supervisor doesn't restart a duplicate in a loop.
		return 0
	}
	defer lock.Close()

	level := new(slog.LevelVar)
	lw, err := logx.Open(paths.State, "daemon", logx.DefaultLimits(), true)
	var log *slog.Logger
	if err != nil {
		fmt.Fprintln(os.Stderr, "nmd: logs unavailable:", err)
		log = logx.NewLogger(os.Stderr, "daemon", level)
	} else {
		defer lw.Close()
		log = logx.NewLogger(lw, "daemon", level)
	}
	log.Info("Daemon starting", "ev", "daemon.start", "version", version)

	for _, d := range []string{paths.Config, paths.Data} {
		_ = os.MkdirAll(d, 0o700)
	}
	cfg, cerr := config.LoadDaemon(paths.Config)
	if cerr != nil {
		log.Warn("Settings rejected", "ev", "config.rejected", "reason", cerr.Error())
	}
	if cfg.Debug {
		level.Set(slog.LevelDebug)
	}
	token, err := config.LoadOrCreateToken(paths.Config)
	if err != nil {
		log.Error("Could not create the API token", "ev", "daemon.error", "err", err.Error())
		return 1
	}
	db, err := store.Open(filepath.Join(paths.Data, "history.db"))
	if err != nil {
		log.Error("Could not open the history database", "ev", "daemon.error", "err", err.Error())
		return 1
	}
	defer db.Close()

	halted := func() bool { return lw != nil && lw.Halted() }
	eng := daemon.NewEngine(daemon.Deps{DB: db, Log: log, Level: level, Paths: paths, ProcRoot: "/proc", Version: version, Halted: halted, LogDir: paths.State}, cfg)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
	defer stop()

	addr := net.JoinHostPort("127.0.0.1", strconv.Itoa(cfg.Port))
	srv := &http.Server{Addr: addr, Handler: eng.Handler(token), ReadHeaderTimeout: 5 * time.Second, WriteTimeout: 30 * time.Second}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		log.Error("Could not listen", "ev", "daemon.error", "addr", addr, "err", err.Error())
		return 1
	}
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("API server stopped", "ev", "api.error", "err", err.Error())
			stop()
		}
	}()
	if lw != nil {
		go hourlyCleanup(ctx, lw)
	}
	runErr := eng.Run(ctx)
	sctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = srv.Shutdown(sctx)
	if runErr != nil {
		log.Error("Daemon stopped with an error", "ev", "daemon.stop", "err", runErr.Error())
		return 1
	}
	log.Info("Daemon stopped", "ev", "daemon.stop", "reason", "signal")
	return 0
}

func hourlyCleanup(ctx context.Context, lw *logx.Writer) {
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			lw.Cleanup()
		}
	}
}

// takeLock holds an flock in the runtime dir so only one daemon runs per
// user.
func takeLock() (*os.File, error) {
	dir := os.Getenv("XDG_RUNTIME_DIR")
	if dir == "" {
		dir = filepath.Join(os.TempDir(), fmt.Sprintf("%s-%d", config.App, os.Getuid()))
	} else {
		dir = filepath.Join(dir, config.App)
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	f, err := os.OpenFile(filepath.Join(dir, "nmd.lock"), os.O_CREATE|os.O_RDWR, 0o600)
	if err != nil {
		return nil, err
	}
	if err := unix.Flock(int(f.Fd()), unix.LOCK_EX|unix.LOCK_NB); err != nil {
		_ = f.Close()
		return nil, errors.New("another nmd is already running")
	}
	return f, nil
}
