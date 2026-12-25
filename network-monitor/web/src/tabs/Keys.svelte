<script>
  import Panel from '../components/Panel.svelte';
  import { api } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { tip } from '../lib/tip.js';

  let keys = $state([]);
  let err = $state('');
  let msg = $state('');
  let gen = $state({ name: 'id_ed25519_new', type: 'ed25519', comment: '' });
  let target = $state('');
  let remote = $state(null);
  let busy = $state(false);
  let addName = $state('');

  let remotes = $derived(app.machines.filter((m) => !m.local));
  async function loadKeys() {
    try { keys = await api('GET', '/api/keys'); } catch (e) { err = e.message; }
  }
  loadKeys();
  async function loadRemote() {
    if (!target) return;
    remote = null; err = '';
    try { remote = await api('GET', `/api/machines/${target}/keys`); } catch (e) { err = e.message; }
  }
  $effect(() => { if (target) loadRemote(); });

  async function generate() {
    err = msg = '';
    busy = true;
    try { const k = await api('POST', '/api/keys', gen); msg = `Made ${k.name}.`; await loadKeys(); } catch (e) { err = e.message; }
    busy = false;
  }
  async function retire(k) {
    if (!confirm(`Move ${k.name} out of ~/.ssh? It goes to ~/.ssh/.network-monitor-removed/ with a timestamp, so it can be put back by hand. Machines that only accept this key will stop letting you in.`)) return;
    try { const r = await api('DELETE', `/api/keys/${encodeURIComponent(k.name)}`); msg = `Moved to ${r.moved_to}.`; await loadKeys(); } catch (e) { err = e.message; }
  }
  async function install() {
    err = msg = '';
    busy = true;
    try { await api('POST', `/api/machines/${target}/keys`, { name: addName }); msg = `Added ${addName}.`; await loadRemote(); } catch (e) { err = e.message; }
    busy = false;
  }
  async function removeRemote(k) {
    const label = localName(k) || k.comment || k.fingerprint;
    if (!confirm(`Remove ${label} from this machine's authorized_keys? If it is the key you log in with, you will lose SSH access with it.`)) return;
    busy = true;
    try { await api('POST', `/api/machines/${target}/keys/remove`, { body: k.body }); msg = 'Removed.'; await loadRemote(); } catch (e) { err = e.message; }
    busy = false;
  }
  const localName = (rk) => keys.find((k) => k.body === rk.body)?.name || '';
  const copy = (k) => navigator.clipboard?.writeText(`${k.type} ${k.body} ${k.comment}`.trim()).then(() => (msg = `Copied ${k.name}'s public key.`));
</script>

