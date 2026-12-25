# Tutorials: spec

A visual learning app for one person (and anyone they share it with). It
teaches ten subjects, each as a full arc from the very basics, and puts ease
of use first: information comes fast, in small, digestible pieces, with a
picture or something to play with wherever one helps.

## Glossary

| Term | Meaning |
|---|---|
| **Course** (subject) | One of the ten subjects, e.g. Physics. Has tracks and units. |
| **Track** | A path through a course. The first is the main line; others are branches (e.g. Computer science → Encryption) that start after a named unit. |
| **Stage** | A heading that groups units on the course map (e.g. "General Chemistry 1"). |
| **Unit** | A topic in a course, made of lessons. |
| **Lesson** | One page: blocks, then a quiz. |
| **Block** | One piece of a lesson: paragraph, formula, list, key terms, note, visual, or link to another course. |
| **Visual** | An interactive diagram from the catalog (`content/visuals.json`), e.g. FunctionPlot. |
| **Quiz** | 2–5 multiple-choice questions at the end of a lesson. |
| **Worked example** | A block with a concrete problem, short numbered steps and the answer. |
| **Final exam** | 10–40 questions per course from across its units, each pointing to the unit it tests. |
| **Learned** | A lesson the reader marked done, or whose quiz they got all right. |
| **Course map** | A course's overview page: every stage, unit and lesson with progress. |
| **Seed** | The lesson files in `content/subjects/`, built into the binary. |
| **Edited** | Content changed through the API; the seed no longer overwrites it. |
| **Ask** | A question answered by a model from the matching lessons, with links. |
| **Content token** | `CONTENT_API_TOKEN`, which lets a script or assistant write content. |

## Courses

Physics (with calculus, to quantum mechanics), Mathematics (arithmetic to
differential equations), Chemistry (the college path: General 1 and 2,
Organic, then branches for physical, biochemistry, analytical and inorganic),
Biology (building on chemistry), Statistics (two tracks: without and with
calculus), Computer science (with AI and Encryption branches), Astronomy,
Electronics (to filters and radios), Philosophy (with the early church
fathers as a major section), Logic. Hands-on radio stays in the separate
Total Spectrum Tutorial app; physics and electronics say so.

## Pages

- **Home**: every course as a card with a progress ring, overall progress,
  and "pick up where you left off".
- **Course map** (`/learn/{course}`): the course's stages as a jump bar,
  then the main line of units with a progress node each, every lesson as a
  chip (ticked when learned), and branches drawn off the unit they start
  from. A "Start"/"Continue" button opens the next unlearned lesson.
- **Lesson** (`/learn/{course}/{unit}/{lesson}`): breadcrumb, the unit's
  lessons as numbered dots, the blocks, the quiz, "Mark as learned", and
  previous/next.
- **Final exam** (`/learn/{course}/exam`): every answer marked at once, a
  running score, links to the units behind wrong answers, Reset and Shuffle.
  Nothing is saved.
- **Search**: results as you type, across every lesson.
- **Ask**: signed-in only, since it spends the owner's API credits.
- **Settings** (admin): Ask provider, model, base URL and key.
- Header: Courses, Search, Ask; A−/A+ text size (1 pt steps, reset) and an
  explicit Auto/Light/Dark theme, both remembered per browser.

## Progress

No account is needed. Learned lessons and the last lesson opened are kept in
the browser's localStorage (`tutorials.progress.v1`), so progress is per
browser. Progress can be cleared at every level: a lesson (its Learned
button), a unit (clear on the map), a course (with a confirm step) and
everything (on the home page, with a confirm step).

## Quizzes

Each answer shows right or wrong at once, with a one-line reason. Results
are not recorded; Reset clears them. All right marks the lesson learned.

## Content and seeding

Content lives in SQLite. At the first content request after a new build the
server applies the seed in one transaction when its hash changed: it adds
what is missing (unless the API deleted it, recorded as a tombstone), updates
what was not edited, and removes unedited rows the seed no longer has.
Edited rows are kept. `GET /api/export/{course}` writes a course back in the
seed format so API edits can be committed. Format: `content/FORMAT.md`.

## Expressions

Visual props such as curves use a small safe maths language (no eval):
numbers, `+ - * / ^`, parentheses, `pi`, `e`, and the functions in
`web/src/lib/expr.js` (ported to Go in `features/expr.go` for validation).
`^` is right-associative and binds tighter than unary minus.

## API

JSON under `/api/` ([API.md](API.md)): read and search (open), write
(content token or admin), Ask (signed in or token), settings (admin). Every
write is validated with the same rules as the seed check.

## Ask

Finds the top lessons by search, sends their text to the configured model
with an instruction to answer only from them and cite them, and returns the
answer with links. Providers: Anthropic (default model in
`features/ask.go`) or any OpenAI-compatible server (OpenAI, llama.cpp,
Ollama, vLLM). Settings are stored in the database (outside the repo); the
key is never sent back to the browser. `ASK_*` environment variables
override them. The app works fully without a key.

## Running

The go-app shape: one Go binary with the built UI embedded, rootless podman,
data only in `/data`, `/healthz`, migrations in `migrations/sql`,
AppManager-compatible (`appmanager.json`). The one core change is the layout,
so lessons are open without signing in (README, "Core").
