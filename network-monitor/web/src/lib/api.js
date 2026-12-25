import { app } from './state.svelte.js';

// The dashboard puts its session key in the URL fragment (#k=...), which
// never reaches a server log. Keep it for this browser, then hide it.
function loadToken() {
  const m = location.hash.match(/k=([0-9a-f]{64})/);
  if (m) {
    localStorage.setItem('nm-token', m[1]);
    history.replaceState(null, '', location.pathname);
    return m[1];
  }
  return localStorage.getItem('nm-token') || '';
}

const token = loadToken();

/**
 * Call the dashboard API.
 * @param {string} method HTTP method.
 * @param {string} path Path starting with /api/.
 * @param {any} [body] Value sent as JSON, if any.
 * @returns {Promise<any>} The decoded JSON answer; throws Error(message) on failure.
 */
export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { Authorization: 'Bearer ' + token, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    app.online = false;
    throw new Error('The dashboard server is not running. Start it with ./start.scm.');
  }
  app.online = true;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

/**
 * Call the daemon of the selected machine through the dashboard.
 * @param {string} method HTTP method.
 * @param {string} path Daemon path starting with /v1/.
 * @param {any} [body] Value sent as JSON, if any.
 */
export function mapi(method, path, body) {
  return api(method, `/api/m/${app.machineId}${path}`, body);
}

export const hasToken = token !== '';
