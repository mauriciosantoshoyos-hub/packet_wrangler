<script>
  import DeviceIcon from './DeviceIcon.svelte';
  import { tip } from '../lib/tip.js';
  import { ago } from '../lib/format.js';
  // The router in the middle, every other device on rings around it.
  let { devices = [], selected = '', onselect } = $props();

  const W = 1000, H = 620, CX = W / 2, CY = H / 2;

  function ipKey(ip) {
    return ip.split('.').map((n) => n.padStart(3, '0')).join('.');
  }

  /** Place devices on rings: 10 on the first, 16 on the second, 22 after. */
  function layout(list) {
    const gw = list.find((d) => d.is_gateway);
    const rest = list.filter((d) => d !== gw).sort((a, b) => ipKey(a.ip).localeCompare(ipKey(b.ip)));
    const placed = [];
    let i = 0, ring = 0;
    while (i < rest.length) {
      const cap = 10 + ring * 6;
      const n = Math.min(cap, rest.length - i);
      const rx = 200 + ring * 115, ry = 150 + ring * 80;
      for (let k = 0; k < n; k++) {
        const a = -Math.PI / 2 + (2 * Math.PI * k) / n + ring * 0.25;
        placed.push({ d: rest[i + k], x: CX + rx * Math.cos(a), y: CY + ry * Math.sin(a) });
      }
      i += n; ring++;
    }
    return { gw, placed };
  }

  let view = $derived(layout(devices));
  const offline = (d) => Date.now() - Date.parse(d.last_seen) > 24 * 3600 * 1000;
  const label = (d) => d.name || d.ip;
  const status = (d) => (offline(d) ? 'offline' : d.known ? 'known' : 'new');
  const hint = (d) =>
    `${label(d)} · ${d.ip} · ${d.vendor || 'unknown maker'} · ${d.known ? 'marked normal' : 'not reviewed yet'} · last seen ${ago(d.last_seen)}`;
</script>

<svg viewBox="0 0 {W} {H}" role="img" aria-label="Network map">
  <defs>
    <radialGradient id="halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.25" />
      <stop offset="100%" stop-color="var(--accent)" stop-opacity="0" />
    </radialGradient>
  </defs>
  <circle cx={CX} cy={CY} r="120" fill="url(#halo)" />
  {#each view.placed as p (p.d.mac)}
    <line x1={CX} y1={CY} x2={p.x} y2={p.y} class="link {status(p.d)}" />
  {/each}
  {#if view.gw}
    <g class={['node router', { sel: selected === view.gw.mac }]} transform="translate({CX} {CY})" role="button" tabindex="0"
       onclick={() => onselect(view.gw.mac)} onkeydown={(e) => e.key === 'Enter' && onselect(view.gw.mac)} {@attach tip(hint(view.gw))}>
      <circle r="38" />
      <g class="icon"><DeviceIcon kind="router" size={34} /></g>
      <text y="60">{label(view.gw)}</text>
      <text y="78" class="sub">router</text>
    </g>
  {:else}
    <g class="node router ghost" transform="translate({CX} {CY})" {@attach tip('The router has not answered a scan yet')}>
      <circle r="38" /><g class="icon"><DeviceIcon kind="router" size={34} /></g><text y="60">router</text>
    </g>
  {/if}
  {#each view.placed as { d, x, y } (d.mac)}
    <g class={[`node ${status(d)}`, { self: d.is_self, sel: selected === d.mac }]} transform="translate({x} {y})"
       role="button" tabindex="0" onclick={() => onselect(d.mac)} onkeydown={(e) => e.key === 'Enter' && onselect(d.mac)} {@attach tip(hint(d))}>
      {#if status(d) === 'new'}<circle r="30" class="pulse" />{/if}
      <circle r="24" />
      <g class="icon"><DeviceIcon kind={d.kind} size={24} /></g>
      <text y="42">{label(d).length > 18 ? label(d).slice(0, 17) + '…' : label(d)}</text>
      <text y="58" class="sub">{d.is_self ? 'this machine' : (d.vendor || 'unknown maker').slice(0, 22)}</text>
    </g>
  {/each}
</svg>

<style>
  svg { width: 100%; height: 100%; display: block; }
  .link { stroke: var(--border); stroke-width: 1.4; }
  .link.new { stroke: var(--warn); stroke-dasharray: 5 5; opacity: 0.8; }
  .link.offline { opacity: 0.35; stroke-dasharray: 2 6; }
  .node { cursor: pointer; color: var(--accent); }
  .node circle:not(.pulse) { fill: var(--panel-2); stroke: currentColor; stroke-width: 2; }
  .node.router { color: var(--accent-2); }
  .node.new { color: var(--warn); }
  .node.offline { opacity: 0.45; color: var(--muted); }
  .node.self circle:not(.pulse) { stroke-width: 3.5; }
  .node.sel circle:not(.pulse) { fill: var(--accent-soft); stroke-width: 3.5; }
  .node:focus { outline: none; }
  .node:focus-visible circle:not(.pulse) { stroke: var(--accent-2); }
  .node.ghost { opacity: 0.4; cursor: default; }
  .icon { color: var(--text); }
  text { fill: var(--text); font-size: 13px; text-anchor: middle; }
  text.sub { fill: var(--muted); font-size: 11px; }
  .pulse { fill: none; stroke: var(--warn); stroke-width: 2; animation: pulse 2.2s ease-out infinite; transform-origin: center; }
  @keyframes pulse { 0% { opacity: 0.8; transform: scale(0.8); } 100% { opacity: 0; transform: scale(1.5); } }
  @media (prefers-reduced-motion: reduce) { .pulse { animation: none; opacity: 0.5; } }
</style>
