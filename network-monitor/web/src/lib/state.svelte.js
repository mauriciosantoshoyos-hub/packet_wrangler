// Shared UI state. One object, read by every tab; changed only through the
// functions in api.js and App.svelte.
export const app = $state({
  ui: { tooltips: true, theme: 'dark', font_size: 15 },
  machines: [],
  machineId: 'local',
  tab: 'overview',
  error: '',
  online: true
});
