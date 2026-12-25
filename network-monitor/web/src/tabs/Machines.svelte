<script>
  import Panel from '../components/Panel.svelte';
  import { api } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { ago } from '../lib/format.js';
  import { tip } from '../lib/tip.js';

  let { reloadMachines } = $props();
  const blank = () => ({ id: '', name: '', user: '', host: '', port: 22, daemon_port: 47820, allowed_from: [] });
  let form = $state(blank());
  let allowed = $state('');
  let msg = $state('');
  let err = $state('');
  let busy = $state('');

  async function prefillAllowed() {
    try { const a = await api('GET', '/api/self-addresses'); if (!allowed) allowed = a.filter((x) => !x.includes(':')).join(', '); } catch {}
  }
  prefillAllowed();
  $effect(() => {
    const t = setInterval(reloadMachines, 5000);
    return () => clearInterval(t);
  });

  function edit(m) {
    form = { id: m.id, name: m.name, user: m.user, host: m.host, port: m.port, daemon_port: m.daemon_port, allowed_from: m.allowed_from || [] };
    allowed = (m.allowed_from || []).join(', ');
  }
  async function save() {
    err = msg = '';
    const body = { ...form, allowed_from: allowed.split(/[\s,]+/).filter(Boolean) };
    const id = body.id;
    delete body.id;
    busy = 'save';
    try {
      await api(id ? 'PUT' : 'POST', id ? `/api/machines/${id}` : '/api/machines', body);
      msg = id ? 'Saved.' : 'Added. Now press Set up on its card.';
      form = blank();
      await reloadMachines();
    } catch (e) { err = e.message; }
    busy = '';
  }
  async function setup(m) {
    err = msg = '';
    busy = m.id;
    try { await api('POST', `/api/machines/${m.id}/setup`); msg = `${m.name} is set up. Pick it in "Watching" at the top.`; await reloadMachines(); } catch (e) { err = e.message; }
    busy = '';
  }
  async function remove(m) {
    if (!confirm(`Remove ${m.name} from this dashboard? Its daemon and keys stay as they are.`)) return;
    try { await api('DELETE', `/api/machines/${m.id}`); if (app.machineId === m.id) app.machineId = 'local'; await reloadMachines(); } catch (e) { err = e.message; }
  }
</script>

