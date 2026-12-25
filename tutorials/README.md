# Tutorials

A very visual learning app: ten courses (physics, maths, chemistry, biology,
statistics, computer science, astronomy, electronics, philosophy, logic),
each a full arc from the basics, with interactive visuals, instant quizzes,
progress kept in the browser (no account), search, an API for assistants to
read and edit lessons, and Ask (answers from the lessons by a model you
choose). Go server with SQLite and a Svelte UI, run as a podman container.
What it does and why: [spec.md](spec.md). API: [API.md](API.md). Lesson
format: [content/FORMAT.md](content/FORMAT.md).

## Run it

On Guix: `./start.scm` pulls the latest `main`, then builds and starts the app
on http://localhost:5173 (`./start.scm check` or any other ctl command works
too). Elsewhere, with Go 1.25+, GCC, Node 22.17+: `./ctl dev`.

Sign in only for Ask, Settings and Users: `admin` / `password1234` in dev (set
`ADMIN_PASSWORD` for another).

## Deploy

With AppManager: `appmanager.json` (replace the `example.com` values; secrets
`ADMIN_PASSWORD`, `SMTP_PASS`, and optionally `CONTENT_API_TOKEN`, `ASK_API_KEY`).
By hand: `cp app.env.example app.env`, edit, `./ctl deploy`. The app listens on
`127.0.0.1:8091` (`app.conf`).

## Test

```sh
./ctl check                          # UI build, gofmt, go vet, go test
(cd web && npm test)                 # pure UI and visual logic
(cd web && npm run check-content)    # every lesson file against the format
```

## Core

`ctl`, `Containerfile` and the files in `core.sha256` are the go-app core
copied from PipeTrack. One core file differs on purpose:
`web/src/routes/+layout.svelte` lets signed-out visitors read lessons (only
account, admin and settings pages need sign-in), and adds the theme and text
size controls; `core.sha256` holds its new checksum.
