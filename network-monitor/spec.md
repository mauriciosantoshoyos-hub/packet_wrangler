# Network Monitor: spec

A home network security monitor for Guix machines. A small **daemon** runs on
every machine you want to watch. A **dashboard** on your desktop shows any of
them: this machine's traffic by program, its DNS lookups and unencrypted
logins, a map of every device on the network, and alerts for the attacks a
home network actually sees.

## Glossary

One vocabulary for this spec, the code and the UI.

| Term | Meaning |
|---|---|
| **Daemon** (`nmd`) | The background program on each watched machine. Captures that machine's traffic, scans the network, raises alerts, serves its history on `127.0.0.1` only. |
| **Dashboard** (`nm`) | The desktop app: a local server for the UI, opened as a browser app window. Shows one machine at a time. |
| **Machine** | A computer running a daemon. "This machine" is the one the dashboard runs on; others are **remote machines**. |
| **Device** | Anything on the local network that answers ARP: computers, phones, the router, printers, TVs, gadgets. A device need not run a daemon. |
| **Snapshot** | The bytes each program sent and received during one **interval** (default 5 s). |
| **Program** | The process name (`/proc/PID/comm`) owning a socket. `(unknown)` when no owner is visible. |
| **Flow** | One conversation: protocol, this machine's address and port, the remote address and port. |
| **Scan** | An ARP sweep of the subnet that lists the devices present. |
| **Baseline** | The first scan ever. Its devices are recorded as normal without alerts. |
| **Known / normal** | A device the user marked as recognised (or found in the baseline). Others are **unreviewed**. |
| **Maker** | The manufacturer named by a MAC address's first three bytes (the **OUI**). |
| **Alert** | Something for the user to look at, with a kind, severity, title, detail and **subject** (the IP or MAC it is about). |
| **Cooldown** | How long the same alert kind about the same subject is not repeated. |
| **Unencrypted login** | A login sent in clear text from this machine: HTTP Basic or a password form over plain HTTP, telnet, FTP, POP3, IMAP or SMTP without TLS. |
| **Tunnel** | An SSH port-forward from the dashboard to a remote daemon's `127.0.0.1` port. |
| **Tunnel key** | The app's own SSH key, used only for tunnels, installed with limits (see Remote machines). |
| **Token** | A random 64-hex key a client must send (`Authorization: Bearer`). The daemon and the dashboard each have one. |
| **Weekly summary** | Seven days of history: new devices, top programs, totals, flagged items. |
| **Panel** | A titled, collapsible section of a tab. |

## Parts

- `cmd/nmd`: the daemon. Static Go binary (no cgo), so a file capability can be set on it.
- `cmd/nm`: the dashboard. Static Go binary with the built UI embedded.
- `web/`: the Svelte 5 + Vite UI.
- `start.scm`: one command that gets packages from Guix, pulls the latest code, builds everything and starts it.

## Daemon

### Traffic and programs
- Captures every frame this machine sends or receives on the watched interface through an `AF_PACKET` socket (needs `cap_net_raw`, see Privileges). Frames for other hosts are ignored: a switch never delivers other devices' traffic, so that is out of scope.
- Each frame's IP length is counted for its flow. The flow's program is found by joining `/proc/net/{tcp,tcp6,udp,udp6}` with `/proc/PID/fd` socket links; on a miss the table is re-read at most once a second.
- Every interval (user-set, 2 to 300 s, default 5) the totals become a snapshot, saved per program, and added to hourly totals.

### DNS lookups
- Outbound UDP to port 53 is parsed for its first question (name and type). The same name from the same program is logged at most once a minute. Lookups over DNS-over-HTTPS or DoT are encrypted and can't be seen.

### Unencrypted logins
- The first payload of outbound TCP flows is checked (rules in `internal/packet/apps.go`). Telnet counts on any data. Each flow is flagged once. Only what was seen is stored ("HTTP Basic login header"), never the user name or secret.

### Devices
- A scan sends one UDP byte to port 9 of every address in the subnet (at most 1024 addresses, centred on this machine), which makes the kernel ARP for each one, waits 3 s, then reads the complete entries of `/proc/net/arp`. This needs no privilege.
- Scans run every `scan_hours` (default 6). At startup, a scan runs right away when the last one is older than `stale_scan_hours` (default 12), for a machine that was off. The user can also scan now.
- Sightings merge into device history (first seen, last seen, IP, maker, kind). A device new after the baseline raises a **new device** alert and gets a quick TCP connect scan of 33 common ports.
- Maker: the full IEEE list (`oui.csv`, downloaded from `standards-oui.ieee.org` at start when missing or older than 90 days, or from Settings), else a short built-in list. Randomized (locally administered) MACs have no maker.
- Kind (only picks the map icon): router if it is the gateway, then by open ports (printer, cast/TV, iPhone, computer), then by maker, then "phone" for randomized MACs, else unknown.

