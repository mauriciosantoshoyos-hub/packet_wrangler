<script>
  import Panel from '../components/Panel.svelte';
  import AlertList from '../components/AlertList.svelte';
  import { mapi } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { poll } from '../lib/poll.svelte.js';
  import { alertNames } from '../lib/format.js';
  import { tip } from '../lib/tip.js';

  let alerts = $state([]);
  let err = $state('');
  let unreadOnly = $state(false);
  let kind = $state('');
  async function load() {
    try { alerts = await mapi('GET', `/v1/alerts?days=90${unreadOnly ? '&unread=1' : ''}`); err = ''; } catch (e) { err = e.message; }
  }
  poll(load, 8000, () => [app.machineId, unreadOnly]);
  async function read(ids) {
    try { await mapi('POST', '/v1/alerts/read', ids ? { ids } : { all: true }); await load(); } catch (e) { err = e.message; }
  }
  let shown = $derived(kind ? alerts.filter((a) => a.kind === kind) : alerts);
  let counts = $derived(alerts.reduce((m, a) => ({ ...m, [a.kind]: (m[a.kind] || 0) + 1 }), {}));
  const meaning = [
    ['new_device', 'A device the network has never had before answered a scan. It gets a quick port scan. If you know it, mark it as normal on the Devices tab.'],
    ['port_scan', 'One address tried many ports on this machine within a minute. That is what attackers and some security tools do first.'],
    ['arp_spoof', "Another device claimed the router's address. That is how someone on the network intercepts traffic. Check the device with that hardware address."],
    ['rogue_dhcp', 'A second machine is handing out network settings. It can point devices at a fake router or DNS server.'],
    ['cleartext_login', 'This machine sent a login without encryption (plain HTTP, telnet, FTP and similar). Change that password and use the encrypted version of the service.'],
    ['capture_unavailable', 'The daemon has no permission to watch traffic, so only device scans are running.']
  ];
</script>

{#if err}<p class="error-line">{err}</p>{/if}
<div class="page">
  <Panel id="al-list" title={`Alerts (${shown.length})`} hint="Every alert from the last 90 days, newest first. The same alert about the same thing is raised at most once an hour." fill>
    {#snippet actions()}
      <label class="row small" {@attach tip('Hide alerts you have marked as seen')}><input type="checkbox" bind:checked={unreadOnly} /> Unread only</label>
      <button onclick={() => read(null)} {@attach tip('Mark every alert as seen')}>Mark all seen</button>
    {/snippet}
    <div class="chips">
      <button class={['chip', { on: kind === '' }]} onclick={() => (kind = '')} {@attach tip('Show every kind')}>All {alerts.length}</button>
      {#each Object.entries(counts) as [k, n]}
        <button class={['chip', { on: kind === k }]} onclick={() => (kind = k)} {@attach tip(`Show only ${alertNames[k] || k} alerts`)}>{alertNames[k] || k} {n}</button>
      {/each}
    </div>
    <AlertList alerts={shown} onread={(id) => read([id])} />
  </Panel>
  <Panel id="al-help" title="What the alerts mean" hint="A short guide to each kind of alert and what to do about it." fill>
    <dl>
      {#each meaning as [k, text]}
        <dt>{alertNames[k]}</dt><dd class="small">{text}</dd>
      {/each}
    </dl>
  </Panel>
</div>

<style>
  .page { display: grid; grid-template-columns: 1fr 22em; gap: 1em; height: 100%; min-height: 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4em; margin-bottom: 0.7em; }
  .chip { border-radius: 999px; padding: 0.15em 0.8em; font-size: 0.88em; }
  .chip.on { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
  dl { margin: 0; }
  dt { font-weight: 600; margin-top: 0.7em; color: var(--accent); }
  dt:first-child { margin-top: 0; }
  dd { margin: 0.2em 0 0; color: var(--muted); }
</style>
