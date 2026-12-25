// Package store keeps the daemon's history in SQLite: traffic snapshots and
// hourly totals, DNS lookups, clear-text logins, devices, scans and alerts.
// It is shell code: every function takes the database handle it works on.
package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"

	_ "modernc.org/sqlite" // pure-Go driver, so the daemon builds without cgo
)

const schema = `
CREATE TABLE IF NOT EXISTS traffic (
  at INTEGER NOT NULL, program TEXT NOT NULL,
  bytes_out INTEGER NOT NULL, bytes_in INTEGER NOT NULL, flows INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS traffic_at ON traffic(at);
CREATE TABLE IF NOT EXISTS traffic_hourly (
  hour INTEGER NOT NULL, program TEXT NOT NULL,
  bytes_out INTEGER NOT NULL, bytes_in INTEGER NOT NULL,
  PRIMARY KEY (hour, program));
CREATE TABLE IF NOT EXISTS dns (
  at INTEGER NOT NULL, name TEXT NOT NULL, qtype TEXT NOT NULL,
  server TEXT NOT NULL, program TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS dns_at ON dns(at);
CREATE TABLE IF NOT EXISTS cleartext (
  at INTEGER NOT NULL, protocol TEXT NOT NULL, remote TEXT NOT NULL,
  program TEXT NOT NULL, detail TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS devices (
  mac TEXT PRIMARY KEY, ip TEXT NOT NULL, vendor TEXT NOT NULL, kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL,
  open_ports TEXT NOT NULL DEFAULT '[]', known INTEGER NOT NULL DEFAULT 0,
  is_gateway INTEGER NOT NULL DEFAULT 0, is_self INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS scans (at INTEGER NOT NULL, found INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL,
  severity TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL,
  subject TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS alerts_at ON alerts(at);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`

// Open opens (creating if needed) the database at path.
func Open(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", "file:"+path+"?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=synchronous(NORMAL)")
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	// One writer avoids "database is locked" between the capture loop and
	// API handlers.
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(schema); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("create schema: %w", err)
	}
	return db, nil
}

