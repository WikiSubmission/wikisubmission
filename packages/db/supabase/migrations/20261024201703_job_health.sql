-- The scheduled work's state for an outside monitor (the October 24 audit, item 4): the web's
-- /health/jobs reads this as anon and answers 503 when a job is stale or failing. The run tables
-- stay a developer's; this returns times, verdicts and counts, never a run's error or detail.
--
-- notify: when the worker last checked in (each minute), and how many passes have failed since
--   the last that did not. A quiet pass records nothing, so the check-in is what says it is alive.
-- index: the newest finished run of the AI library indexer, an interrupted one aside (a deploy
--   stops a run and the next takes it up), and whether its failures were single documents only.
-- suggest: the newest run of the Quran's suggestions.
create function public.job_health() returns jsonb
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
      order by r.finished_at desc limit 1))
$$;
comment on function public.job_health() is
  'The scheduled work''s state for /health/jobs: times, verdicts and counts, never an error''s words.';

revoke all on function public.job_health() from public;
grant execute on function public.job_health() to anon, authenticated, service_role;
