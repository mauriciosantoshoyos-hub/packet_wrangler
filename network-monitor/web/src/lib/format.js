/** Format a byte count with binary units ("1.5 MiB"). */
export function bytes(n) {
  if (!n) return '0 B';
  const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n < 10 && i ? n.toFixed(1) : Math.round(n)} ${u[i]}`;
}

/** Format bytes per second. */
export function rate(bytesCount, seconds) {
  return bytes(seconds ? bytesCount / seconds : 0) + '/s';
}

/** Say how long ago an ISO time was ("3 min ago"); "never" for the zero time. */
export function ago(iso) {
  const t = Date.parse(iso);
  if (!t || t < 0 || new Date(iso).getFullYear() < 2000) return 'never';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 0) return 'in ' + span(-s);
  if (s < 10) return 'just now';
  return span(s) + ' ago';
}

/** Say how long until an ISO time ("in 4 h"). */
export function until(iso) {
  const t = Date.parse(iso);
  if (!t || new Date(iso).getFullYear() < 2000) return '—';
  const s = Math.round((t - Date.now()) / 1000);
  return s <= 0 ? 'due now' : 'in ' + span(s);
}

function span(s) {
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} d`;
}

/** Local clock time of an ISO time ("14:05"), with the day if not today. */
export function clock(iso) {
  const d = new Date(iso);
  const opts = { hour: '2-digit', minute: '2-digit' };
  if (d.toDateString() !== new Date().toDateString()) Object.assign(opts, { weekday: 'short' });
  return d.toLocaleString([], opts);
}

/** Friendly names for alert kinds. */
export const alertNames = {
  new_device: 'New device',
  port_scan: 'Port scan',
  arp_spoof: 'Router impersonation',
  rogue_dhcp: 'Rogue DHCP server',
  cleartext_login: 'Unencrypted login',
  capture_unavailable: 'Traffic watching off',
  weekly_summary: 'Weekly summary'
};

/** What a port number usually is, for device details. */
export const portNames = {
  21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 80: 'Web', 110: 'POP3', 139: 'NetBIOS',
  143: 'IMAP', 443: 'Web (TLS)', 445: 'File sharing', 515: 'Printer', 548: 'AFP', 554: 'Camera stream',
  631: 'Printer (IPP)', 1883: 'MQTT', 3000: 'Web app', 3306: 'MySQL', 3389: 'Remote desktop', 5000: 'Web app',
  5353: 'mDNS', 5900: 'VNC', 7000: 'AirPlay', 8000: 'Web', 8008: 'Cast', 8009: 'Cast', 8080: 'Web', 8443: 'Web (TLS)',
  8888: 'Web', 9100: 'Printer', 32400: 'Plex', 49152: 'UPnP', 62078: 'iPhone sync'
};
