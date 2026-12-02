# Edge functions

Deno functions that run beside the database with secrets the clients never see. Web and iOS
call the ai service over HTTPS; the other two serve nothing. The local Docker stack serves ai in
development. In production each is an application of its own beside `web`: **ai** (always on,
with the hourly indexer as its scheduled task `index`) from `packages/db/ai.Dockerfile`,
**notify** (the always-on worker, no port) from `packages/db/notify.Dockerfile`, and **suggest**
(a waiting container whose scheduled task `suggest` writes the daily shelves) from
`packages/db/functions.Dockerfile`. They reach the database through the gateway that stands in
front of it.

## Shared code

`_shared/` holds what more than one function uses; the underscore keeps the CLI from treating it
as a function. `db.ts` is the one way to make a database client: `connect(url, key)` returns a
`Db`, typed by `_shared/types.gen.ts`, so a renamed table or column fails `deno task check` as it
fails the web app's typecheck. That file is a copy `pnpm db types:gen` writes beside
`src/types.gen.ts`, because the edge runtime reads nothing outside `supabase/`. `json()` is the one
cast from a plain object to a jsonb column. `subjects.ts` reads the themes and figures (Library topics
by kind, with their passages) both the worker's shelves and the ai service's accounts use. UUID validation lives in `contract/ids.ts`; the web and functions use the same check. `models.ts` is the OpenAI chat model the worker and the art director share,
`secret.ts` compares a caller's secret in constant time, and `env.ts` reads a variable, trimmed:
one a process cannot run without, named in the error when it is missing, or with `"optional"` one
it can, where a blank value counts as unset. Every service reads its optional variables through
it; the ai service's required ones keep their own reads, because a missing one there is an
`AiError("config")` the handler answers as 503. `contract/` is what the functions and
the web app say to each other: the ai service's answers, sources, error kinds and chat bounds, the
`image` task's input, result and row names, and the shelves' sections and kinds. The web app and
`@ws/quran` import it as `@ws/db/contract` rather than restating it, so it stays plain TypeScript
that Node reads too: no `npm:` or `jsr:` specifier, no `Deno` global, and relative imports with
their extension written out. A function never imports another function's folder.

## Where the secret goes

Locally: the repository's root `.env`. `pnpm db
functions:serve` starts the functions against the local stack with that file, less every `PROD_*`
variable.

Every service reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`;
ai and suggest read `OPENAI_API_KEY`; ai also needs `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY` and
`AI_GUEST_SECRET`; notify takes its senders' keys, each optional. Each image runs with
an `--allow-env` list, and `scripts/check-functions-env.mjs` fails the lint when code reads a variable
its image does not allow. Never put a key in
`NEXT_PUBLIC_*`, the apps, or a migration.

## suggest

`shelves.ts` holds the sizes, slots, and model brief. `suggest.ts` runs one batch: read the
subjects, propose, validate, repair, then publish. `model.ts` owns model requests and retries;
`validation.ts` checks references and shelf rules and gives a theme's or a prophet's card its
topic's passages; `text.ts` cleans the model's copy. `types.ts` names the internal shapes,
with stored cards derived from the generated row type. `run.ts` is the one entry: it runs the
shelves, records the run in `quran_suggestion_runs` and exits. It contains no domain rules.
Changing a shelf starts in `shelves.ts`. The day's words are not this task's: they are written
ahead by `pnpm db ai:write today` (`ai/write/today.ts`).

