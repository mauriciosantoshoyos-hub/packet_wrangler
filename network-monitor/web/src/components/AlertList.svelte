<script>
  import { ago, alertNames } from '../lib/format.js';
  import { tip } from '../lib/tip.js';
  // A list of alerts, newest first; onread marks one read when given.
  let { alerts = [], onread = null } = $props();
  const tone = (s) => (s === 'critical' ? 'danger' : s === 'warning' ? 'warn' : 'info');
</script>

{#if alerts.length === 0}
  <p class="empty">No alerts. All quiet.</p>
{:else}
  <ul>
    {#each alerts as a (a.id)}
      <li class={{ read: a.read }}>
        <span class="badge {tone(a.severity)}" {@attach tip(`Severity: ${a.severity}`)}>{alertNames[a.kind] || a.kind}</span>
        <div class="text">
          <div class="title">{a.title}</div>
          <div class="detail muted small">{a.detail}</div>
        </div>
        <span class="when muted small" {@attach tip(new Date(a.at).toLocaleString())}>{ago(a.at)}</span>
        {#if onread && !a.read}
          <button class="small" onclick={() => onread(a.id)} {@attach tip('Mark this alert as seen')}>Seen</button>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.55em; }
  li { display: grid; grid-template-columns: auto 1fr auto auto; gap: 0.7em; align-items: start; padding: 0.45em 0.2em; border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); }
  li:last-child { border-bottom: none; }
  li.read { opacity: 0.6; }
  .title { font-weight: 550; }
  .badge { margin-top: 0.15em; white-space: nowrap; }
  .when { white-space: nowrap; margin-top: 0.15em; }
</style>
