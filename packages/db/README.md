# @ws/db

The schema of the database, as migrations, and the types they make. The migrations are the truth
for schema and production applies them; content lives only in production. No other package may
define a table name or a row shape.

## Layout

- `supabase/` is the Supabase CLI project. `supabase/migrations/` is the schema history.
- `.snapshot/content.sql.gz` (gitignored) is production's content tables (`CONTENT_TABLES` in
  `scripts/lib.sh`) in COPY format, read in one transaction by `pnpm db sync` and loaded with psql
  inside the database container by `pnpm db load`. It empties those tables first, so it wins over
  any rows a migration inserted. A table that runtime rows point at (the AI sources, under the AI
  index; the Graphics prompts, under their runs) is merged instead: rows production removed go,
  with what pointed at them, and the rest are overwritten in place, so the local index survives a
  load. It refuses a database that has not set `ws.load` to `local`, as `load` does. The CLI's own
  seed loader is disabled because its SQL splitter fails on some transcript strings.
- `supabase/functions/` is the Deno functions: the ai service (whose image also runs the library
  indexer), the suggest worker and the notify worker, with shared code in `_shared/` and
  one lockfile.
- `scripts/` holds the shell behind every package script (`lib.sh` is shared) and, in `sql/`, the
  checks CI runs against its local database. `scripts/fixtures/` holds local sample data.
- `src/types.gen.ts` is generated for the `public` schema, with a copy in
  `supabase/functions/_shared/`. Never edit either by hand.
- `supabase/functions/_shared/contract/` is the wire contract between the web app and the Deno
  services, exported as `@ws/db/contract`; see `supabase/functions/README.md`.
- `src/index.ts` exposes `createWsClient`, the `Row` and `Returns` helpers, and the roles
  (`ROLES`, `isRole`, `atLeast`). `ROLES` is the `app_role` enum from the generated types, in the
  order `has_role` ranks by; `pnpm --filter @ws/db test` holds `atLeast` to it.

## Schemas

- `public`: the Quran (`quran_chapters`, `quran_verses`, `quran_footnotes`, `quran_subtitles`,
  `quran_words`), the introduction and appendices (`quran_documents` and their blocks and
  figures), the written notes and overviews (`quran_overviews`, `quran_verse_notes`,
  `search_overviews`), the archive (`media`, `newsletters`), the AI sources, prompts and limits,
  the Graphics prompts, the communities and the Library: content, edited only in
  production, every edit logged to `content_changes`. The list is `CONTENT_TABLES` in
  `scripts/lib.sh`. Everything else is runtime data, never copied: `profiles`, `preferences`, `practice_places`, `bookmarks`,
  `role_changes`, the suggestion shelves and their runs, the AI index (`ai_documents`,
  `ai_passages`, `ai_runs`), the AI allowances and usage, and the Graphics runs.
  Browser roles can only read, and only what a migration grants by name;
  `scripts/sql/check-privileges.sql` holds it so.
- `auth`: Supabase Auth's own. A trigger on `auth.users` writes a `public.profiles` row; see
  `docs/Features/accounts.md`.

## First-time setup (Docker Desktop must be running)

From the repository root, `pnpm bootstrap` starts the local stack, runs `pnpm db load`, and
checks the local environment. On a fresh checkout the load adds the sample fixtures and runs
all database checks. If an operator already has a local content snapshot, the load uses it in
place of the sample content.

```bash
pnpm db start     # local stack, applies migrations
pnpm db load      # local data and database checks
```

Studio is at http://127.0.0.1:54323 while the stack runs.

## Where truth lives

Schema moves up: a migration here, proved on the local stack, then applied to production (a
self-hosted stack) with `pnpm db prod:migrate`. Content
lives in production and moves down: `pnpm db sync` copies it to this machine, never to git. There
is no hosted Supabase project in play: nothing here links to one.

- `pnpm db migration:new <name>` adds a migration; `pnpm db reset` replays every migration from
  zero, loads the local data, and runs the checks. CI runs the same checks with sample data. It
  wipes local accounts: sign in again, then `pnpm db role <email> admin`.
- `pnpm db types:gen` writes both `types.gen.ts` from the local database after a migration;
  `pnpm db types:check` says whether they match it, so a stale file is caught before CI.
- `pnpm db sync` copies production's content into the snapshot; `pnpm db load` puts it and the
  fixtures into a running local stack. Neither writes to production or to git.
- `pnpm db functions:check` type-checks the functions and runs their tests, and says when the
  local `deno` is not the version `ai.Dockerfile` and CI run. The functions and their secrets are
  documented in `supabase/functions/README.md`.
