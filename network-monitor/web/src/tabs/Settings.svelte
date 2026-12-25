<script>
  import Panel from '../components/Panel.svelte';
  import { api } from '../lib/api.js';
  import { app } from '../lib/state.svelte.js';
  import { tip } from '../lib/tip.js';

  let { saveUI } = $props();
  let target = $state(app.machineId);
  let cfg = $state(null);
  let err = $state('');
  let msg = $state('');
  let busy = $state(false);

  async function load() {
    cfg = null; err = '';
    try { cfg = await api('GET', `/api/m/${target}/v1/config`); } catch (e) { err = e.message; }
  }
  $effect(() => { target; load(); });
  async function save() {
    err = msg = '';
    busy = true;
    try { cfg = await api('PUT', `/api/m/${target}/v1/config`, cfg); msg = 'Saved. The daemon uses the new settings now.'; } catch (e) { err = e.message; }
    busy = false;
  }
  async function vendors() {
    err = msg = '';
    busy = true;
    try { await api('POST', `/api/m/${target}/v1/vendors/update`); msg = 'Maker list updated.'; } catch (e) { err = e.message; }
    busy = false;
  }
</script>

<div class="page">
  <Panel id="st-daemon" title="Daemon" hint="Settings of the daemon on one machine. Each machine has its own." fill>
    {#snippet actions()}
      <select bind:value={target} aria-label="Machine" {@attach tip('Which machine\'s daemon to change')}>
        {#each app.machines.filter((m) => m.ready) as m}<option value={m.id}>{m.name}</option>{/each}
      </select>
    {/snippet}
    {#if err}<p class="error-line">{err}</p>{/if}
    {#if msg}<p class="ok-line">{msg}</p>{/if}
    {#if cfg}
      <form class="grid" onsubmit={(e) => { e.preventDefault(); save(); }}>
        <label {@attach tip('How often the traffic of this machine is added up and saved, in seconds (2 to 300). Shorter shows more detail and uses more disk.')}>
          Snapshot every (seconds)<input type="number" min="2" max="300" bind:value={cfg.interval_seconds} />
        </label>
        <label {@attach tip('How often to scan the network for devices, in hours (1 to 48)')}>
          Scan for devices every (hours)<input type="number" min="1" max="48" bind:value={cfg.scan_hours} />
        </label>
        <label {@attach tip('When the daemon starts and the last scan is older than this, it scans right away (for a machine that was switched off)')}>
          Scan at start if last scan is older than (hours)<input type="number" min="1" max="168" bind:value={cfg.stale_scan_hours} />
        </label>
        <label {@attach tip('How many different ports one address must try within a minute to count as a port scan (5 to 1000)')}>
          Port-scan alert after (ports per minute)<input type="number" min="5" max="1000" bind:value={cfg.port_scan_ports} />
        </label>
        <label {@attach tip('Network interface to watch. Leave empty to use the one with the default route.')}>
          Interface<input bind:value={cfg.interface} placeholder="automatic" maxlength="15" />
        </label>
        <label class="check" {@attach tip('Keep a log of the names this machine looks up (kept 30 days)')}>
          <input type="checkbox" bind:checked={cfg.log_dns} /> Log DNS lookups
        </label>
        <label class="check" {@attach tip('Write detailed debug lines to the daemon log. Turns on and off without a restart.')}>
          <input type="checkbox" bind:checked={cfg.debug} /> Debug logging
        </label>
        <div class="row">
          <button class="primary" type="submit" disabled={busy}>Save daemon settings</button>
          <button type="button" onclick={vendors} disabled={busy} {@attach tip('Download the full list of hardware makers from the IEEE (about 6 MB). The daemon also does this by itself every 90 days.')}>Update maker list</button>
        </div>
      </form>
    {:else if !err}
      <p class="muted">Loading…</p>
    {/if}
  </Panel>
  <Panel id="st-look" title="Look and help" hint="How the dashboard looks. Remembered across launches." fill>
    <div class="stack">
      <label class="check" {@attach tip('Show these hover explanations everywhere. Turn off once you know your way around.')}>
        <input type="checkbox" checked={app.ui.tooltips} onchange={(e) => saveUI({ tooltips: e.currentTarget.checked })} /> Show tooltips
      </label>
      <div class="row">
        <span class="muted">Theme</span>
        <button class={{ primary: app.ui.theme === 'dark' }} onclick={() => saveUI({ theme: 'dark' })}>Dark</button>
        <button class={{ primary: app.ui.theme === 'light' }} onclick={() => saveUI({ theme: 'light' })}>Light</button>
      </div>
      <div class="row">
        <span class="muted">Text size</span>
        <button onclick={() => saveUI({ font_size: Math.max(10, app.ui.font_size - 1) })} aria-label="Smaller text">A−</button>
        <span>{app.ui.font_size} pt</span>
        <button onclick={() => saveUI({ font_size: Math.min(24, app.ui.font_size + 1) })} aria-label="Larger text">A+</button>
        <button onclick={() => saveUI({ font_size: 15 })}>Reset</button>
      </div>
      <p class="muted small">Logs are in <span class="mono">~/.local/state/network-monitor/</span>, history and weekly summaries in <span class="mono">~/.local/share/network-monitor/</span>, settings in <span class="mono">~/.config/network-monitor/</span>.</p>
    </div>
  </Panel>
</div>

<style>
  .page { display: grid; grid-template-columns: 1.3fr 1fr; gap: 1em; height: 100%; min-height: 0; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.9em 1.2em; }
  label { display: flex; flex-direction: column; gap: 0.25em; color: var(--muted); font-size: 0.92em; }
  label input:not([type='checkbox']) { color: var(--text); }
  label.check { flex-direction: row; align-items: center; gap: 0.5em; color: var(--text); }
  .grid .row { grid-column: 1 / -1; }
  .ok-line { color: var(--ok); }
</style>
