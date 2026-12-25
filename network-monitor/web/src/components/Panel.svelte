<script>
  import { untrack } from 'svelte';
  import { tip } from '../lib/tip.js';
  // A titled panel. Its body can collapse (the only hiding the UI allows);
  // the collapsed state is remembered per panel id.
  let { id, title, hint = '', actions, children, fill = false } = $props();
  // The id never changes for a panel, so reading it once is right.
  let open = $state(localStorage.getItem('nm-panel-' + untrack(() => id)) !== 'closed');
  function toggle() {
    open = !open;
    localStorage.setItem('nm-panel-' + id, open ? 'open' : 'closed');
  }
</script>

<section class={['panel', { fill: fill && open }]}>
  <header>
    <button class="fold" onclick={toggle} aria-expanded={open} {@attach tip(open ? 'Collapse this section' : 'Expand this section')}>
      <span class={['chev', { shut: !open }]}>▾</span>
      <h2>{title}</h2>
    </button>
    {#if hint}<button type="button" class="hint" {@attach tip(hint)} aria-label={hint}>?</button>{/if}
    <div class="grow"></div>
    {#if actions && open}<div class="actions">{@render actions()}</div>{/if}
  </header>
  {#if open}
    <div class="body">{@render children()}</div>
  {/if}
</section>

<style>
  .panel {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 14px;
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    min-height: 0;
    backdrop-filter: blur(6px);
  }
  .panel.fill { flex: 1; }
  header { display: flex; align-items: center; gap: 0.5em; padding: 0.65em 0.9em 0.4em; }
  .fold { display: flex; align-items: center; gap: 0.45em; background: none; border: none; padding: 0; }
  h2 { font-size: 0.95em; letter-spacing: 0.02em; }
  .chev { color: var(--accent); transition: transform 0.15s; display: inline-block; }
  .chev.shut { transform: rotate(-90deg); }
  .hint {
    width: 1.3em; height: 1.3em; border-radius: 50%; border: 1px solid var(--border); color: var(--muted);
    display: inline-flex; align-items: center; justify-content: center; font-size: 0.75em; cursor: help;
    padding: 0; background: none;
  }
  .actions { display: flex; gap: 0.4em; align-items: center; }
  .body { padding: 0.2em 0.9em 0.8em; overflow: auto; min-height: 0; flex: 1; }
</style>
