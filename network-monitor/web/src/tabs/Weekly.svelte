<script>
  import Panel from '../components/Panel.svelte';
  import Stat from '../components/Stat.svelte';
  import Bars from '../components/Bars.svelte';
  import { mapi } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { poll } from '../lib/poll.svelte.js';
  import { bytes, alertNames } from '../lib/format.js';

  let s = $state(null);
  let err = $state('');
  poll(async () => {
    try { s = await mapi('GET', '/v1/summary'); err = ''; } catch (e) { err = e.message; }
  }, 60000, () => app.machineId);
  let flagged = $derived((s?.critical?.length || 0) + (s?.cleartext?.length || 0));
  const day = (iso) => new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
</script>

{#if err}<p class="error-line">{err}</p>{/if}
{#if s}
  <div class="page">
    <div class="stats">
      <Stat label="Period" value={`${day(s.from)} – ${day(s.to)}`} sub={s.host} hint="The last seven days. A copy is also saved every week as a timestamped Markdown file in the daemon's data folder." />
      <Stat label="New devices" value={(s.new_devices || []).length} tone={(s.new_devices || []).length ? 'warn' : ''} sub={`${s.device_count} seen this week`} hint="Devices that joined the network for the first time this week." />
      <Stat label="Traffic" value={bytes(s.total_out + s.total_in)} sub={`↑ ${bytes(s.total_out)} · ↓ ${bytes(s.total_in)}`} hint="Everything this machine sent and received this week." />
      <Stat label="Flagged" value={flagged} tone={flagged ? 'danger' : ''} sub="critical alerts and unencrypted logins" hint="Port scans, router impersonation, rogue DHCP servers and unencrypted logins this week." />
    </div>
    <div class="cols">
      <Panel id="wk-programs" title="Top programs" hint="The programs on this machine that used the network most this week." fill>
        <Bars rows={s.top_programs || []} limit={10} />
      </Panel>
      <Panel id="wk-devices" title="New devices" hint="Devices first seen this week." fill>
        {#if !(s.new_devices || []).length}<p class="empty">No new devices this week.</p>{/if}
        <ul>
          {#each s.new_devices || [] as d}
            <li><span class="mono">{d.name || d.ip}</span> <span class="muted small">{d.vendor || 'unknown maker'} · {day(d.first_seen)}</span>{#if !d.known}<span class="badge warn">review</span>{/if}</li>
          {/each}
        </ul>
      </Panel>
      <Panel id="wk-flags" title="Flagged and alert counts" hint="Everything serious that happened this week, plus how many alerts of each kind." fill>
        {#if flagged === 0}<p class="empty">Nothing flagged this week.</p>{/if}
        <ul>
          {#each s.critical || [] as a}<li><span class="badge danger">{alertNames[a.kind]}</span> {a.title}</li>{/each}
          {#each s.cleartext || [] as c}<li><span class="badge warn">{c.protocol}</span> {c.detail} <span class="muted small">by {c.program}</span></li>{/each}
        </ul>
        <h3 class="small muted counts">Alerts this week</h3>
        <ul class="small">
          {#each Object.entries(s.alert_counts || {}) as [k, n]}<li>{alertNames[k] || k}: {n}</li>{/each}
        </ul>
      </Panel>
      <Panel id="wk-domains" title="Most looked-up names" hint="The ten names this machine looked up most this week." fill>
        {#if !(s.top_domains || []).length}<p class="empty">No lookups recorded.</p>{/if}
        <ol class="small">
          {#each s.top_domains || [] as t}<li><span class="mono">{t.name}</span> <span class="muted">{t.count}</span></li>{/each}
        </ol>
      </Panel>
    </div>
  </div>
{:else if !err}
  <p class="muted">Loading…</p>
{/if}

<style>
  .page { display: flex; flex-direction: column; gap: 1em; height: 100%; min-height: 0; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1em; }
  .cols { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1em; flex: 1; min-height: 0; }
  ul, ol { margin: 0; padding-left: 1.1em; display: flex; flex-direction: column; gap: 0.4em; }
  ul { list-style: none; padding-left: 0; }
  .counts { margin: 1em 0 0.4em; }
</style>
