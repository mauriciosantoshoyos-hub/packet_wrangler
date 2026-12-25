<script>
  import { app } from './lib/state.svelte.js';
  import { api, hasToken } from './lib/api.js';
  import { tip } from './lib/tip.js';
  import Overview from './tabs/Overview.svelte';
  import Devices from './tabs/Devices.svelte';
  import Traffic from './tabs/Traffic.svelte';
  import Dns from './tabs/Dns.svelte';
  import Alerts from './tabs/Alerts.svelte';
  import Weekly from './tabs/Weekly.svelte';
  import Machines from './tabs/Machines.svelte';
  import Keys from './tabs/Keys.svelte';
  import Settings from './tabs/Settings.svelte';

  const tabs = [
    { id: 'overview', label: 'Overview', hint: 'The state of the selected machine and its network at a glance.', comp: Overview },
    { id: 'devices', label: 'Devices', hint: 'A map of every device found on the network, with its maker and open ports.', comp: Devices },
    { id: 'traffic', label: 'Traffic', hint: "This machine's traffic over time, split by the program that made it.", comp: Traffic },
    { id: 'dns', label: 'DNS', hint: 'Every name this machine looked up, and which program asked.', comp: Dns },
    { id: 'alerts', label: 'Alerts', hint: 'New devices, port scans, router impersonation, rogue DHCP servers and unencrypted logins.', comp: Alerts },
    { id: 'weekly', label: 'Weekly', hint: 'The last seven days: new devices, top programs and anything flagged.', comp: Weekly },
    { id: 'machines', label: 'Machines', hint: 'The machines this dashboard watches, and the SSH tunnels to them.', comp: Machines },
    { id: 'keys', label: 'SSH keys', hint: 'Make, list, add and remove SSH keys on your machines.', comp: Keys },
    { id: 'settings', label: 'Settings', hint: 'How often to snapshot traffic, scan schedule, look and tooltips.', comp: Settings }
  ];
  const machineTabs = new Set(['overview', 'devices', 'traffic', 'dns', 'alerts', 'weekly']);

  app.tab = localStorage.getItem('nm-tab') || 'overview';
  app.machineId = localStorage.getItem('nm-machine') || 'local';

  $effect(() => {
    document.documentElement.dataset.theme = app.ui.theme;
    document.documentElement.style.setProperty('--font-size', app.ui.font_size + 'px');
  });
  $effect(() => localStorage.setItem('nm-tab', app.tab));
  $effect(() => localStorage.setItem('nm-machine', app.machineId));

  async function loadMachines() {
    try {
      app.machines = await api('GET', '/api/machines');
      if (!app.machines.some((m) => m.id === app.machineId)) app.machineId = 'local';
    } catch (e) { app.error = e.message; }
  }
  async function loadUI() {
    try { app.ui = await api('GET', '/api/ui'); } catch (e) { app.error = e.message; }
  }
  async function saveUI(patch) {
    const next = { ...app.ui, ...patch };
    app.ui = next;
    try { await api('PUT', '/api/ui', next); } catch (e) { app.error = e.message; }
  }
  if (hasToken) { loadUI(); loadMachines(); }

  const font = (d) => saveUI({ font_size: Math.min(24, Math.max(10, app.ui.font_size + d)) });
  let current = $derived(tabs.find((t) => t.id === app.tab) || tabs[0]);
  let machine = $derived(app.machines.find((m) => m.id === app.machineId));
</script>

<div class="shell">
  <header class="top">
    <div class="brand" {@attach tip('Network Monitor watches this machine and your home network for anything unusual.')}>
      <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true"><circle cx="32" cy="32" r="7" fill="var(--accent)"/><g stroke="var(--accent)" stroke-width="4" fill="none" opacity=".8"><path d="M18 46a20 20 0 0 1 0-28"/><path d="M46 18a20 20 0 0 1 0 28"/></g></svg>
      <h1>Network Monitor</h1>
    </div>
    <label class="picker" {@attach tip('Which machine the Overview, Devices, Traffic, DNS, Alerts and Weekly tabs show. Add machines on the Machines tab.')}>
      <span class="muted small">Watching</span>
      <select bind:value={app.machineId} disabled={!machineTabs.has(app.tab)}>
        {#each app.machines as m (m.id)}
          <option value={m.id} disabled={!m.ready}>{m.name}{m.ready ? '' : ' (not set up)'}</option>
        {/each}
      </select>
    </label>
    <div class="grow"></div>
    <div class="row tools">
      <button onclick={() => font(-1)} {@attach tip('Smaller text (1 pt)')} aria-label="Smaller text">A−</button>
      <button onclick={() => saveUI({ font_size: 15 })} {@attach tip('Reset text size to 15 pt')} aria-label="Reset text size">{app.ui.font_size} pt</button>
      <button onclick={() => font(1)} {@attach tip('Larger text (1 pt)')} aria-label="Larger text">A+</button>
      <select value={app.ui.theme} onchange={(e) => saveUI({ theme: e.currentTarget.value })} {@attach tip('Light or dark look. Remembered across launches.')} aria-label="Theme">
        <option value="dark">Dark</option>
        <option value="light">Light</option>
      </select>
    </div>
  </header>

  <nav class="tabs" aria-label="Sections">
    {#each tabs as t (t.id)}
      <button class={['tab', { active: app.tab === t.id }]} onclick={() => (app.tab = t.id)} {@attach tip(t.hint)} aria-current={app.tab === t.id}>{t.label}</button>
    {/each}
  </nav>

  {#if !hasToken}
    <main class="content"><p class="notice">Open the dashboard from its launcher (<span class="mono">./start.scm</span> or <span class="mono">nm --open</span>); the link it opens carries the key this page needs.</p></main>
  {:else}
    {#if app.error}
      <div class="banner" role="alert">
        <span>{app.error}</span>
        <button onclick={() => (app.error = '')} {@attach tip('Hide this message')}>Dismiss</button>
      </div>
    {/if}
    <main class="content">
      {#key app.tab + (machineTabs.has(app.tab) ? app.machineId : '')}
        <current.comp {machine} reloadMachines={loadMachines} {saveUI} />
      {/key}
    </main>
  {/if}
</div>

<style>
  .shell { height: 100vh; display: flex; flex-direction: column; }
  .top { display: flex; align-items: center; gap: 1.2em; padding: 0.7em 1.2em 0.4em; }
  .brand { display: flex; align-items: center; gap: 0.55em; }
  .brand h1 { font-size: 1.15em; letter-spacing: 0.03em; }
  .picker { display: flex; align-items: center; gap: 0.5em; }
  .picker select { min-width: 14em; }
  .tools button { min-width: 2.6em; }
  .tabs { display: flex; gap: 0.25em; padding: 0.2em 1.1em 0; border-bottom: 1px solid var(--border); }
  .tab {
    background: none; border: none; border-bottom: 2px solid transparent; border-radius: 0;
    padding: 0.55em 0.95em; color: var(--muted); font-weight: 500;
  }
  .tab:hover { color: var(--text); }
  .tab.active { color: var(--accent); border-bottom-color: var(--accent); }
  .content { flex: 1; min-height: 0; padding: 0.9em 1.2em 1.1em; display: flex; flex-direction: column; }
  .banner {
    margin: 0.6em 1.2em 0; padding: 0.5em 0.9em; border-radius: 10px; display: flex; gap: 1em; align-items: center;
    background: var(--danger-soft); border: 1px solid var(--danger); justify-content: space-between;
  }
  .notice { max-width: 40em; }
</style>
