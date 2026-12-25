/**
 * Run load now and every ms milliseconds while the component lives, and
 * again whenever deps() changes (for example the selected machine).
 * @param {() => Promise<void>} load Fetches and stores fresh data.
 * @param {number} ms Refresh period.
 * @param {() => any} deps Values that trigger an immediate reload.
 */
export function poll(load, ms, deps) {
  $effect(() => {
    deps();
    load();
    const t = setInterval(load, ms);
    return () => clearInterval(t);
  });
}
