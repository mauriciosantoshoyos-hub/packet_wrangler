<script>
  import { bytes, clock } from '../lib/format.js';
  // Sent and received bytes per second over time, as two soft areas.
  let { series = [], bucket = 60 } = $props();
  const W = 900, H = 240, PAD = 46;
  let hover = $state(-1);

  let pts = $derived(series.map((p) => ({ t: Date.parse(p.at), o: p.bytes_out / bucket, i: p.bytes_in / bucket })));
  let maxY = $derived(Math.max(1, ...pts.map((p) => Math.max(p.o, p.i))));
  let t0 = $derived(pts.length ? pts[0].t : 0);
  let t1 = $derived(pts.length ? pts[pts.length - 1].t : 1);
  const x = (t) => PAD + ((t - t0) / Math.max(1, t1 - t0)) * (W - PAD - 10);
  const y = (v) => H - 24 - (v / maxY) * (H - 40);
  function area(key) {
    if (pts.length === 0) return '';
    const top = pts.map((p) => `${x(p.t)},${y(p[key])}`).join(' L');
    return `M${x(pts[0].t)},${y(0)} L${top} L${x(pts[pts.length - 1].t)},${y(0)} Z`;
  }
  function line(key) {
    return pts.map((p, n) => `${n ? 'L' : 'M'}${x(p.t)},${y(p[key])}`).join(' ');
  }
  function move(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = -1, dist = Infinity;
    pts.forEach((p, n) => { const d = Math.abs(x(p.t) - px); if (d < dist) { dist = d; best = n; } });
    hover = best;
  }
  let ticks = $derived([0, 0.5, 1].map((f) => f * maxY));
</script>

{#if pts.length < 2}
  <p class="empty">Not enough snapshots yet to draw a chart.</p>
{:else}
  <svg viewBox="0 0 {W} {H}" onmousemove={move} onmouseleave={() => (hover = -1)} role="img" aria-label="Traffic over time">
    <defs>
      <linearGradient id="gout" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity="0.45" /><stop offset="1" stop-color="var(--accent)" stop-opacity="0" /></linearGradient>
      <linearGradient id="gin" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent-2)" stop-opacity="0.4" /><stop offset="1" stop-color="var(--accent-2)" stop-opacity="0" /></linearGradient>
    </defs>
    {#each ticks as v}
      <line x1={PAD} x2={W - 10} y1={y(v)} y2={y(v)} class="grid" />
      <text x={PAD - 6} y={y(v) + 4} class="axis" text-anchor="end">{bytes(v)}/s</text>
    {/each}
    <text x={PAD} y={H - 6} class="axis">{clock(series[0].at)}</text>
    <text x={W - 10} y={H - 6} class="axis" text-anchor="end">{clock(series[series.length - 1].at)}</text>
    <path d={area('i')} fill="url(#gin)" />
    <path d={area('o')} fill="url(#gout)" />
    <path d={line('i')} class="ln in" />
    <path d={line('o')} class="ln out" />
    {#if hover >= 0}
      <line x1={x(pts[hover].t)} x2={x(pts[hover].t)} y1="10" y2={H - 24} class="cursor" />
      <g transform="translate({Math.min(x(pts[hover].t) + 8, W - 190)} 14)">
        <rect width="180" height="58" rx="8" class="tipbox" />
        <text x="10" y="18" class="tt">{clock(series[hover].at)}</text>
        <text x="10" y="35" class="tt out">↑ {bytes(pts[hover].o)}/s sent</text>
        <text x="10" y="51" class="tt in">↓ {bytes(pts[hover].i)}/s received</text>
      </g>
    {/if}
  </svg>
{/if}

<style>
  svg { width: 100%; height: 100%; display: block; }
  .grid { stroke: var(--border); stroke-dasharray: 3 5; }
  .axis { fill: var(--muted); font-size: 11px; }
  .ln { fill: none; stroke-width: 2; }
  .ln.out { stroke: var(--accent); }
  .ln.in { stroke: var(--accent-2); }
  .cursor { stroke: var(--muted); stroke-dasharray: 2 3; }
  .tipbox { fill: var(--panel-2); stroke: var(--border); }
  .tt { fill: var(--text); font-size: 12px; }
  .tt.out { fill: var(--accent); }
  .tt.in { fill: var(--accent-2); }
</style>
