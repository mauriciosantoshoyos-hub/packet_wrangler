<script>
  import Panel from '../components/Panel.svelte';
  import { mapi } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { poll } from '../lib/poll.svelte.js';
  import { clock } from '../lib/format.js';
  import { tip } from '../lib/tip.js';

  let q = $state('');
  let data = $state({ queries: [], top: [] });
  let err = $state('');
  poll(async () => {
    try { data = await mapi('GET', `/v1/dns?limit=400&q=${encodeURIComponent(q)}`); err = ''; } catch (e) { err = e.message; }
  }, 5000, () => [app.machineId, q]);
  let maxTop = $derived(Math.max(1, ...data.top.map((t) => t.count)));
</script>

{#if err}<p class="error-line">{err}</p>{/if}
<div class="page">
  <Panel id="dns-log" title="Lookups" hint="Names this machine looked up over plain DNS, newest first. A program repeating the same lookup is logged once a minute. Lookups over DNS-over-HTTPS can't be seen." fill>
    {#snippet actions()}
      <input bind:value={q} placeholder="Filter, e.g. google" aria-label="Filter lookups" {@attach tip('Show only names containing this text')} />
    {/snippet}
    {#if data.queries.length === 0}
      <p class="empty">{q ? 'No lookups match.' : 'No lookups recorded yet. This needs traffic watching on (see Overview).'}</p>
    {:else}
      <table>
        <thead><tr><th>Time</th><th>Name</th><th>Type</th><th>Program</th><th>Server</th></tr></thead>
        <tbody>
          {#each data.queries as d, i (i)}
            <tr><td class="small muted">{clock(d.at)}</td><td class="mono">{d.name}</td><td class="small">{d.type}</td><td class="mono small">{d.program}</td><td class="mono small muted">{d.server}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </Panel>
  <Panel id="dns-top" title="Most looked up today" hint="The names looked up most often in the last 24 hours." fill>
    {#if data.top.length === 0}
      <p class="empty">Nothing yet.</p>
    {:else}
      <ul>
        {#each data.top as t}
          <li><button class="link mono" onclick={() => (q = t.name)} {@attach tip('Filter the lookups to this name')}>{t.name}</button><span class="muted small">{t.count}</span><span class="bar" style="width:{(t.count / maxTop) * 100}%"></span></li>
        {/each}
      </ul>
    {/if}
  </Panel>
</div>

<style>
  .page { display: grid; grid-template-columns: 1fr 22em; gap: 1em; height: 100%; min-height: 0; }
  ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.5em; }
  li { display: grid; grid-template-columns: 1fr auto; gap: 0.15em 0.6em; align-items: center; }
  li .bar { grid-column: 1 / -1; grid-row: 2; height: 0.35em; background: var(--accent-2); border-radius: 999px; opacity: 0.8; }
  .link { background: none; border: none; padding: 0; text-align: left; color: var(--text); overflow-wrap: anywhere; }
  .link:hover { color: var(--accent); }
</style>