<div class="page">
  <Panel id="mc-list" title="Machines" hint="Every machine this dashboard can show. This machine is always first. Remote machines are reached over an SSH tunnel with the app's own restricted key." fill>
    {#if err}<p class="error-line">{err}</p>{/if}
    {#if msg}<p class="ok-line">{msg}</p>{/if}
    <div class="cards">
      {#each app.machines as m (m.id)}
        <article class={['card', { current: app.machineId === m.id }]}>
          <div class="row">
            <h3 class="grow">{m.name}</h3>
            {#if m.local}
              <span class="badge ok" {@attach tip('The dashboard talks to the daemon on this machine directly on 127.0.0.1')}>local</span>
            {:else if !m.ready}
              <span class="badge warn" {@attach tip('The tunnel key is not installed yet. Press Set up.')}>not set up</span>
            {:else if m.tunnel.up}
              <span class="badge ok" {@attach tip(`SSH tunnel up since ${new Date(m.tunnel.since).toLocaleString()}`)}>tunnel up</span>
            {:else if m.tunnel.last_error}
              <span class="badge danger" {@attach tip(m.tunnel.last_error)}>tunnel down</span>
            {:else}
              <span class="badge info" {@attach tip('The tunnel opens the first time you look at this machine')}>idle</span>
            {/if}
          </div>
          <div class="mono small muted">{m.local ? '127.0.0.1' : `${m.user}@${m.host}:${m.port}`} → daemon port {m.daemon_port}</div>
          {#if !m.local}
            <div class="small muted">Allowed from: <span class="mono">{(m.allowed_from || []).join(', ') || 'none yet'}</span></div>
            {#if m.tunnel.last_error && !m.tunnel.up}<div class="small error-line">{m.tunnel.last_error.split('\n')[0]} ({ago(m.tunnel.since)})</div>{/if}
          {/if}
          <div class="row actions">
            <button onclick={() => (app.machineId = m.id)} disabled={!m.ready} {@attach tip('Show this machine on the Overview, Devices, Traffic, DNS, Alerts and Weekly tabs')}>Watch</button>
            {#if !m.local}
              <button class="primary" onclick={() => setup(m)} disabled={busy === m.id} {@attach tip('Install the restricted tunnel key on this machine with your own SSH access, then fetch its daemon key. Run again after changing the allowed addresses.')}>{busy === m.id ? 'Setting up…' : m.ready ? 'Set up again' : 'Set up'}</button>
              <button onclick={() => edit(m)} {@attach tip('Change this machine\'s details in the form')}>Edit</button>
              <button class="danger" onclick={() => remove(m)} {@attach tip('Remove from this list only; nothing on the machine changes')}>Remove</button>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  </Panel>
  <div class="side">
    <Panel id="mc-form" title={form.id ? `Edit ${form.name}` : 'Add a machine'} hint="A machine that runs nmd. You need SSH access to it with one of your own keys for the one-time setup.">
      <form class="stack" onsubmit={(e) => { e.preventDefault(); save(); }}>
        <label>Name<input bind:value={form.name} required maxlength="64" placeholder="ThinkPad" {@attach tip('What to call this machine in the dashboard')} /></label>
        <div class="row">
          <label class="grow">User<input bind:value={form.user} required placeholder="m" {@attach tip('Your user name on that machine')} /></label>
          <label class="grow">Host<input bind:value={form.host} required placeholder="192.168.1.20" {@attach tip('Its address or host name on your network')} /></label>
        </div>
        <div class="row">
          <label class="grow">SSH port<input type="number" bind:value={form.port} min="1" max="65535" {@attach tip('Usually 22')} /></label>
          <label class="grow">Daemon port<input type="number" bind:value={form.daemon_port} min="1024" max="65535" {@attach tip('The port nmd listens on, on that machine\'s 127.0.0.1. Usually 47820.')} /></label>
        </div>
        <label>Allowed from<input bind:value={allowed} placeholder="192.168.1.10" {@attach tip('Addresses (or ranges like 192.168.1.0/24) this dashboard connects from. The tunnel key works only from these. This limit applies to the app\'s key only, not to the rest of SSH.')} /></label>
        <div class="row">
          <button class="primary" type="submit" disabled={busy === 'save'}>{form.id ? 'Save' : 'Add machine'}</button>
          {#if form.id}<button type="button" onclick={() => (form = blank())}>Cancel</button>{/if}
        </div>
      </form>
    </Panel>
    <Panel id="mc-help" title="How remote machines work" hint="What Set up does, step by step." fill>
      <ol class="small">
        <li>Install and start nmd on the other machine (<span class="mono">./start.scm --daemon-only</span>). It listens on its own 127.0.0.1 only.</li>
        <li>Make sure you can <span class="mono">ssh user@host</span> to it with one of your keys.</li>
        <li>Add it here, then press <b>Set up</b>. The dashboard makes its own tunnel key, adds it to the machine's <span class="mono">authorized_keys</span> limited to the allowed addresses, with no shell and only a forward to the daemon's port, and reads the daemon's access key.</li>
        <li>From then on the dashboard opens the tunnel by itself and reconnects if it drops.</li>
      </ol>
    </Panel>
  </div>
</div>

<style>
  .page { display: grid; grid-template-columns: 1fr 26em; gap: 1em; height: 100%; min-height: 0; }
  .side { display: flex; flex-direction: column; gap: 1em; min-height: 0; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(20em, 1fr)); gap: 0.9em; }
  .card { background: var(--panel-2); border: 1px solid var(--border); border-radius: 12px; padding: 0.8em 0.9em; display: flex; flex-direction: column; gap: 0.35em; }
  .card.current { border-color: var(--accent); }
  .card h3 { font-size: 1em; }
  .actions { margin-top: 0.4em; }
  label { display: flex; flex-direction: column; gap: 0.2em; font-size: 0.9em; color: var(--muted); }
  label input { color: var(--text); }
  ol { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 0.5em; }
  .ok-line { color: var(--ok); }
</style>