Chooses the places to begin on the sura index and writes them to `quran_suggestions`, one
row per slot, twenty-four in all. The model proposes; the function checks every card against the
tables and the brief: the slot exists and has the section and kind the brief gave it, a theme
or prophet title is one with artwork and not already on its shelf, every reference exists and
fits the shelf (a theme passage is at most 20 verses, a prophet's story may run to 120), the
day's verse has a row of text, and the three appendices differ. Cards that fail go back to the
model once with the reasons. A slot still wrong after that keeps the card it has on the shelves
now; only a slot with no card to keep stops the run, and then the previous set stays on the page.

Publishing is one call to `replace_quran_suggestions(p_batch, p_expected)`, a service-role-only
function that deletes and inserts in a single transaction, so a reader never sees an empty or
partial table. The site reads the shelves per request, so the new ones show on its next load.

Before publishing, every theme and prophet card's passages are read back from `quran_verses`
and put to the model once per shelf: which cards are about their subject. A card the check
declines goes to the repair round with the reason. The run row records `model`, `prompt_version`
and how many cards were `checked`. Publishing needs no cache refresh.

Failures are typed (`model`, `shape`, `incomplete`, `database`). The cron runner prints one JSON
line either way and exits non-zero on any failure, so the host's log and exit code say what
happened. The model call has a 90 second timeout and one retry on a busy or failing upstream;
the whole run has a four minute deadline. There is no HTTP entry: nothing but the schedule or an
operator at a shell can spend on it.

Type-check every file here (`deno check .`) and test the worker without a model or a database:

```bash
pnpm db functions:check
```

Run it by hand against the local stack, as production's task does, from `supabase/functions`
(the address and the service role key are printed by `pnpm db status`; `OPENAI_API_KEY` is the
root `.env`'s):

```bash
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... OPENAI_API_KEY=... \
  deno run --allow-env --allow-net suggest/run.ts
```

In production the scheduled task `suggest` runs the command of that name in its container at 03:00 UTC; `run.ts` calls the
function once and exits. Nothing schedules it from the database: pg_net is gone from this stack, and the
service role key is never stored in Vault.

The sura index reads the table per request and falls back to a small built-in list until the
first run has written rows, or when the read fails.

Dependencies are pinned by `deno.lock` beside `deno.json`; the image is built with a frozen
cache, so a build that would change the graph fails instead. To move a dependency, change the
specifier and run `deno cache` in `supabase/functions`, then commit the lock.

## ai

One function for every AI use on the site, asked by task: `GET ?task=overview&q=mercy&scope=archives`,
`POST ?task=chat` with `{ message, turns, deep?, scope?, work? }`, `GET ?task=search&q=&scope=` for
the reader's search with no model, or `GET ?task=library&q=` for library search with no model. `scope` names a
Library section, read from the shelves by `ai/library/sections.ts` (Everything when absent).
`deep: true` asks a signed-in reader's chat of the deeper model. `tasks.ts` is the list of uses;
each reads and bounds its input and says how to answer. The overview's task, the rows written
ahead that answer without a model and `writeOverview` are in `overviews.ts`; `share` and `open`,
which keep a conversation with no model asked, are in `sharing.ts`. No answer is cached.
`wikisubmission.ts` searches the AI library and has Claude answer from the passages found, its
citations checked against them: the answer loop. Every live request to Claude, an answer's or a
drawing's, goes through `claude.ts`, the one client: a busy reply is asked once more, a request is
bounded by its silences (`quiet` in `stream.ts`), and its reservation against the day's spending
is settled on every path, a refused request at nothing, a lost or broken reply at its whole bound,
a round the reader stopped at what it had used. `pnpm db ai:write` keeps its own client
(`write/common.ts`: five tries, the same clock on silences), held by `--max-dollars` instead.
`handler.ts` answers JSON (`{ ok, task, text, sources, useful?, truncated? }` or `{ ok: false,
error }`), answers the site's CORS preflight (`AI_ALLOWED_ORIGINS`; the local site when unset),
and says `/health` for the host, which fails while a variable the service needs is missing.
Every other call carries a bearer: the anon key, or a reader's session token, which Auth vouches
for. A task that needs a role is checked before any of the day is spent. A guest's address is
counted as an HMAC keyed with `AI_GUEST_SECRET`. On SIGTERM the server finishes the answers in
flight before it exits (`serve.ts`). `admission.ts` applies process rate limits before Auth and task calls; `auth.ts` verifies
sessions and roles; `request.ts` bounds incoming JSON. `limits.ts` supplies the token buckets and
address keys. Durable chat admission and daily allowances live in Postgres and are managed under
Developer > AI > Limits, through `allowances.ts`. The launch defaults are 3000 answers,
3000 overviews, and 30000 searches per UTC day. A caller who leaves before the answer is logged as 499, not as a failure.
Errors are typed: `input` 400, `auth` 401, `declined` 422 (the model refused), `limit` 429,
`config` 503, `upstream` and `shape` 502, never cached. Tasks: `overview`, `search`, `chat`, `library`, `image` (`POST { prompt, topic, tone?, context?,
transparent? }`, developers only, thirty an hour per person: one image drawn from
`graphics_prompts`, see `artwork.ts` and `docs/Features/graphics.md`), and `image-remove`
(`POST { id }`, developers only: a graphic's picture, then its run), and `library-extract`
(`POST { work, resource, revision }`, contributors only: a kept file's text read into its work).

`overview` marks each answer `useful` or not; a results page shows a poor one as a single line.
`search` says whether the query's meaning ranked it (`byMeaning`), or its words alone while the
embeddings are out of reach. A theme's or a figure's account is written by the library run alone,
ahead of any visit, only where its row is missing and never over one (`ai/library/accounts.ts`);
the pages only read the rows.
`chat` sends the turns before each message, which reach Claude as the conversation they were;
the library is searched for the new message on its own first. Both images run as the `deno` user,
and the ai server and the worker with `--allow-env` and `--allow-net` scoped to what each reads
and reaches (the model APIs and the database host). The indexer uses `ai index`, with its own environment and network permissions in the image.
`library/` holds the indexer (`run.ts`, run by `pnpm db ai:index` and the ai application's
hourly scheduled task `index`), its readers, and search. See `docs/Features/ai.md` and `docs/Features/ai-library.md`.

Locally, `pnpm db ai:serve` runs it as its own service, as production does, and is how the web
app reaches it (`NEXT_PUBLIC_AI_URL`); the stack's runtime cuts a streamed chat short. `pnpm db
functions:serve` also serves it, with the root `.env` less every `PROD_*` variable. In production
it is the **ai** service built from `packages/db/ai.Dockerfile`.
`pnpm db functions:check` type-checks it and runs its tests against a stand-in upstream.

## notify

The always-on worker, with no port. `run.ts` is the entry: it builds a sender for each platform
whose keys are set and repeats the passes, recording each in `notification_runs` and its
heartbeat in `notification_worker`. `worker.ts` holds the plan and deliver passes and what a
send's outcome does to its delivery; its devices and deliveries are typed from the generated
rows. `plan.ts` decides what a device is due; `send.ts` is the one interface the platforms
implement (`apns.ts`, `webpush.ts`); `mail.ts` and `ses.ts` send email. `janitor.ts` is the
system's hourly cleanup, called from `run.ts` as the pass `prune`: old deliveries, devices, runs
and emails, and two things that are not notifications, guest AI shares past thirty days and
avatars no profile uses. It lives here because this is the one process always on, so a stopped
worker stops the cleanup too. See `docs/Features/notifications.md`.
