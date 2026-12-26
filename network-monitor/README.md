# Network Monitor

Watches this machine's traffic and your home network for anything unusual.
What it does and why: [spec.md](spec.md).

## Run

```sh
./start.scm
```

Guix supplies everything (Go, Node, OpenSSH, libcap). The script pulls the
latest code (unless you have local changes), builds the UI
and both programs, asks before running `sudo setcap cap_net_raw+ep bin/nmd`
(needed to watch traffic), starts the daemon in the background and opens the
dashboard window. Ctrl-C closes the dashboard; the daemon keeps running.

- `./start.scm --daemon-only`: on a machine you watch from another one.
- `./start.scm --no-open`: don't open a window (the URL is printed).
- `./start.scm --no-pull`: build what is here without `git pull`.
- `./start.scm --stop`: stop both.

The first run needs the network for npm and Go modules.

## Start the daemon at login (Guix Home)

```scheme
(simple-service 'network-monitor home-shepherd-service-type
  (list (shepherd-service
          (provision '(network-monitor))
          (documentation "Network Monitor daemon")
          (start #~(make-forkexec-constructor
                    (list "/home/YOU/src/packet_wrangler/network-monitor/bin/nmd")))
          (stop #~(make-kill-destructor))
          (respawn? #t))))
```

## Build and test by hand

```sh
guix shell -m manifest.scm
cd web && npm ci && npm run build && cd ..
CGO_ENABLED=0 GOTOOLCHAIN=local go build -o bin/nmd ./cmd/nmd
CGO_ENABLED=0 GOTOOLCHAIN=local go build -o bin/nm ./cmd/nm
go test -race ./...
```

## License

GPL-3.0-or-later. See [LICENSE](../LICENSE).