<div class="page">
  <Panel id="ky-local" title="Your keys (this machine)" hint="Public keys in ~/.ssh, plus the app's own tunnel key, which only Set up on the Machines tab installs, with its limits." fill>
    {#if err}<p class="error-line">{err}</p>{/if}
    {#if msg}<p class="ok-line">{msg}</p>{/if}
    {#if keys.length === 0}<p class="empty">No public keys in ~/.ssh yet. Make one below.</p>{/if}
    <ul class="keys">
      {#each keys as k (k.name + k.body)}
        <li>
          <div class="row">
            <span class="mono name">{k.name}</span>
            {#if k.is_app}<span class="badge info" {@attach tip('The dashboard\'s own key: tunnel only, from allowed addresses only, no shell')}>tunnel key</span>{/if}
            <span class="muted small">{k.type.replace('ssh-', '')}</span>
            <div class="grow"></div>
            <button class="small" onclick={() => copy(k)} {@attach tip('Copy the public key to the clipboard')}>Copy</button>
            {#if !k.is_app}<button class="small danger" onclick={() => retire(k)} {@attach tip('Move this key pair out of ~/.ssh (kept in a removed folder, not deleted)')}>Remove</button>{/if}
          </div>
          <div class="mono small muted" {@attach tip('The key\'s fingerprint, as ssh prints it')}>{k.fingerprint}{k.comment ? ' · ' + k.comment : ''}</div>
        </li>
      {/each}
    </ul>
    <form class="gen" onsubmit={(e) => { e.preventDefault(); generate(); }}>
      <h3 class="small">Make a new key</h3>
      <div class="row">
        <input bind:value={gen.name} required pattern="[A-Za-z0-9_][A-Za-z0-9_.\-]*" aria-label="Key file name" {@attach tip('File name in ~/.ssh')} />
        <select bind:value={gen.type} aria-label="Key type" {@attach tip('ed25519 is short and modern; RSA 4096 is for old servers')}><option value="ed25519">ed25519</option><option value="rsa">RSA 4096</option></select>
        <input class="grow" bind:value={gen.comment} placeholder="comment, e.g. m@desktop" maxlength="100" aria-label="Comment" {@attach tip('A label stored with the key so you can recognise it on machines')} />
        <button class="primary" type="submit" disabled={busy} {@attach tip('Run ssh-keygen. The key has no passphrase; make passphrase keys with ssh-keygen in a terminal.')}>Make key</button>
      </div>
    </form>
  </Panel>
  <Panel id="ky-remote" title="Keys on a machine" hint="The keys a remote machine accepts (its ~/.ssh/authorized_keys), read with your own SSH access." fill>
    {#snippet actions()}
      <select bind:value={target} aria-label="Machine" {@attach tip('Which machine\'s authorized_keys to show')}>
        <option value="">Pick a machine…</option>
        {#each remotes as m}<option value={m.id}>{m.name}</option>{/each}
      </select>
      <button onclick={loadRemote} disabled={!target} {@attach tip('Read the list again')}>Refresh</button>
    {/snippet}
    {#if remotes.length === 0}
      <p class="empty">Add a machine on the Machines tab first.</p>
    {:else if !target}
      <p class="empty">Pick a machine above.</p>
    {:else if remote === null}
      <p class="muted">Reading…</p>
    {:else}
      {#if remote.length === 0}<p class="empty">This machine accepts no keys yet.</p>{/if}
      <ul class="keys">
        {#each remote as k (k.body)}
          <li>
            <div class="row">
              <span class="mono name">{localName(k) || k.comment || '(no name)'}</span>
              {#if localName(k)}<span class="badge ok" {@attach tip('This key is one of yours on this machine')}>yours</span>{/if}
              {#if k.options}<span class="badge info" {@attach tip(`Limits on this key: ${k.options}`)}>limited</span>{/if}
              <div class="grow"></div>
              <button class="small danger" onclick={() => removeRemote(k)} disabled={busy} {@attach tip('Remove this key from the machine\'s authorized_keys')}>Remove</button>
            </div>
            <div class="mono small muted">{k.fingerprint}</div>
          </li>
        {/each}
      </ul>
      <div class="row add">
        <select bind:value={addName} aria-label="Key to add" {@attach tip('One of your keys to add to this machine')}>
          <option value="">Add one of your keys…</option>
          {#each keys.filter((k) => !k.is_app && !remote.some((r) => r.body === k.body)) as k}<option value={k.name}>{k.name}</option>{/each}
        </select>
        <button class="primary" onclick={install} disabled={!addName || busy} {@attach tip('Append this public key to the machine\'s authorized_keys')}>Add</button>
      </div>
    {/if}
  </Panel>
</div>

<style>
  .page { display: grid; grid-template-columns: 1fr 1fr; gap: 1em; height: 100%; min-height: 0; }
  .keys { list-style: none; padding: 0; margin: 0 0 1em; display: flex; flex-direction: column; gap: 0.55em; }
  .keys li { background: var(--panel-2); border: 1px solid var(--border); border-radius: 10px; padding: 0.5em 0.7em; }
  .name { font-weight: 600; }
  .gen { border-top: 1px solid var(--border); padding-top: 0.8em; }
  .gen h3 { margin-bottom: 0.5em; color: var(--muted); }
  .ok-line { color: var(--ok); }
  .add { margin-top: 0.5em; }
</style>
