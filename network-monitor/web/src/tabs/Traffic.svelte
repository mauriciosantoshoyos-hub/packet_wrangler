<script>
  import Panel from '../components/Panel.svelte';
  import AreaChart from '../components/AreaChart.svelte';
  import Bars from '../components/Bars.svelte';
  import { mapi } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { poll } from '../lib/poll.svelte.js';
  import { bytes, ago } from '../lib/format.js';
  import { tip } from '../lib/tip.js';

  const ranges = [{ m: 15, l: '15 min' }, { m: 60, l: '1 hour' }, { m: 360, l: '6 hours' }, { m: 1440, l: '24 hours' }, { m: 2880, l: '48 hours' }];
  let minutes = $state(Number(localStorage.getItem('nm-range')) || 60);
  let data = $state(null);
  let clear = $state([]);
  let err = $state('');
  $effect(() => localStorage.setItem('nm-range', String(minutes)));
  poll(async () => {
    try {
      [data, clear] = await Promise.all([mapi('GET', `/v1/traffic?minutes=${minutes}`), mapi('GET', '/v1/cleartext')]);
      err = '';
    } catch (e) { err = e.message; }
  }, 5000, () => [app.machineId, minutes]);
  let totOut = $derived((data?.programs || []).reduce((n, p) => n + p.bytes_out, 0));
  let totIn = $derived((data?.programs || []).reduce((n, p) => n + p.bytes_in, 0));
</script>

{#if err}<p class="error-line">{err}</p>{/if}
<div class="page">
  <Panel id="tr-chart" title="Traffic over time" hint="Bytes per second this machine sent (teal) and received (blue). Hover for exact values.">
    {#snippet actions()}
      <span class="muted small" {@attach tip('Totals for the chosen range')}>↑ {bytes(totOut)} · ↓ {bytes(totIn)}</span>
      <select bind:value={minutes} {@attach tip('How far back to show. Detailed snapshots are kept for 48 hours.')} aria-label="Time range">
        {#each ranges as r}<option value={r.m}>{r.l}</option>{/each}
      </select>
    {/snippet}
    <div class="chart"><AreaChart series={data?.series || []} bucket={data?.bucket_seconds || 60} /></div>
  </Panel>
  <div class="cols">
    <Panel id="tr-programs" title="By program" hint="Which programs on this machine used the network in the chosen range. (unknown) is traffic whose owner the daemon may not see, such as other users' services." fill>
      <Bars rows={data?.programs || []} limit={14} />
    </Panel>
    <Panel id="tr-clear" title="Unencrypted logins" hint="Logins this machine sent where anyone on the path could read them: plain HTTP passwords, telnet, FTP, POP3, IMAP or SMTP without TLS. The secret itself is never stored." fill>
      {#if clear.length === 0}
        <p class="empty">None in the last 30 days. Good.</p>
      {:else}
        <table>
          <thead><tr><th>When</th><th>What</th><th>Program</th><th>To</th></tr></thead>
          <tbody>
            {#each clear as c}
              <tr><td class="small">{ago(c.at)}</td><td><span class="badge warn">{c.protocol}</span> {c.detail}</td><td class="mono small">{c.program}</td><td class="mono small">{c.remote}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </Panel>
  </div>
</div>

<style>
  .page { display: grid; grid-template-rows: minmax(14em, 42%) 1fr; gap: 1em; height: 100%; min-height: 0; }
  .chart { height: 100%; min-height: 10em; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1em; min-height: 0; }
</style>
