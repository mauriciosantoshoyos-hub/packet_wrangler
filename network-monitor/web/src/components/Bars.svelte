<script>
  import { bytes } from '../lib/format.js';
  import { tip } from '../lib/tip.js';
  // Horizontal bars of sent (teal) and received (sky) bytes per program.
  let { rows = [], limit = 12 } = $props();
  let shown = $derived(rows.slice(0, limit));
  let maxTotal = $derived(Math.max(1, ...shown.map((r) => r.bytes_out + r.bytes_in)));
</script>

{#if shown.length === 0}
  <p class="empty">No traffic recorded yet.</p>
{:else}
  <ul>
    {#each shown as r (r.program)}
      <li {@attach tip(`${r.program}: ${bytes(r.bytes_out)} sent, ${bytes(r.bytes_in)} received, ${r.flows} connection${r.flows === 1 ? '' : 's'}`)}>
        <span class="name mono">{r.program}</span>
        <span class="track">
          <span class="out" style="width:{(r.bytes_out / maxTotal) * 100}%"></span>
          <span class="in" style="width:{(r.bytes_in / maxTotal) * 100}%"></span>
        </span>
        <span class="num">{bytes(r.bytes_out + r.bytes_in)}</span>
      </li>
    {/each}
  </ul>
  {#if rows.length > limit}<p class="muted small">{rows.length - limit} smaller programs not drawn.</p>{/if}
{/if}

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.45em; }
  li { display: grid; grid-template-columns: minmax(6em, 11em) 1fr 5.5em; gap: 0.7em; align-items: center; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .track { display: flex; height: 0.7em; background: var(--panel-2); border-radius: 999px; overflow: hidden; }
  .out { background: var(--accent); }
  .in { background: var(--accent-2); opacity: 0.85; }
  .num { text-align: right; color: var(--muted); font-variant-numeric: tabular-nums; }
</style>
