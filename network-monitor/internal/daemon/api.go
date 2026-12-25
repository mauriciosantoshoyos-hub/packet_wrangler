package daemon

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/config"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/store"
)

// APIVersion is bumped when the API changes incompatibly; the dashboard
// refuses a daemon with another version.
const APIVersion = 1

type handler func(w http.ResponseWriter, r *http.Request) error

// Handler returns the daemon's HTTP API. Every request needs the Bearer
// token; the listener is bound to 127.0.0.1, so remote dashboards come in
// through an SSH tunnel (spec: Remote machines).
func (e *Engine) Handler(token string) http.Handler {
	mux := http.NewServeMux()
	route := func(pattern string, h handler) { mux.Handle(pattern, e.wrap(h)) }
	route("GET /v1/hello", e.hello)
	route("GET /v1/status", func(w http.ResponseWriter, r *http.Request) error { return writeJSON(w, e.Status()) })
	route("GET /v1/overview", e.overview)
	route("GET /v1/traffic", e.traffic)
	route("GET /v1/dns", e.dns)
	route("GET /v1/cleartext", e.cleartext)
	route("GET /v1/devices", e.devices)
	route("PATCH /v1/devices/{mac}", e.patchDevice)
	route("POST /v1/devices/{mac}/portscan", e.portScanDevice)
	route("POST /v1/scan", func(w http.ResponseWriter, r *http.Request) error {
		return okOrErr(w, e.send(r.Context(), command{kind: "scan"}))
	})
	route("GET /v1/alerts", e.alerts)
	route("POST /v1/alerts/read", e.readAlerts)
	route("GET /v1/summary", func(w http.ResponseWriter, r *http.Request) error {
		s, err := BuildSummary(r.Context(), e.deps.DB, e.Status().Host, time.Now())
		if err != nil {
			return err
		}
		return writeJSON(w, s)
	})
	route("GET /v1/config", func(w http.ResponseWriter, r *http.Request) error { return writeJSON(w, e.Config()) })
	route("PUT /v1/config", e.putConfig)
	route("POST /v1/vendors/update", func(w http.ResponseWriter, r *http.Request) error {
		return okOrErr(w, e.UpdateVendors(r.Context()))
	})
	return requireToken(token, mux)
}

func requireToken(token string, next http.Handler) http.Handler {
	want := []byte("Bearer " + token)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), want) != 1 {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
		next.ServeHTTP(w, r)
	})
}

func (e *Engine) wrap(h handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				e.deps.Log.Error("API handler panicked", "ev", "api.panic", "path", r.URL.Path)
				http.Error(w, `{"error":"internal error"}`, http.StatusInternalServerError)
			}
		}()
		if err := h(w, r); err != nil {
			writeErr(w, e, err)
		}
	})
}

