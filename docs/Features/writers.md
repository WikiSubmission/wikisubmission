# Writers

What SubmissionAI writes on a schedule: a short window kept filled ahead by the ai service and
managed from the dashboard. Update this file in the same change that makes it stale.

## What it is

A writer owns one kind of content and keeps a window of it written. Its instructions are
`ai_prompts` rows over the code's defaults, edited with the other prompts. Its settings say how
far ahead it writes, what it may spend a UTC day and whether it runs. Every piece of work is a
job an admin can see, cancel while queued, or ask for again with a note for that job alone. The
Daily reading's days are the one writer today (`daily-reading.md`).

## Where it lives

- `packages/db/supabase/functions/ai/writers/runner.ts`: the loop, the schedule and the cap, with
  `runner_test.ts` and `today.ts`, the Daily reading's writer, beside it.
- `packages/db/supabase/functions/ai/write/today.ts`: how a day is written (`writeDay`) and saved
  (`saveDay`), shared with `pnpm db ai:write today`.
- `packages/db/supabase/functions/_shared/contract/prompts.ts`: the prompts (`today-passage`,
  `today-topic`, `today-rules`).
- Migrations: `packages/db/supabase/migrations/20261123210000_writers.sql` (the tables and the
  admin's functions `writer_overview`, `request_writer_job`, `cancel_writer_job`,
  `save_writer_settings`), `packages/db/supabase/migrations/20261123220000_writer_runner.sql`
  (`queue_writer_jobs`), `packages/db/supabase/migrations/20261124204958_daily_cards.sql` (the
  claim's reservation, `finish_writer_job`),
  `packages/db/supabase/migrations/20261125231117_writer_claim_order.sql` (`claim_writer_job`) and
  `packages/db/supabase/migrations/20261203174336_writer_day_claim.sql` (`write_quran_day`).
- `packages/db/scripts/sql/check-writers.sql`: the database check.
- `apps/web/app/dashboard/admin/writers/`: the dashboard's page.

## How it works

The ai service runs the writers beside its answers, on the plain Deno host only. `AI_WRITERS=off`
keeps them off, and `pnpm db ai:serve` sets it unless given `AI_WRITERS=on`. Every minute the
service runs the queued jobs one at a time. Every hour, before them, it queues each enabled
writer's missing targets with `queue_writer_jobs`, which skips a target that has a live job (the
`writer_jobs_live` index), so instances queueing at once never duplicate one.

Each writer names its `bound`, the most one job may cost (the Daily reading's `DAY_BOUND`). A
writer whose bound no longer fits its `daily_dollars`, beside what its jobs begun this UTC day
have spent or still hold, takes no job, and its queued jobs say so in their detail.
`claim_writer_job(bounds, scheduled)` takes the oldest job the service may run, requests first,
and among jobs of one age the earliest target, skipping locked rows. A writer turned off runs
only what an admin asked for. The claim checks the cap again in the database and holds the bound
on the job (`reserved_usd`) in the same transaction, under an advisory lock, so two instances
never spend the same remaining dollars. A job left running past 30 minutes is failed by the next
claim, its hold released, and the schedule queues its target again. A job saves its target only
while it still holds the claim: the runner passes the job to `write_quran_day`, which refuses
unless that job is still running for the date, checked under the job's row lock in the write's
own transaction, so a job failed as left running never writes over the day a newer job holds.

A job ends `done` or `failed` through `finish_writer_job`, which settles the hold as `cost_usd`
with a `detail` saying what was written and what was dropped, or why not. A finish that comes
after its job was failed as left running keeps the cost and leaves the outcome. A scheduled job
never writes over what a person edited. A requested one does, its note appended to the prompt as
"This time, also: ...", and clears the edit. The code's checks decide what is kept, whatever the
prompt says.

On SIGTERM the runner claims no more jobs and the service waits up to 110 seconds for the job in
hand to finish and settle (`ai.md`, Deadlines and stopping).

A writer is a name, a `bound`, `missing(ahead, today)` (the targets of its window not written)
and `run(job, tally, today)`. To add one: its prompts in `AI_PROMPTS`, its writer in
`ai/writers/`, a database function that writes a target in one transaction, its name admitted by
`request_writer_job` and `save_writer_settings`, and its place on the dashboard.

## What it stores

- `writer_settings`: configuration, a row a writer (`enabled`, `ahead`, `daily_dollars`), logged
  in `content_changes`. A writer without a row runs on true, 7 and $3.
- `writer_jobs`: runtime, a row a job (`target`, `reason` schedule or request, `note`, `status`,
  `cost_usd`, `reserved_usd` while it runs, `detail`, the times). Never copied from production.

## What it touches

The ai service and its Anthropic key, whose spend limit the writers share with the live answers;
`ai_prompts`; the content each writer writes (`quran_days` for the Daily reading, logged as
`ai writer today`).

## Decisions

None yet.