// SaveSnapshot stores one interval's per-program traffic and adds it to the
// hourly totals, in one transaction.
func SaveSnapshot(ctx context.Context, db *sql.DB, s model.Snapshot) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	at := s.End.Unix()
	hour := s.End.Truncate(time.Hour).Unix()
	for _, p := range s.Programs {
		if _, err := tx.ExecContext(ctx, `INSERT INTO traffic VALUES (?,?,?,?,?)`, at, p.Program, p.BytesOut, p.BytesIn, p.Flows); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO traffic_hourly VALUES (?,?,?,?)
			ON CONFLICT(hour, program) DO UPDATE SET bytes_out = bytes_out + excluded.bytes_out, bytes_in = bytes_in + excluded.bytes_in`,
			hour, p.Program, p.BytesOut, p.BytesIn); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// ProgramTotals returns traffic per program since since, biggest first.
func ProgramTotals(ctx context.Context, db *sql.DB, since time.Time) ([]model.ProgramTraffic, error) {
	rows, err := db.QueryContext(ctx, `SELECT program, SUM(bytes_out), SUM(bytes_in), MAX(flows) FROM traffic
		WHERE at >= ? GROUP BY program ORDER BY SUM(bytes_out)+SUM(bytes_in) DESC LIMIT 50`, since.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.ProgramTraffic
	for rows.Next() {
		var p model.ProgramTraffic
		if err := rows.Scan(&p.Program, &p.BytesOut, &p.BytesIn, &p.Flows); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// HourlyTotals returns per-program totals from the hourly table since
// since, for ranges longer than raw snapshots are kept.
func HourlyTotals(ctx context.Context, db *sql.DB, since time.Time) ([]model.ProgramTraffic, error) {
	rows, err := db.QueryContext(ctx, `SELECT program, SUM(bytes_out), SUM(bytes_in) FROM traffic_hourly
		WHERE hour >= ? GROUP BY program ORDER BY SUM(bytes_out)+SUM(bytes_in) DESC LIMIT 50`, since.Truncate(time.Hour).Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.ProgramTraffic
	for rows.Next() {
		var p model.ProgramTraffic
		if err := rows.Scan(&p.Program, &p.BytesOut, &p.BytesIn); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// Point is total traffic in one time bucket.
type Point struct {
	At       time.Time `json:"at"`
	BytesOut uint64    `json:"bytes_out"`
	BytesIn  uint64    `json:"bytes_in"`
}

// Series returns total traffic since since in buckets of bucket width.
func Series(ctx context.Context, db *sql.DB, since time.Time, bucket time.Duration) ([]Point, error) {
	w := int64(bucket.Seconds())
	rows, err := db.QueryContext(ctx, `SELECT (at / ?) * ?, SUM(bytes_out), SUM(bytes_in) FROM traffic
		WHERE at >= ? GROUP BY 1 ORDER BY 1`, w, w, since.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Point
	for rows.Next() {
		var at int64
		var p Point
		if err := rows.Scan(&at, &p.BytesOut, &p.BytesIn); err != nil {
			return nil, err
		}
		p.At = time.Unix(at, 0)
		out = append(out, p)
	}
	return out, rows.Err()
}

// LatestSnapshot returns the most recent interval's per-program traffic.
func LatestSnapshot(ctx context.Context, db *sql.DB) ([]model.ProgramTraffic, time.Time, error) {
	var at sql.NullInt64
	if err := db.QueryRowContext(ctx, `SELECT MAX(at) FROM traffic`).Scan(&at); err != nil || !at.Valid {
		return nil, time.Time{}, err
	}
	rows, err := db.QueryContext(ctx, `SELECT program, bytes_out, bytes_in, flows FROM traffic WHERE at = ? ORDER BY bytes_out+bytes_in DESC`, at.Int64)
	if err != nil {
		return nil, time.Time{}, err
	}
	defer rows.Close()
	var out []model.ProgramTraffic
	for rows.Next() {
		var p model.ProgramTraffic
		if err := rows.Scan(&p.Program, &p.BytesOut, &p.BytesIn, &p.Flows); err != nil {
			return nil, time.Time{}, err
		}
		out = append(out, p)
	}
	return out, time.Unix(at.Int64, 0), rows.Err()
}

// SaveDNS stores DNS lookups.
func SaveDNS(ctx context.Context, db *sql.DB, qs []model.DNSQuery) error {
	return insertMany(ctx, db, len(qs), `INSERT INTO dns VALUES (?,?,?,?,?)`, func(i int) []any {
		q := qs[i]
		return []any{q.At.Unix(), q.Name, q.Type, q.Server, q.Program}
	})
}

// RecentDNS returns up to limit lookups, newest first, whose name contains
// filter (empty = all).
func RecentDNS(ctx context.Context, db *sql.DB, filter string, limit int) ([]model.DNSQuery, error) {
	rows, err := db.QueryContext(ctx, `SELECT at, name, qtype, server, program FROM dns
		WHERE name LIKE ? ESCAPE '\' ORDER BY at DESC LIMIT ?`, "%"+escapeLike(filter)+"%", limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.DNSQuery
	for rows.Next() {
		var q model.DNSQuery
		var at int64
		if err := rows.Scan(&at, &q.Name, &q.Type, &q.Server, &q.Program); err != nil {
			return nil, err
		}
		q.At = time.Unix(at, 0)
		out = append(out, q)
	}
	return out, rows.Err()
}

