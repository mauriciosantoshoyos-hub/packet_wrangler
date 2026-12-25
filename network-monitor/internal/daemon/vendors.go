package daemon

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/oui"
)

// maybeUpdateVendors downloads the full IEEE maker list in the background
// when it is missing or over 90 days old. Failure keeps the old table; it is
// a nicety, not a requirement.
func (e *Engine) maybeUpdateVendors(ctx context.Context) {
	path := filepath.Join(e.deps.Paths.Data, oui.FileName)
	if st, err := os.Stat(path); err == nil && time.Since(st.ModTime()) < 90*24*time.Hour {
		return
	}
	go func() {
		defer func() { _ = recover() }()
		if err := e.UpdateVendors(ctx); err != nil {
			e.deps.Log.Warn("Vendor list download failed", "ev", "vendors.error", "err", err.Error())
		}
	}()
}

// UpdateVendors downloads the IEEE list, checks it parses, saves it and
// swaps it in. It returns the number of makers now known.
func (e *Engine) UpdateVendors(ctx context.Context) error {
	cctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodGet, oui.IEEEURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "network-monitor")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return fmt.Errorf("download: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("download: HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 20<<20))
	if err != nil {
		return fmt.Errorf("download: %w", err)
	}
	t, err := oui.ParseIEEECSV(bytes.NewReader(body))
	if err != nil {
		return err
	}
	if err := config.WriteFileAtomic(filepath.Join(e.deps.Paths.Data, oui.FileName), body, 0o600); err != nil {
		return err
	}
	e.vendors.Store(&t)
	e.deps.Log.Info("Vendor list updated", "ev", "vendors.updated", "count", len(t))
	return nil
}
