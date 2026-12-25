<script>
  import Panel from '../components/Panel.svelte';
  import Stat from '../components/Stat.svelte';
  import Bars from '../components/Bars.svelte';
  import AlertList from '../components/AlertList.svelte';
  import { mapi } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { poll } from '../lib/poll.svelte.js';
  import { bytes, rate, ago, until } from '../lib/format.js';
  import { captureText } from '../lib/status.js';
  import { tip } from '../lib/tip.js';

  let data = $state(null);
  let err = $state('');
  poll(async () => {
    try { data = await mapi('GET', '/v1/overview'); err = ''; } catch (e) { err = e.message; }
  }, 5000, () => app.machineId);

  let st = $derived(data?.status);
  let cap = $derived(captureText(st));
  let liveTotal = $derived((data?.live || []).reduce((n, p) => n + p.bytes_out + p.bytes_in, 0));
  let hourTotal = $derived((data?.hour || []).reduce((n, p) => n + p.bytes_out + p.bytes_in, 0));
  async function scanNow() {
    try { await mapi('POST', '/v1/scan'); } catch (e) { err = e.message; }
  }
</script>

{#if err}<p class="error-line">{err}</p>{/if}
{#if data}
  <div class="page">
    <div class="stats">
      <Stat label="Devices online" value={data.devices_online} sub={`${data.devices_total} ever seen`} hint="Devices that answered a scan recently, out of every device ever seen on this network." />
      <Stat label="Unread alerts" value={data.unread_alerts} tone={data.unread_alerts ? 'warn' : ''} sub="last 7 days" hint="Alerts you haven't marked as seen. Open the Alerts tab to review them." />
      <Stat label="Traffic now" value={rate(liveTotal, st?.interval_seconds)} sub={`last ${st?.interval_seconds ?? '—'} s snapshot`} hint="Bytes per second this machine sent and received in the latest snapshot." />
      <Stat label="Last hour" value={bytes(hourTotal)} sub={`${(data.hour || []).length} programs`} hint="Everything this machine sent and received in the last hour." />
    </div>
    <div class="cols">
      <Panel id="ov-live" title="Programs using the network now" hint="Each program's share of the latest snapshot. Teal is sent, blue is received." fill>
        <Bars rows={data.live} limit={10} />
      </Panel>
      <Panel id="ov-alerts" title="Latest alerts" hint="The newest alerts from the last 7 days. The Alerts tab has all of them." fill>
        <AlertList alerts={data.alerts} />
      </Panel>
      <Panel id="ov-health" title="Machine and network" hint="What the daemon on the selected machine sees and how it is doing." fill>
        {#snippet actions()}
          <button onclick={scanNow} disabled={st?.scanning} {@attach tip('Scan the network for devices now instead of waiting for the next scheduled scan')}>{st?.scanning ? 'Scanning…' : 'Scan now'}</button>
        {/snippet}
        <dl>
          <dt>Traffic watching</dt><dd><span class="badge {cap.tone}" {@attach tip(cap.hint)}>{cap.text}</span></dd>
          <dt>Host</dt><dd class="mono">{st.host}</dd>
          <dt>Interface</dt><dd class="mono">{st.iface || '—'} · {st.self_ip || '—'}</dd>
          <dt>Subnet</dt><dd class="mono">{st.subnet || '—'}</dd>
          <dt>Router</dt><dd class="mono" {@attach tip('The default gateway and the hardware address learned for it. A change of that address raises an impersonation alert.')}>{st.gateway || '—'} · {st.gateway_mac || 'not learned yet'}</dd>
          <dt>Last scan</dt><dd>{ago(st.last_scan)}{st.scanning ? ' (scanning now)' : ''}</dd>
          <dt>Next scan</dt><dd>{until(st.next_scan)}</dd>
          <dt>Snapshot every</dt><dd>{st.interval_seconds} s</dd>
          <dt>Makers known</dt><dd {@attach tip('How many hardware makers the daemon can name. The full IEEE list has about 38,000; a short built-in list is used until it downloads.')}>{st.vendors.toLocaleString()}</dd>
          <dt>Programs</dt><dd {@attach tip('Without root or cap_sys_ptrace the daemon can name only your own programs; system services show as (unknown).')}>{st.can_see_all_programs ? 'all users' : 'yours only'}</dd>
          {#if st.logs_halted}<dt>Logs</dt><dd><span class="badge danger">Logs are full. Please troubleshoot.</span> <span class="mono small">{st.log_dir}</span></dd>{/if}
          <dt>Daemon</dt><dd>{st.version}, up {ago(st.started).replace(' ago', '')}</dd>
        </dl>
      </Panel>
    </div>
  </div>
{:else if !err}
  <p class="muted">Loading…</p>
{/if}

<style>
  .page { display: flex; flex-direction: column; gap: 1em; height: 100%; min-height: 0; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1em; }
  .cols { display: grid; grid-template-columns: 1.1fr 1.1fr 0.9fr; gap: 1em; flex: 1; min-height: 0; }
  .cols > :global(*) { min-height: 0; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 0.35em 1em; margin: 0; }
  dt { color: var(--muted); }
  dd { margin: 0; overflow-wrap: anywhere; }
</style>
