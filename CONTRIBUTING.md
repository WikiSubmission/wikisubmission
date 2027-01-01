# Contributing

## Before you start

```bash
nvm use
pnpm install --frozen-lockfile
cp .env.example .env
pnpm bootstrap
```

Follow the [local setup guide](README.md#start) for Docker and the sample database. From a fork,
create a branch from `main` and open a pull request. Describe the problem, the change, and the
checks you ran. Open an issue first for proposals that change a public interface or add a service.

## While you work

- Change the thing in the one place it is defined. A row shape lives in `packages/db`, a visual
  value in `packages/tokens/tokens.json`, a primitive in `packages/ui`, a link in `packages/site`.
  If you find yourself copying, you are in the wrong file.
- Never edit a generated file: `types.gen.ts` (in `packages/db/src` and beside the functions),
  `generated/tokens.css`, `Tokens.swift`, `covers.gen.ts`. Run the generator and commit its output.
- A schema change is a migration plus `pnpm db types:gen`. Never a change made in Studio.
- Update the feature document in `docs/Features` in the same commit that makes it stale.
- Comments say why, not what.

## Naming and boundaries

Both apps are public, so a table, column, RPC or wire value a shipped build reads is not internal
(`AGENTS.md`, Project stage). Internal renames update every caller in one change; retired names
are removed once unused. Keep the content and development data unless the change needs to remove it.

- TypeScript files and folders use lowercase names separated by hyphens. React components and
  types use PascalCase; functions and local values use camelCase; fixed constants use UPPER_CASE.
- Name a module for the work it owns: `auth`, `admission`, `validation`, `subject-check`. Avoid
  `utils`, `helpers`, and catch-all modules. A small file is useful when it owns a separate job,
  not merely because a large file has reached a line count.
- `index.ts` is a package export or a service entry. Keep request handling and domain work in
  named modules so tests and cron runners import the work without starting a server.
- Shared wire values and validation live in the database package's contract. Stored row types
  come from generated types; derive selected shapes with `Pick` rather than restating columns.
- SQL uses lowercase snake_case. Tables name their records; relationships name both sides.
  Columns use `id`, `<record>_id`, and `<event>_at` consistently. Natural keys keep their domain
  names. Index names identify the table and columns and end in `_idx`; constraints name the rule.
  Every table has a primary key, row security, and explicit grants. Every foreign key has a
  supporting index; `pnpm db check schema` checks the keys and indexes.
- Environment settings have one owner. Define application variables in `.env.example`,
  and read them at the app or service boundary. Pass settings into reusable code.
  Database-managed settings do not also get environment overrides.
- Node tests sit beside the code as `*.test.ts` (plain JavaScript tools use `*.test.mjs`).
  Deno tests use `*_test.ts`; database checks live in `packages/db/scripts/sql`.

## Before you commit

```bash
pnpm check              # lint, design rules, generated tokens, typecheck, unit tests. Required.
pnpm db functions:check # when anything under packages/db/supabase/functions changed, its types included
pnpm db reset           # when schema, database scripts, or generated types change
pnpm build && pnpm smoke # only when you touched the web app's routes or data
```

The pre-push hook runs `pnpm check` and checks the Deno functions when their files change. Where
`gitleaks` is installed it first scans the commits being pushed for a secret, as CI does after the
push. CI runs the database and web checks against local sample data for changes that affect them. `pnpm db reset`
recreates the local database, so coordinate with anyone sharing the stack before you run it.

Use conventional commit messages in American English, with a lowercase subject of up to 72
characters. The scope names a workspace or one of the areas listed in `scripts/commit-msg.mjs`.
For example, `fix(ui): distribute justified word spacing evenly`. Add context in the body.

## Licensing your contribution

The code here is under the GNU AGPL v3. `LICENSING.md` says why, and what the scripture and the
artwork carry instead.

By opening a pull request you agree to two things:

1. Your contribution is yours to give, and you license it to WikiSubmission and to everyone else
   under the AGPL v3, the same license as the rest of the code.
2. You grant WikiSubmission a perpetual, irrevocable, worldwide right to license your
   contribution under other terms as well, including terms that are not open source.

The second grant lets WikiSubmission distribute the iOS app through the App Store under its
terms. You keep your copyright and may license your work elsewhere. The public can use your
contribution under the AGPL.

If you would rather not give that grant, say so in the pull request. We will take the change as a
description of the problem and write it ourselves, and you will be credited for finding it.

## What needs a conversation first

- A new package, a new service, or a new dependency in a package that has none.
- A new pattern on screen. Read `docs/Rules/design-system.md` and
  `docs/Rules/tried-and-retired.md` first; the answer is often there.
- Anything that touches accounts, roles, or the production database.
