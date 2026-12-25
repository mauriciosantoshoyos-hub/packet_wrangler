/** Plain words for the daemon's capture state, with a tone for the badge. */
export function captureText(status) {
  switch (status?.capture) {
    case 'running': return { text: 'Watching traffic', tone: 'ok', hint: `Capturing on ${status.iface}. ${status.dropped ? status.dropped + ' packets dropped under load.' : 'No packets dropped.'}` };
    case 'no_permission': return { text: 'Needs permission', tone: 'warn', hint: 'The daemon lacks cap_net_raw, so traffic, DNS and attack detection are off. Device scans still work. ./start.scm offers to grant it.' };
    case 'no_network': return { text: 'No network', tone: 'warn', hint: 'No interface with an IPv4 address and a default route was found.' };
    case 'error': return { text: 'Capture error', tone: 'danger', hint: status.capture_error || 'Packet capture stopped; it retries every 5 minutes.' };
    default: return { text: 'Starting', tone: 'info', hint: 'The daemon is starting up.' };
  }
}