- `pnpm db ai:index` brings the AI library up to date against the local stack: new and changed
  passages are embedded, the rest skipped. `--source=<id>` limits it, `--force` re-embeds all.
  See `docs/Features/ai-library.md`.
- `pnpm db check` asserts against the running database that the browser roles can only read,
  that every table has a primary key and every foreign key has an index, that the policies hold for a stranger, a member and an admin (two accounts made and rolled back
  by the test), that the communities' rights are by role, that a provider's name is kept by the account's rules, that the change
  logs record an edit and a role change, that search ranks the
  whole book and the library's word half finds a passage by its subject, that publishing the
  shelves is all or nothing and the service role's alone, that the content holds (figures' alt
  text among it), that the AI allowances hold, that the Library's rules hold, and that two admins demoting each other at once leaves one (two sessions, two
  accounts made and removed). The checks are `scripts/sql/check-*.sql` and `scripts/check-admins.sh`.
  `pnpm db check search` runs one. CI and `load` run them all.
- `pnpm db ai:write <kind>` writes content ahead with Claude (verse notes, page accounts, search
  overviews, the Library's topics, descriptions and position drafts) from production's reads, and
  leaves SQL in `.written/<kind>/` for `pnpm db prod:run`; it writes no database.
- `pnpm db library:prepare`, `library:upload`, `library:backup` and `library:media` prepare
  catalog candidates, upload reviewed file copies, copy the library bucket to a directory, and
  host the recordings the Library only links to; each script's header says its flags.
- `pnpm db library:sweep [--local] [--dry]` removes the kept files that no resource and no
  edition of the Quran names any more; `--dry` only counts.
- `pnpm db quran:audio <dir>` uploads reciters' folders to the `quran-audio` bucket and leaves
  a reciters SQL file there for `prod:run`. `pnpm db quran:pdf <edition>` sets the Quran as a book
  (`english`, `english+arabic`, or `all`), a PDF for the reader's Book row and the Library's
  International shelf, from the local stack, or from production with `--prod`.
  `pnpm secrets run pnpm db quran:publish` rebuilds every edition from production's text, uploads
  and records them, refreshes the site and sweeps the replaced files.
- `.written/<kind>/` (gitignored) collects what `ai:write` and `quran:pdf` leave. Nothing clears it:
  once a kind's SQL has been run with `prod:run`, remove its folder (`rm -r .written/<kind>`), so
  a later run is not mistaken for one already applied.
- `pnpm db functions:serve` serves the functions on the local stack's runtime with the repository
  `.env`, less `PROD_*`. `pnpm db ai:serve` runs the ai service on its own for the chat, and
  `pnpm db notify:serve` the notify worker, which logs what it would send (`NOTIFY_DRY_RUN=disposable`).
- `pnpm db diff` and `pnpm db migration:up` are the Supabase CLI's own: `migration:up` applies
  the migrations the local database lacks without the reset that wipes its accounts.

## Production

The self-hosted production stack. Every `prod:` command reads
`PROD_DATABASE_URL` from its environment (`pnpm secrets run` gives it from 1Password) and touches nothing else, and stops before
connecting when that value is refused. The scripts that run third-party code on this machine
(`ai:index`, `ai:serve`, `functions:serve`) drop every `PROD_*` variable first. The offline
writer also drops them after mapping only the API credentials it needs, and scopes Deno to its
output folder and provider hosts.

| Command | Does |
| --- | --- |
| `pnpm db prod:status` | Lists production's applied migrations beside the repository's; changes nothing |
| `pnpm db prod:migrate` | Applies the migrations production lacks |
| `pnpm db prod:drift` | Fails when production's schema is not the migrations', the histories differ either way, or Storage lacks the library's policies; `--history` (CI's) fails only on a migration production lacks |
| `pnpm db prod:revert <version...>` | Marks abandoned migrations reverted in production's history, once their schema is gone |
| `pnpm db prod:fold <version>` | Records a baseline that replaced the migration history, once the folder holds that baseline alone |
| `pnpm db prod:run <file>` | Runs a content edit as one SQL file, in one transaction, logged in `content_changes` under your git email |
| `pnpm db prod:role <email> <role>` | Gives an account a role, by the email it signed in with, logged in `role_changes` under your git email |
| `pnpm db prod:revalidate` | Tells the site its cached reads are stale: POSTs to `$PROD_WEB_URL/revalidate` with `REVALIDATE_SECRET` from the root `.env` |
| `pnpm db restore:drill` | Restores the newest nightly dump from R2 into a throwaway container, checks it and Storage's copy, and removes it; reads only R2, under `pnpm secrets run` |
