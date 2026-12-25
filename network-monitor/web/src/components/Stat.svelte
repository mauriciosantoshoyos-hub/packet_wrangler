<script>
  import { tip } from '../lib/tip.js';
  // One big number with a label, for the Overview's top row.
  let { label, value, sub = '', tone = '', hint = '' } = $props();
</script>

<div class="stat {tone}" {@attach tip(hint)}>
  <div class="label">{label}</div>
  <div class="value">{value}</div>
  {#if sub}<div class="sub">{sub}</div>{/if}
</div>

<style>
  .stat {
    background: var(--panel); border: 1px solid var(--border); border-radius: 14px; padding: 0.8em 1em;
    box-shadow: var(--shadow); position: relative; overflow: hidden;
  }
  .stat::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 3px; background: var(--accent); }
  .stat.warn::before { background: var(--warn); }
  .stat.danger::before { background: var(--danger); }
  .label { color: var(--muted); font-size: 0.82em; text-transform: uppercase; letter-spacing: 0.07em; }
  .value { font-size: 1.9em; font-weight: 650; line-height: 1.2; margin-top: 0.1em; }
  .warn .value { color: var(--warn); }
  .danger .value { color: var(--danger); }
  .sub { color: var(--muted); font-size: 0.85em; }
</style>
