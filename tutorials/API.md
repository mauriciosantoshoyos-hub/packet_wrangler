# Tutorials API

All endpoints are under `/api/` and speak JSON. Errors are
`{"error": "message"}` with a 4xx/5xx status. Lesson format: `GET /api/format`
(content/FORMAT.md). Visual names and props: `GET /api/visuals`.

In the examples, `$APP` is the app's address (e.g. `http://localhost:8091`)
and `$TOKEN` is `CONTENT_API_TOKEN`.

## Access

| Who | Can |
|---|---|
| Anyone | read, search, export |
| Signed-in user | + Ask |
| Admin session, or `Authorization: Bearer $TOKEN` | + write content, Ask |
| Admin session only | Ask settings |

A request that sends an `Authorization` header with a wrong (or unset) token
gets 401, even if it also has a session.

## Read

### `GET /api/subjects`

Every subject with its units and lesson titles: the whole overview in one call.

```json
{"subjects": [{
  "id": "math", "title": "Mathematics", "icon": "∑", "hue": 210,
  "summary": "…", "position": 2, "edited": false, "exam_count": 20,
  "tracks": [{"id": "main", "title": "Core path"},
             {"id": "ai", "title": "AI", "from": "algorithms"}],
  "units": [{"id": "arithmetic", "title": "Arithmetic", "track": "main",
             "stage": "Foundations", "summary": "…", "position": 0,
             "lessons": [{"id": "place-value", "title": "Place value"}]}]
}]}
```

Subjects, units and lessons come in order. `stage` is `""` when unset;
`from` is left out on the main track. `exam_count` is the number of final
exam questions (0: no exam).

### `GET /api/subjects/{subject}`

One subject, same shape as an item above. 404 if missing.

### `GET /api/lessons/{subject}/{unit}/{lesson}`

```json
{"subject": "math", "unit": "arithmetic", "id": "place-value",
 "title": "Place value", "subject_title": "Mathematics", "unit_title": "Arithmetic",
 "blocks": [{"t": "p", "text": "…"}],
 "quiz": [{"q": "…", "choices": ["A", "B"], "answer": 1, "why": "…"}],
 "prev": {"subject": "math", "unit": "…", "lesson": "…", "title": "…"},
 "next": null}
```

`prev`/`next` run across units within the subject; `null` at the ends. 404 if missing.

### `GET /api/exam/{subject}`

The course's final exam (10–40 questions, or none).

```json
{"subject": "math", "title": "Mathematics",
 "questions": [{"q": "…", "choices": ["A", "B", "C"], "answer": 2, "why": "…",
                "unit": "arithmetic", "unit_title": "Arithmetic"}]}
```

`unit`/`unit_title` name the unit a question tests, `""` when none.
`questions` is `[]` when the course has no exam. 404 if the subject is missing.

### `GET /api/search?q=…&limit=10&subject=…`

Full-text search on lesson titles and text (paragraphs, lists, terms, captions,
worked examples, quiz questions and explanations). Words match as prefixes (`photo` finds
*photosynthesis*). Lessons with every word come first; if none, any word.
`limit` is 1–50 (default 10); `subject` is optional.

```json
{"results": [{"subject": "biology", "unit": "…", "lesson": "…", "title": "…",
  "unit_title": "…", "subject_title": "…", "snippet": "…about 200 chars…", "score": 7.39}]}
```

Ranking: each word scores 1 + ln(matches in the text), 3 per match in the
lesson title, +2 if in the unit title, +1 if in the subject title, scaled by
the share of words matched.

### `GET /api/visuals` · `GET /api/format`

The visual catalog (JSON) and the format guide (`text/markdown`).

### `GET /api/export/{subject}`

The subject as a seed file (`content/subjects/<id>.json`), tab-indented, sent
as a download named `<id>.json`, with its `exam` after `units` (left out
when there is none). An unchanged subject exports byte-for-byte the same as
its file, so `git diff` shows only real edits.

```sh
curl -s $APP/api/subjects | jq '.subjects[].id'
curl -s "$APP/api/search?q=ohm%20law&limit=3" | jq '.results[].title'
```

## Write (token or admin)

Every write is validated first with the same rules as
`web/scripts/check-content.js`. On failure: 400 with the list of problems.

```json
{"error": "The content has problems: blocks[0].props.fns[0].expr expression \"2x\": unexpected \"x\" (and more)",
 "problems": [{"path": "blocks[0].props.fns[0].expr", "message": "…"},
              {"path": "quiz", "message": "a quiz needs 2 to 5 questions"}]}
```

Unknown JSON fields are refused (400). A write marks what it wrote as edited,
so later builds never overwrite it; a delete is remembered, so builds never
bring it back. `position` is optional: without it, a new item goes last and an
existing one keeps its place. Ids come from the path and must be lowercase
kebab-case, 2–40 characters.