### Alerts

| Kind | Raised when | Severity | Cooldown |
|---|---|---|---|
| New device | A device not seen before answers a scan (not in the baseline) | warning | 24 h |
| Port scan | One address sends SYNs to `port_scan_ports` (default 15) distinct ports of this machine within 60 s | critical | 1 h |
| Router impersonation (ARP spoofing) | An ARP message claims the gateway's IP from a MAC other than the learned one. The first gateway MAC seen (ARP table at start, or first reply) is learned and kept | critical | 1 h |
| Rogue DHCP | A DHCP OFFER/ACK from a server other than the trusted one. The first server seen is trusted | critical | 1 h |
| Unencrypted login | See above | warning | 1 h per protocol and host |
| Traffic watching off | Capture can't start for lack of `cap_net_raw` | info | 24 h |
| Weekly summary | A summary was written | info | 24 h |

### Weekly summary
- Built on demand for the Weekly tab, and written every 7 days (first one 7 days after first start) as `summaries/YYYY-MM-DDTHHMMSS-weekly-summary.md` in the data folder.

### Storage
SQLite (`history.db`, WAL) in the data folder. Retention: raw snapshots 48 h, hourly totals 90 days, DNS 30 days, alerts, scans and unencrypted logins 90 days. Pruned hourly.

### API
HTTP on `127.0.0.1:<port>` (default 47820), every request with the daemon token (`~/.config/network-monitor/token`, 0600). JSON in and out, bodies capped at 64 KB, unknown fields rejected. Errors are `{"error": "..."}` with 400, 404, 503 or 500.

`GET /v1/hello, /v1/status, /v1/overview, /v1/traffic?minutes=, /v1/dns?q=&limit=, /v1/cleartext, /v1/devices, /v1/alerts?days=&unread=1, /v1/summary, /v1/config` · `PATCH /v1/devices/{mac}` (name, known) · `POST /v1/devices/{mac}/portscan, /v1/scan, /v1/alerts/read, /v1/vendors/update` · `PUT /v1/config`.

### Lifecycle
Foreground process for a supervisor (Shepherd). One per user (flock in `$XDG_RUNTIME_DIR/network-monitor/nmd.lock`; a second one exits 0). SIGTERM/SIGINT: final snapshot, then exit 0 within 2 s. A missing network, permission or bad config is a reported state, never an exit. A bad `daemon.json` falls back to the last good copy, then defaults. A clock gap over 10 s is logged as a resume and the network is re-read every minute (interface, subnet and gateway changes restart capture).

## Remote machines

The goal: see another machine's daemon without opening any network port and without giving the app broad SSH power.

1. Each daemon listens on its own `127.0.0.1` only.
2. Setup (Machines tab, "Set up") uses **your own** SSH access (your keys or agent, batch mode, a new host key accepted once) to:
   - make the tunnel key the first time (`~/.local/share/network-monitor/ssh/nm-tunnel_ed25519`, no passphrase, because tunnels run unattended),
   - add it to the machine's `authorized_keys` as
     `from="<allowed addresses>",restrict,port-forwarding,permitopen="127.0.0.1:<daemon port>",command="/bin/false" ssh-ed25519 …`
     so it works only from the listed addresses, gets no shell, terminal, agent or X11, and can forward only to the daemon. These options touch this one key, not the rest of SSH on that machine. Running Set up again replaces the line (new allowed addresses).
   - read the remote daemon's token, kept in `dashboard.json` (0600) and never sent to the UI.
3. The dashboard opens `ssh -N -L 127.0.0.1:<free port>:127.0.0.1:<daemon port>` with the tunnel key when the machine is first viewed, restarts it with backoff (1 s doubling to 60 s), and stops it with itself (also via `PDEATHSIG`).
4. The UI only ever talks to the dashboard, which proxies `/api/m/{machine}/v1/…` to the right daemon, adding that daemon's token.

## SSH keys

Keys tab: list public keys in `~/.ssh` plus the tunnel key; make a key (ed25519 or RSA 4096, no passphrase: passphrase keys are made in a terminal); remove a local key (moved to `~/.ssh/.network-monitor-removed/<timestamp>-name`, never deleted); list a machine's `authorized_keys`; add one of your keys to it (a line with the same key is replaced, not duplicated); remove a key from it. Remote edits run fixed scripts that read their data from stdin, so nothing typed is parsed by the remote shell, and refuse a key body under 40 characters (which could match every line). Adding the very first key to a machine (when no key of yours works yet) is done once with `ssh-copy-id` in a terminal.

## Dashboard

