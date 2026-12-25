// Package traffic adds up bytes per program over one interval and turns
// the totals into a Snapshot.
package traffic

import (
	"sort"
	"time"

	"github.com/mauriciosantoshoyos-hub/packet_wrangler/network-monitor/internal/model"
)

type progTotals struct {
	out, in uint64
	flows   map[model.FlowKey]bool
}

// Acc is the running total for the current interval. It is owned by the
// daemon's single engine goroutine and updated in place, because it sees
// every packet: copying a map per packet would be the hot path's whole cost
// (a performance exception, see the coding-style skill).
type Acc struct {
	progs map[string]*progTotals
}

// NewAcc returns an empty accumulator.
func NewAcc() Acc { return Acc{progs: map[string]*progTotals{}} }

// Add counts n bytes of flow for program. outgoing says which way.
func Add(acc Acc, program string, flow model.FlowKey, outgoing bool, n int) {
	p := acc.progs[program]
	if p == nil {
		p = &progTotals{flows: map[model.FlowKey]bool{}}
		acc.progs[program] = p
	}
	if outgoing {
		p.out += uint64(n)
	} else {
		p.in += uint64(n)
	}
	p.flows[flow] = true
}

// Finish returns the Snapshot for the interval from start to end, biggest
// program first. acc is not changed; start a NewAcc for the next interval.
func Finish(acc Acc, start, end time.Time) model.Snapshot {
	out := make([]model.ProgramTraffic, 0, len(acc.progs))
	for name, p := range acc.progs {
		out = append(out, model.ProgramTraffic{Program: name, BytesOut: p.out, BytesIn: p.in, Flows: len(p.flows)})
	}
	sort.Slice(out, func(i, j int) bool {
		a, b := out[i].BytesOut+out[i].BytesIn, out[j].BytesOut+out[j].BytesIn
		if a != b {
			return a > b
		}
		return out[i].Program < out[j].Program
	})
	return model.Snapshot{Start: start, End: end, Programs: out}
}

// DNSKey identifies a lookup for de-duplication.
type DNSKey struct {
	Name, Program string
}

// ShouldLogDNS reports whether a lookup of key at at is new enough to log:
// programs repeat the same lookup many times a minute, and one line per
// minute is enough to see who looked up what. It returns the updated cache
// of last-logged times (a new map; seen is not changed).
func ShouldLogDNS(seen map[DNSKey]time.Time, key DNSKey, at time.Time, window time.Duration) (map[DNSKey]time.Time, bool) {
	if last, ok := seen[key]; ok && at.Sub(last) < window {
		return seen, false
	}
	next := make(map[DNSKey]time.Time, len(seen)+1)
	for k, t := range seen {
		if at.Sub(t) < window {
			next[k] = t
		}
	}
	next[key] = at
	return next, true
}