| Method and path | Body | Answer |
|---|---|---|
| `PUT /api/subjects/{subject}` | `{title, icon, hue, summary, tracks, position?, exam?}` | the subject (read shape); no `exam` keeps the current one |
| `DELETE /api/subjects/{subject}` | – | `{"deleted": "subject", …}` (units and lessons go too) |
| `PUT /api/units/{subject}/{unit}` | `{title, track, summary, stage?, position?}` | the unit (read shape, with lesson titles) |
| `DELETE /api/units/{subject}/{unit}` | – | `{"deleted": "unit", …}` |
| `PUT /api/lessons/{subject}/{unit}/{lesson}` | `{title, blocks, quiz, position?}` | the lesson (read shape) |
| `PUT /api/lessons/{subject}/{unit}/{lesson}/quiz` | `[questions]` | the lesson |
| `DELETE /api/lessons/{subject}/{unit}/{lesson}` | – | `{"deleted": "lesson", …}` |
| `PUT /api/exam/{subject}` | `[questions]` (quiz format + `unit?`; `[]` removes it) | the exam (read shape) |

404 when the parent (or, for a delete, the item) is missing. Track rules on
the API: a branch's `from` must name a unit the subject already has (create
the subject with its main track, add units, then add branches); a subject
write can't drop a track a unit still uses; a unit a branch starts from can't
be deleted until the branch moves. Exam rules: 10–40 questions (or none),
each `unit` an existing unit of the subject; a unit an exam question tests
can't be deleted until the exam changes.

```sh
curl -s -X PUT $APP/api/lessons/biology/cells/osmosis \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Osmosis",
       "blocks":[{"t":"p","text":"Water moves toward more solute."}],
       "quiz":[{"q":"Water moves toward…","choices":["more solute","less solute"],"answer":0,"why":"It dilutes the solute."},
               {"q":"Osmosis needs a…","choices":["membrane","magnet"],"answer":0,"why":"A semi-permeable membrane."}]}'

curl -s -X PUT $APP/api/lessons/biology/cells/osmosis/quiz \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d @quiz.json

curl -s -X DELETE $APP/api/lessons/biology/cells/osmosis -H "Authorization: Bearer $TOKEN"
```

## Ask

### `POST /api/ask` (signed in, or token)

Body `{"question": "…", "subject": "optional-id"}` (question up to 2,000
characters). The server finds the 5 best lessons by search and asks the
configured model to answer briefly from them only, citing them as `[n]`.

```json
{"answer": "Speed is distance over time [1].",
 "sources": [{"n": 1, "subject": "physics", "unit": "motion", "lesson": "speed", "title": "Speed"}]}
```

When no lesson matches, the answer is "The lessons don't cover this yet." with
no sources, and no model is called. Errors: 400 `Ask isn't set up: add an API
key and model in Settings`; 502 when the provider fails or declines (a short
message; the key and the provider's own text are never shown). Timeout 60 s.

```sh
curl -s -X POST $APP/api/ask -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"question":"What is Ohm’s law?"}' | jq -r .answer
```

### `GET /api/settings/ask` · `PUT /api/settings/ask` (admin)

```json
{"provider": "anthropic", "model": "claude-opus-5-6", "base_url": "", "key_set": true, "from_env": false}
```

PUT body `{provider, model, base_url, api_key?}`: leave `api_key` out to keep
the stored key, send `""` to remove it. The key is never returned. Settings
live in the database in `DATA_DIR`, outside the repo.

- `anthropic`: Claude Messages API at `https://api.anthropic.com/v1/messages`
  (or `base_url` + `/v1/messages`). Needs a key. Empty model means
  `claude-opus-5-6`.
- `openai`: any OpenAI-compatible server at `base_url` + `/chat/completions`:
  OpenAI (`https://api.openai.com/v1`), Ollama (`http://localhost:11434/v1`),
  llama.cpp or vLLM (`http://host:8080/v1`). Needs `base_url` and `model`;
  the key may be empty for local servers. `<think>…</think>` is stripped.

## Environment

Set in `app.env` (see `app.env.example`):

| Variable | Use |
|---|---|
| `CONTENT_API_TOKEN` | Bearer token for writes and Ask. Empty: only admins write. Make one with `openssl rand -hex 32`. |
| `ASK_PROVIDER`, `ASK_MODEL`, `ASK_BASE_URL`, `ASK_API_KEY` | Override the Settings page, each on its own; `from_env` is then `true`. |

## Saving API edits back into the repo

The JSON files in `content/subjects/` are the seed; the database is the source
of truth once running. To keep API edits in git:

```sh
for s in $(curl -s $APP/api/subjects | jq -r '.subjects[].id'); do
  curl -s $APP/api/export/$s -o content/subjects/$s.json
done
(cd web && node scripts/check-content.js) && git diff --stat content/
```

Commit, rebuild and deploy. On the next build, every edited row that now
matches its file exactly goes back under the seed, so later file changes
reach it again. A subject created through the API gets a new file; a deleted
one is not exported, so remove its file by hand (its tombstone keeps it gone
meanwhile).
