<script>
  import Panel from '../components/Panel.svelte';
  import NetworkMap from '../components/NetworkMap.svelte';
  import { mapi } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { poll } from '../lib/poll.svelte.js';
  import { ago, portNames } from '../lib/format.js';
  import { tip } from '../lib/tip.js';

  let devices = $state([]);
  let status = $state(null);
  let err = $state('');
  let selected = $state('');
  let name = $state('');
  let busy = $state(false);

  async function load() {
    try {
      [devices, status] = await Promise.all([mapi('GET', '/v1/devices'), mapi('GET', '/v1/status')]);
      err = '';
    } catch (e) { err = e.message; }
  }
  poll(load, 10000, () => app.machineId);

  let dev = $derived(devices.find((d) => d.mac === selected));
  let unreviewed = $derived(devices.filter((d) => !d.known && !d.is_self).length);
  function pick(mac) {
    selected = mac;
    name = devices.find((d) => d.mac === mac)?.name || '';
  }
  async function patch(body) {
    busy = true;
    try { await mapi('PATCH', `/v1/devices/${dev.mac}`, body); await load(); } catch (e) { err = e.message; }
    busy = false;
  }
  async function portScan() {
    try { await mapi('POST', `/v1/devices/${dev.mac}/portscan`); } catch (e) { err = e.message; }
  }
  async function scanNow() {
    try { await mapi('POST', '/v1/scan'); await load(); } catch (e) { err = e.message; }
  }
  const sorted = $derived([...devices].sort((a, b) => Number(a.known) - Number(b.known) || a.ip.localeCompare(b.ip, undefined, { numeric: true })));
</script>

{#if err}<p class="error-line">{err}</p>{/if}
<div class="page">
  <Panel id="dev-map" title="Network map" hint="Every device found by ARP scans. Amber pulsing devices are new and not yet marked as normal. Faded devices haven't answered for a day. Click one for details." fill>
    {#snippet actions()}
      <span class="legend small">
        <span class="dot known"></span>normal <span class="dot new"></span>new <span class="dot off"></span>offline
      </span>
      <button onclick={scanNow} disabled={status?.scanning} {@attach tip('Scan the network for devices now (scans also run every few hours on their own)')}>{status?.scanning ? 'Scanning…' : 'Scan now'}</button>
    {/snippet}
    {#if devices.length === 0}
      <p class="empty">No devices yet. The first scan runs right after the daemon starts and takes about a minute.</p>
    {:else}
      <NetworkMap {devices} {selected} onselect={pick} />
    {/if}
  </Panel>
  <div class="side">
    <Panel id="dev-detail" title={dev ? (dev.name || dev.ip) : 'Device details'} hint="Name a device, mark it as normal, or check which ports it has open.">
      {#if !dev}
        <p class="empty">Click a device on the map or in the list.</p>
      {:else}
        <dl>
          <dt>Address</dt><dd class="mono">{dev.ip}</dd>
          <dt>Hardware</dt><dd class="mono" {@attach tip(dev.vendor ? 'The maker comes from the first half of the hardware address' : 'Randomized addresses (common on phones) have no maker')}>{dev.mac}</dd>
          <dt>Maker</dt><dd>{dev.vendor || 'unknown'}</dd>
          <dt>Looks like</dt><dd {@attach tip('A guess from the maker and open ports; it only picks the map icon')}>{dev.kind}</dd>
          <dt>First seen</dt><dd>{new Date(dev.first_seen).toLocaleString()}</dd>
          <dt>Last seen</dt><dd>{ago(dev.last_seen)}</dd>
          <dt>Open ports</dt>
          <dd>
            {#if dev.open_ports.length === 0}<span class="muted">none found (or not scanned yet)</span>{/if}
            {#each dev.open_ports as p}<span class="port" {@attach tip(portNames[p] || 'Unlisted service')}>{p}</span>{/each}
          </dd>
        </dl>
        <div class="stack actions">
          <div class="row">
            <input class="grow" bind:value={name} placeholder="Name, e.g. Kitchen speaker" maxlength="64" aria-label="Device name" />
            <button onclick={() => patch({ name })} disabled={busy || name === dev.name} {@attach tip('Save this name; it shows on the map instead of the address')}>Save name</button>
          </div>
          <div class="row">
            {#if dev.known}
              <button onclick={() => patch({ known: false })} disabled={busy} {@attach tip('Treat this device as unreviewed again')}>Unmark normal</button>
            {:else}
              <button class="primary" onclick={() => patch({ known: true })} disabled={busy} {@attach tip('Mark this device as one you recognise')}>Mark as normal</button>
            {/if}
            <button onclick={portScan} {@attach tip('Check the common ports again; results appear within a minute')}>Rescan ports</button>
          </div>
        </div>
      {/if}
    </Panel>
    <Panel id="dev-list" title={`All devices (${devices.length}, ${unreviewed} to review)`} hint="Every device ever seen. Unreviewed ones come first." fill>
      <table>
        <thead><tr><th>Device</th><th>Maker</th><th>Seen</th></tr></thead>
        <tbody>
          {#each sorted as d (d.mac)}
            <tr class={{ sel: d.mac === selected }} onclick={() => pick(d.mac)}>
              <td><span class="mono">{d.name || d.ip}</span> {#if !d.known && !d.is_self}<span class="badge warn">new</span>{/if}</td>
              <td class="muted small">{d.vendor || '—'}</td>
              <td class="muted small">{ago(d.last_seen)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </Panel>
  </div>
</div>

<style>
  .page { display: grid; grid-template-columns: 1fr 24em; gap: 1em; height: 100%; min-height: 0; }
  .side { display: flex; flex-direction: column; gap: 1em; min-height: 0; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 0.3em 0.9em; margin: 0 0 0.8em; }
  dt { color: var(--muted); }
  dd { margin: 0; overflow-wrap: anywhere; }
  .port { display: inline-block; margin: 0 0.3em 0.3em 0; padding: 0 0.45em; border-radius: 6px; background: var(--panel-2); border: 1px solid var(--border); }
  tr { cursor: pointer; }
  tr:hover td, tr.sel td { background: var(--accent-soft); }
  .legend { display: flex; align-items: center; gap: 0.35em; color: var(--muted); margin-right: 0.6em; }
  .dot { width: 0.7em; height: 0.7em; border-radius: 50%; display: inline-block; margin-left: 0.5em; }
  .dot.known { background: var(--accent); }
  .dot.new { background: var(--warn); }
  .dot.off { background: var(--muted); opacity: 0.5; }
</style>