func writeErr(w http.ResponseWriter, e *Engine, err error) {
	var me model.Error
	status := http.StatusInternalServerError
	msg := "internal error"
	if errors.As(err, &me) {
		msg = me.Msg
		switch me.Kind {
		case model.KindInvalid:
			status = http.StatusBadRequest
		case model.KindNotFound:
			status = http.StatusNotFound
		case model.KindUnavailable:
			status = http.StatusServiceUnavailable
		}
	} else {
		e.deps.Log.Error("API request failed", "ev", "api.error", "err", err.Error())
		if errors.Is(err, context.DeadlineExceeded) {
			msg = "timed out"
		}
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

func writeJSON(w http.ResponseWriter, v any) error {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	return json.NewEncoder(w).Encode(v)
}

func okOrErr(w http.ResponseWriter, err error) error {
	if err != nil {
		return err
	}
	return writeJSON(w, map[string]bool{"ok": true})
}

func decode(r *http.Request, v any) error {
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	if err := d.Decode(v); err != nil {
		return model.Errorf(model.KindInvalid, "bad request body: %v", err)
	}
	return nil
}

func (e *Engine) hello(w http.ResponseWriter, r *http.Request) error {
	s := e.Status()
	return writeJSON(w, map[string]any{"app": config.App, "api": APIVersion, "version": s.Version, "host": s.Host})
}

func minutesParam(r *http.Request, def, max int) int {
	n, err := strconv.Atoi(r.URL.Query().Get("minutes"))
	if err != nil || n <= 0 {
		return def
	}
	return min(n, max)
}

func (e *Engine) overview(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	db := e.deps.DB
	live, liveAt, err := store.LatestSnapshot(ctx, db)
	if err != nil {
		return err
	}
	hour, err := store.ProgramTotals(ctx, db, time.Now().Add(-time.Hour))
	if err != nil {
		return err
	}
	alerts, err := store.Alerts(ctx, db, time.Now().Add(-7*24*time.Hour), false)
	if err != nil {
		return err
	}
	ds, err := store.Devices(ctx, db)
	if err != nil {
		return err
	}
	online, newCount := 0, 0
	for _, d := range ds {
		if time.Since(d.LastSeen) < 2*time.Duration(e.Config().ScanHours)*time.Hour {
			online++
		}
		if !d.Known {
			newCount++
		}
	}
	unread := 0
	for _, a := range alerts {
		if !a.Read {
			unread++
		}
	}
	return writeJSON(w, map[string]any{
		"status": e.Status(), "live": nonNil(live), "live_at": liveAt, "hour": nonNil(hour),
		"alerts": nonNil(alerts[:min(8, len(alerts))]), "unread_alerts": unread,
		"devices_total": len(ds), "devices_online": online, "devices_unreviewed": newCount,
	})
}

func nonNil[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}

func (e *Engine) traffic(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	mins := minutesParam(r, 60, 48*60)
	since := time.Now().Add(-time.Duration(mins) * time.Minute)
	progs, err := store.ProgramTotals(ctx, e.deps.DB, since)
	if err != nil {
		return err
	}
	bucket := time.Duration(max(e.Config().IntervalSeconds, mins*60/120)) * time.Second
	series, err := store.Series(ctx, e.deps.DB, since, bucket)
	if err != nil {
		return err
	}
	return writeJSON(w, map[string]any{"minutes": mins, "bucket_seconds": int(bucket.Seconds()), "programs": nonNil(progs), "series": nonNil(series)})
}

func (e *Engine) dns(w http.ResponseWriter, r *http.Request) error {
	limit, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || limit <= 0 || limit > 1000 {
		limit = 300
	}
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	if len(q) > 253 {
		return model.Errorf(model.KindInvalid, "search is too long")
	}
	list, err := store.RecentDNS(r.Context(), e.deps.DB, q, limit)
	if err != nil {
		return err
	}
	top, err := store.TopDomains(r.Context(), e.deps.DB, time.Now().Add(-24*time.Hour), 12)
	if err != nil {
		return err
	}
	return writeJSON(w, map[string]any{"queries": nonNil(list), "top": nonNil(top)})
}

func (e *Engine) cleartext(w http.ResponseWriter, r *http.Request) error {
	list, err := store.RecentCleartext(r.Context(), e.deps.DB, time.Now().Add(-30*24*time.Hour))
	if err != nil {
		return err
	}
	return writeJSON(w, nonNil(list))
}

func (e *Engine) devices(w http.ResponseWriter, r *http.Request) error {
	ds, err := store.Devices(r.Context(), e.deps.DB)
	if err != nil {
		return err
	}
	out := make([]model.Device, 0, len(ds))
	for _, d := range ds {
		if d.OpenPorts == nil {
			d.OpenPorts = []uint16{}
		}
		out = append(out, d)
	}
	return writeJSON(w, out)
}

type devicePatch struct {
	Name  *string `json:"name"`
	Known *bool   `json:"known"`
}

func (e *Engine) patchDevice(w http.ResponseWriter, r *http.Request) error {
	mac, err := model.ParseMAC(r.PathValue("mac"))
	if err != nil {
		return err
	}
	var p devicePatch
	if err := decode(r, &p); err != nil {
		return err
	}
	ds, err := store.Devices(r.Context(), e.deps.DB)
	if err != nil {
		return err
	}
	d, ok := ds[mac]
	if !ok {
		return model.Errorf(model.KindNotFound, "no such device")
	}
	if p.Name != nil {
		name := strings.TrimSpace(*p.Name)
		if len(name) > 64 {
			return model.Errorf(model.KindInvalid, "name must be 64 characters or fewer")
		}
		d.Name = name
	}
	if p.Known != nil {
		d.Known = *p.Known
	}
	if err := e.send(r.Context(), command{kind: "device", device: d}); err != nil {
		return err
	}
	return writeJSON(w, d)
}

func (e *Engine) portScanDevice(w http.ResponseWriter, r *http.Request) error {
	mac, err := model.ParseMAC(r.PathValue("mac"))
	if err != nil {
		return err
	}
	return okOrErr(w, e.send(r.Context(), command{kind: "portscan", mac: mac}))
}

func (e *Engine) alerts(w http.ResponseWriter, r *http.Request) error {
	days, err := strconv.Atoi(r.URL.Query().Get("days"))
	if err != nil || days <= 0 || days > 90 {
		days = 30
	}
	list, err := store.Alerts(r.Context(), e.deps.DB, time.Now().Add(-time.Duration(days)*24*time.Hour), r.URL.Query().Get("unread") == "1")
	if err != nil {
		return err
	}
	return writeJSON(w, nonNil(list))
}

func (e *Engine) readAlerts(w http.ResponseWriter, r *http.Request) error {
	var body struct {
		IDs []int64 `json:"ids"`
		All bool    `json:"all"`
	}
	if err := decode(r, &body); err != nil {
		return err
	}
	if !body.All && len(body.IDs) == 0 {
		return model.Errorf(model.KindInvalid, "give ids or all")
	}
	if len(body.IDs) > 1000 {
		return model.Errorf(model.KindInvalid, "too many ids")
	}
	ids := body.IDs
	if body.All {
		ids = nil
	}
	return okOrErr(w, store.MarkAlertsRead(r.Context(), e.deps.DB, ids))
}

func (e *Engine) putConfig(w http.ResponseWriter, r *http.Request) error {
	cfg := e.Config()
	if err := decode(r, &cfg); err != nil {
		return err
	}
	// The port can't change under a running listener or a tunnel's key.
	cfg.Port = e.Config().Port
	if err := config.Validate(cfg); err != nil {
		return err
	}
	if err := e.send(r.Context(), command{kind: "config", cfg: cfg}); err != nil {
		return err
	}
	return writeJSON(w, cfg)
}
