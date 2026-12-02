-- An index run is recorded as it starts, not only as it ends: its row has no finish time while it
-- runs, so the dashboard shows a run in progress, a run that begins while one is going exits
-- rather than embedding the same documents twice (nothing but the deadline kept two apart), and
-- a run the host killed without a word is marked so by the next. A run also says how many
-- approved positions it embedded for the positions search.
alter table public.ai_runs alter column finished_at drop not null;
alter table public.ai_runs alter column finished_at drop default;
alter table public.ai_runs add column positions_embedded integer not null default 0;
comment on column public.ai_runs.finished_at is 'When the run ended; null while it runs.';
comment on column public.ai_runs.positions_embedded is 'Approved positions whose statement was embedded for the positions search, new or changed since the last run.';
create index ai_runs_started on public.ai_runs (started_at desc);
