-- The nightly dump records itself, so an outside monitor sees a backup that stopped (the October
-- 28 prelaunch review, item 5). `ws-dump` (deployment/coolify/scheduled/dump.sh) adds a row as
-- supabase_admin once a dump is whole on disk; a failed dump adds none, so its absence is the
-- alarm. `job_health()` gains `backup`: the newest dump's time and size, nothing else.
create table public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  finished_at timestamptz not null default now(),
  name text not null,
  bytes bigint not null check (bytes >= 0)
);
comment on table public.backup_runs is 'A nightly dump that finished whole: its file and size. /health/jobs reads the newest through job_health().';
create index backup_runs_finished on public.backup_runs (finished_at desc);

alter table public.backup_runs enable row level security;
-- The schema's defaults grant every new table to the browser's roles; nobody but the dump writes
-- it and nobody reads it directly.
revoke all on public.backup_runs from anon, authenticated;

create or replace function public.job_health() returns jsonb
  language sql stable security definer set search_path = '' as $$
  with notify_ok as (
    select r.started_at from public.notification_runs r
    where r.ok order by r.started_at desc limit 1
  )
  select jsonb_build_object(
    'now', now(),
    'notify', jsonb_build_object(
      'seen_at', (select w.seen_at from public.notification_worker w where w.id = 'notify'),
      'failed_in_a_row', (select count(*) from public.notification_runs r
        where not r.ok and r.started_at > coalesce((select started_at from notify_ok), '-infinity')),
      'last_failed_at', (select r.finished_at from public.notification_runs r
        where not r.ok order by r.started_at desc limit 1)),
    'index', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok,
        'documents_only', not r.ok and r.documents_failed > 0
          and r.documents_failed = jsonb_array_length(r.detail))
      from public.ai_runs r
      where r.finished_at is not null and coalesce(r.error, '') not like 'interrupted:%'
      order by r.finished_at desc limit 1),
    'suggest', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok)
      from public.quran_suggestion_runs r
      order by r.finished_at desc limit 1),
    'backup', (select jsonb_build_object('finished_at', b.finished_at, 'bytes', b.bytes)
      from public.backup_runs b
      order by b.finished_at desc limit 1))
$$;
