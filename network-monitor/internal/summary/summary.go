// Package summary builds the weekly summary from history. It is pure: the
// caller fetches the rows and passes them in. See spec.md, Weekly summary.
package summary

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

// Input is the history the summary covers.
type Input struct {
	Host       string
	From, To   time.Time
	Devices    []model.Device
	Programs   []model.ProgramTraffic
	Alerts     []model.Alert
	Cleartext  []model.CleartextLogin
	TopDomains []NameCount
}

// NameCount is a domain and its lookup count.
type NameCount struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// Summary is the weekly summary shown on the Weekly tab.
type Summary struct {
	Host        string                 `json:"host"`
	From        time.Time              `json:"from"`
	To          time.Time              `json:"to"`
	NewDevices  []model.Device         `json:"new_devices"`
	DeviceCount int                    `json:"device_count"`
	TopPrograms []model.ProgramTraffic `json:"top_programs"`
	TotalOut    uint64                 `json:"total_out"`
	TotalIn     uint64                 `json:"total_in"`
	AlertCounts map[string]int         `json:"alert_counts"`
	Critical    []model.Alert          `json:"critical"`
	Cleartext   []model.CleartextLogin `json:"cleartext"`
	TopDomains  []NameCount            `json:"top_domains"`
}

// Build returns the summary for in.
func Build(in Input) Summary {
	s := Summary{Host: in.Host, From: in.From, To: in.To, AlertCounts: map[string]int{},
		NewDevices: []model.Device{}, Critical: []model.Alert{},
		Cleartext: orEmpty(in.Cleartext), TopDomains: orEmpty(in.TopDomains)}
	for _, d := range in.Devices {
		if !d.LastSeen.Before(in.From) {
			s.DeviceCount++
		}
		if !d.FirstSeen.Before(in.From) && !d.FirstSeen.After(in.To) && !d.IsSelf {
			s.NewDevices = append(s.NewDevices, d)
		}
	}
	sort.Slice(s.NewDevices, func(i, j int) bool { return s.NewDevices[i].FirstSeen.Before(s.NewDevices[j].FirstSeen) })
	for _, p := range in.Programs {
		s.TotalOut += p.BytesOut
		s.TotalIn += p.BytesIn
	}
	s.TopPrograms = orEmpty(in.Programs[:min(10, len(in.Programs))])
	for _, a := range in.Alerts {
		s.AlertCounts[string(a.Kind)]++
		if a.Severity == model.SevCritical {
			s.Critical = append(s.Critical, a)
		}
	}
	return s
}

// FileName returns the timestamp-first name for a summary written at t.
func FileName(t time.Time) string {
	return t.Format("2006-01-02T150405") + "-weekly-summary.md"
}

// Markdown renders s as the text saved to the summaries folder.
func Markdown(s Summary) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# Weekly network summary for %s\n\n%s to %s\n\n", s.Host, s.From.Format("Mon Jan 2"), s.To.Format("Mon Jan 2, 2006"))
	fmt.Fprintf(&b, "- Devices seen: %d\n- New devices: %d\n- Traffic: %s sent, %s received\n\n", s.DeviceCount, len(s.NewDevices), Bytes(s.TotalOut), Bytes(s.TotalIn))
	b.WriteString("## New devices\n\n")
	if len(s.NewDevices) == 0 {
		b.WriteString("None.\n")
	}
	for _, d := range s.NewDevices {
		fmt.Fprintf(&b, "- %s %s (%s), first seen %s\n", d.IP, d.MAC, orUnknown(d.Vendor), d.FirstSeen.Format("Mon 15:04"))
	}
	b.WriteString("\n## Top programs\n\n")
	for _, p := range s.TopPrograms {
		fmt.Fprintf(&b, "- %s: %s sent, %s received\n", p.Program, Bytes(p.BytesOut), Bytes(p.BytesIn))
	}
	b.WriteString("\n## Flagged\n\n")
	if len(s.Critical) == 0 && len(s.Cleartext) == 0 {
		b.WriteString("Nothing flagged.\n")
	}
	for _, a := range s.Critical {
		fmt.Fprintf(&b, "- %s: %s\n", a.At.Format("Mon 15:04"), a.Title)
	}
	for _, c := range s.Cleartext {
		fmt.Fprintf(&b, "- %s: %s by %s to %s\n", c.At.Format("Mon 15:04"), c.Detail, c.Program, c.Remote)
	}
	return b.String()
}

// orEmpty keeps JSON lists as [] rather than null.
func orEmpty[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}

func orUnknown(s string) string {
	if s == "" {
		return "unknown maker"
	}
	return s
}

// Bytes formats n with binary units ("1.5 MiB").
func Bytes(n uint64) string {
	const unit = 1024
	if n < unit {
		return fmt.Sprintf("%d B", n)
	}
	div, exp := uint64(unit), 0
	for m := n / unit; m >= unit && exp < 4; m /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%.1f %ciB", float64(n)/float64(div), "KMGTP"[exp])
}

// Due reports whether a new weekly summary should be written, given when the
// last was written (zero = never) and when the daemon first started.
func Due(last, firstStart, now time.Time) bool {
	week := 7 * 24 * time.Hour
	if last.IsZero() {
		return now.Sub(firstStart) >= week
	}
	return now.Sub(last) >= week
}