- Serves the embedded UI and API on `127.0.0.1:47821`. API calls need the session token, which changes every start and reaches the window in the URL fragment (`#k=`); the page keeps it in local storage. Requests whose `Host` isn't `127.0.0.1:47821` or `localhost:47821` are refused (stops DNS rebinding). A strict Content-Security-Policy is set.
- `nm --open` opens an app window: `$NM_BROWSER` if set, else Chromium in `--app` mode, else `xdg-open`. Running `nm` again while one runs just opens another window.

### UI principles (M's)
Beautiful enough to keep looking at; every section says plainly what it is and does; tooltips on everything (Settings can turn them off); nothing buried: the only hiding is collapsible panels (state remembered); not crowded, panels with room; each tab fits one screen (lists scroll inside their panel).

### Tabs
Overview (four headline numbers, programs now, latest alerts, machine and network status, Scan now) · Devices (network map with an icon per device, the router in the middle, new devices pulse amber, offline ones fade; details with name, mark as normal, rescan ports; full list) · Traffic (chart of sent and received over 15 min to 48 h, by program, unencrypted logins) · DNS (lookups with filter, most looked up today) · Alerts (filter by kind, unread only, mark seen, what each kind means) · Weekly · Machines (cards with tunnel state, add and edit, Set up, how it works) · SSH keys · Settings (daemon settings per machine, maker list update, tooltips, theme, text size).

Look: "Night watch" dark theme by default (deep navy, teal and sky accents), a Light theme, A−/A+ text size in 1 pt steps with reset; theme, size and tooltips are remembered across launches in `dashboard.json`.

## Privileges

- `nmd` needs **`cap_net_raw`** for capture. `start.scm` offers to run `sudo setcap cap_net_raw+ep bin/nmd` and asks first. A rebuild that changes nothing keeps the binary, so the capability stays; a real code change needs it granted again. Without it: device scans, new-device alerts and port scans of new devices still work; traffic, DNS, unencrypted logins, port-scan, ARP and DHCP alerts are off, and the Overview says so.
- Optional **`cap_sys_ptrace`** (`setcap cap_net_raw,cap_sys_ptrace+ep`) lets nmd name other users' programs (system services). Without it those show as `(unknown)`. It is powerful, so it is not offered by default.
- Nothing runs as root. The dashboard needs no privilege.

## Files

All saved files lead with an ISO 8601 timestamp (`YYYY-MM-DDTHHMMSS-name`) except live files.

| Path | What |
|---|---|
| `~/.config/network-monitor/daemon.json`, `daemon.last-good.json` | Daemon settings |
| `~/.config/network-monitor/token` | Daemon token (0600) |
| `~/.config/network-monitor/dashboard.json` | Machines, remote tokens, look (0600) |
| `~/.local/share/network-monitor/history.db` | History |
| `~/.local/share/network-monitor/oui.csv` | Maker list |
| `~/.local/share/network-monitor/summaries/` | Weekly summaries |
| `~/.local/share/network-monitor/ssh/` | Tunnel key |
| `~/.local/state/network-monitor/daemon.log`, `dashboard.log` | Logs |

## Settings (daemon, per machine)
`interval_seconds` 2–300 (5) · `scan_hours` 1–48 (6) · `stale_scan_hours` scan_hours–168 (12) · `port_scan_ports` 5–1000 (15) · `interface` (empty = default route's) · `log_dns` (on) · `debug` (off, live) · `port` 1024–65535 (47820, changed only in the file, since tunnels and keys name it).

## Logging

Follows the logging skill: JSON lines (`t`, `lvl`, `src`, `ev`, `msg`), 5 MB files, 10 days, 20 backups, 50 MB folder, timestamp-first backups. The daemon owns folder cleanup (start, each rotation, hourly) and reports **logs halted** in its status (shown on Overview) when it can't clean. Never logged: DNS names, payloads, keys, tokens, command output.

Events: `daemon.start`, `daemon.stop`, `daemon.error`, `engine.start`, `config.accepted`, `config.rejected`, `capture.start`, `capture.unavailable`, `capture.error`, `network.changed`, `system.resume`, `scan.start`, `scan.done`, `portscan.done` (these three at debug), `alert.raised`, `store.error`, `summary.error`, `vendors.updated`, `vendors.error`, `api.error`, `api.panic`, `dashboard.start`, `dashboard.stop`, `dashboard.error`, `dashboard.open_failed`, `machine.setup`, `sshkey.created`, `sshkey.retired`, `sshkey.installed`, `sshkey.removed`.

Size: normal use is under 100 lines a day (about 15 KB); heavy debug about 10,000 lines a day (1.5 MB), 15 MB over 10 days, so the 50 MB cap is over three times that.

## Not covered yet
- Other devices' traffic (needs a mirror port or running on the router).
- A Guix package definition (`guix.scm`); `start.scm` and `manifest.scm` build from source instead.
- Desktop notifications for alerts, a tray icon, IPv6-only networks (scans are IPv4).
- Automatic logind sleep events (the clock-gap check covers resume).