// TopDomains returns the most looked-up names since since, with counts.
func TopDomains(ctx context.Context, db *sql.DB, since time.Time, limit int) ([]NameCount, error) {
	rows, err := db.QueryContext(ctx, `SELECT name, COUNT(*) FROM dns WHERE at >= ? GROUP BY name ORDER BY 2 DESC LIMIT ?`, since.Unix(), limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []NameCount
	for rows.Next() {
		var n NameCount
		if err := rows.Scan(&n.Name, &n.Count); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

// NameCount is a name and how often it was seen.
type NameCount struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// SaveCleartext stores one clear-text login.
func SaveCleartext(ctx context.Context, db *sql.DB, c model.CleartextLogin) error {
	_, err := db.ExecContext(ctx, `INSERT INTO cleartext VALUES (?,?,?,?,?)`, c.At.Unix(), c.Protocol, c.Remote, c.Program, c.Detail)
	return err
}

// RecentCleartext returns clear-text logins since since, newest first.
func RecentCleartext(ctx context.Context, db *sql.DB, since time.Time) ([]model.CleartextLogin, error) {
	rows, err := db.QueryContext(ctx, `SELECT at, protocol, remote, program, detail FROM cleartext WHERE at >= ? ORDER BY at DESC LIMIT 200`, since.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.CleartextLogin
	for rows.Next() {
		var c model.CleartextLogin
		var at int64
		if err := rows.Scan(&at, &c.Protocol, &c.Remote, &c.Program, &c.Detail); err != nil {
			return nil, err
		}
		c.At = time.Unix(at, 0)
		out = append(out, c)
	}
	return out, rows.Err()
}

// Devices returns every device ever seen.
func Devices(ctx context.Context, db *sql.DB) (map[model.MAC]model.Device, error) {
	rows, err := db.QueryContext(ctx, `SELECT mac, ip, vendor, kind, name, first_seen, last_seen, open_ports, known, is_gateway, is_self FROM devices`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[model.MAC]model.Device{}
	for rows.Next() {
		var d model.Device
		var first, last int64
		var ports string
		if err := rows.Scan(&d.MAC, &d.IP, &d.Vendor, &d.Kind, &d.Name, &first, &last, &ports, &d.Known, &d.IsGateway, &d.IsSelf); err != nil {
			return nil, err
		}
		d.FirstSeen, d.LastSeen = time.Unix(first, 0), time.Unix(last, 0)
		_ = json.Unmarshal([]byte(ports), &d.OpenPorts) // a bad list just shows no ports
		out[d.MAC] = d
	}
	return out, rows.Err()
}

// SaveDevices writes devices (insert or replace) in one transaction.
func SaveDevices(ctx context.Context, db *sql.DB, ds []model.Device) error {
	return insertMany(ctx, db, len(ds), `INSERT OR REPLACE INTO devices VALUES (?,?,?,?,?,?,?,?,?,?,?)`, func(i int) []any {
		d := ds[i]
		ports, _ := json.Marshal(d.OpenPorts)
		if d.OpenPorts == nil {
			ports = []byte("[]")
		}
		return []any{string(d.MAC), d.IP, d.Vendor, string(d.Kind), d.Name, d.FirstSeen.Unix(), d.LastSeen.Unix(), string(ports), d.Known, d.IsGateway, d.IsSelf}
	})
}

// SaveScan records that a scan finished at at and found found devices.
func SaveScan(ctx context.Context, db *sql.DB, at time.Time, found int) error {
	_, err := db.ExecContext(ctx, `INSERT INTO scans VALUES (?,?)`, at.Unix(), found)
	return err
}

// LastScan returns when the last scan finished (zero if never).
func LastScan(ctx context.Context, db *sql.DB) (time.Time, error) {
	var at sql.NullInt64
	if err := db.QueryRowContext(ctx, `SELECT MAX(at) FROM scans`).Scan(&at); err != nil || !at.Valid {
		return time.Time{}, err
	}
	return time.Unix(at.Int64, 0), nil
}

// RecentAlertExists reports whether an alert of kind about subject was
// raised since since, so a repeat inside the cooldown can be skipped.
func RecentAlertExists(ctx context.Context, db *sql.DB, kind model.AlertKind, subject string, since time.Time) (bool, error) {
	var n int
	err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM alerts WHERE kind = ? AND subject = ? AND at >= ?`, string(kind), subject, since.Unix()).Scan(&n)
	return n > 0, err
}

// SaveAlert stores a and returns it with its ID.
func SaveAlert(ctx context.Context, db *sql.DB, a model.Alert) (model.Alert, error) {
	res, err := db.ExecContext(ctx, `INSERT INTO alerts (at, kind, severity, title, detail, subject) VALUES (?,?,?,?,?,?)`,
		a.At.Unix(), string(a.Kind), string(a.Severity), a.Title, a.Detail, a.Subject)
	if err != nil {
		return a, err
	}
	id, err := res.LastInsertId()
	a.ID = id
	return a, err
}

// Alerts returns alerts since since, newest first; unreadOnly filters.
func Alerts(ctx context.Context, db *sql.DB, since time.Time, unreadOnly bool) ([]model.Alert, error) {
	q := `SELECT id, at, kind, severity, title, detail, subject, read FROM alerts WHERE at >= ?`
	if unreadOnly {
		q += ` AND read = 0`
	}
	rows, err := db.QueryContext(ctx, q+` ORDER BY at DESC, id DESC LIMIT 500`, since.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.Alert
	for rows.Next() {
		var a model.Alert
		var at int64
		if err := rows.Scan(&a.ID, &at, &a.Kind, &a.Severity, &a.Title, &a.Detail, &a.Subject, &a.Read); err != nil {
			return nil, err
		}
		a.At = time.Unix(at, 0)
		out = append(out, a)
	}
	return out, rows.Err()
}

// MarkAlertsRead marks the given alerts read; an empty ids marks all.
func MarkAlertsRead(ctx context.Context, db *sql.DB, ids []int64) error {
	if len(ids) == 0 {
		_, err := db.ExecContext(ctx, `UPDATE alerts SET read = 1`)
		return err
	}
	return insertMany(ctx, db, len(ids), `UPDATE alerts SET read = 1 WHERE id = ?`, func(i int) []any { return []any{ids[i]} })
}

// GetKV returns the value stored under key, or "" when absent.
func GetKV(ctx context.Context, db *sql.DB, key string) (string, error) {
	var v string
	err := db.QueryRowContext(ctx, `SELECT value FROM kv WHERE key = ?`, key).Scan(&v)
	if err == sql.ErrNoRows {
		return "", nil
	}
	return v, err
}

// SetKV stores value under key.
func SetKV(ctx context.Context, db *sql.DB, key, value string) error {
	_, err := db.ExecContext(ctx, `INSERT INTO kv VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, value)
	return err
}

// Prune deletes history past its retention (spec: Storage): raw traffic
// after 48 hours, DNS after 30 days, everything else after 90 days.
func Prune(ctx context.Context, db *sql.DB, now time.Time) error {
	day := 24 * time.Hour
	for _, q := range []struct {
		sql string
		age time.Duration
	}{
		{`DELETE FROM traffic WHERE at < ?`, 2 * day},
		{`DELETE FROM dns WHERE at < ?`, 30 * day},
		{`DELETE FROM traffic_hourly WHERE hour < ?`, 90 * day},
		{`DELETE FROM cleartext WHERE at < ?`, 90 * day},
		{`DELETE FROM alerts WHERE at < ?`, 90 * day},
		{`DELETE FROM scans WHERE at < ?`, 90 * day},
	} {
		if _, err := db.ExecContext(ctx, q.sql, now.Add(-q.age).Unix()); err != nil {
			return err
		}
	}
	return nil
}

func insertMany(ctx context.Context, db *sql.DB, n int, stmt string, args func(int) []any) error {
	if n == 0 {
		return nil
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	st, err := tx.PrepareContext(ctx, stmt)
	if err != nil {
		return err
	}
	defer st.Close()
	for i := 0; i < n; i++ {
		if _, err := st.ExecContext(ctx, args(i)...); err != nil {
			return err
		}
	}
	return tx.Commit()
}
