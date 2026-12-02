-- The day's words were written each night by the suggestions' run, which failed when today went
-- unwritten. Days are content now, written weeks ahead by `pnpm db ai:write today` and loaded with
-- prod:run, so nothing runs that could fail: job_health() answers instead how many of the fourteen
-- days from today (UTC) are written, and the last day written, and /health/jobs warns when fewer
-- than fourteen are, while there is still time to write more.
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
        where not r.ok order by r.started_at desc limit 1),
      'oldest_overdue_at', (select min(greatest(d.due_at, coalesce(d.next_attempt_at, d.due_at)))
        from public.notification_deliveries d
        where d.status = 'pending' and d.due_at <= now()
          and coalesce(d.next_attempt_at, d.due_at) <= now()),
      'missed_today', (select count(*) from public.notification_deliveries d
        where d.status = 'missed' and not d.test
          and d.due_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')),
    'index', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok,
        'documents_only', not r.ok and r.documents_failed > 0
          and r.documents_failed = jsonb_array_length(r.detail),
        'succeeded_at', (select max(g.finished_at) from public.ai_runs g
          where g.finished_at is not null and (g.ok or (g.documents_failed > 0
            and g.documents_failed = jsonb_array_length(g.detail)))))
      from public.ai_runs r
      where r.finished_at is not null and coalesce(r.error, '') not like 'interrupted:%'
      order by r.finished_at desc limit 1),
    'suggest', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok,
        'succeeded_at', (select max(g.finished_at) from public.quran_suggestion_runs g where g.ok))
      from public.quran_suggestion_runs r
      order by r.finished_at desc limit 1),
    'dump', (select jsonb_build_object('finished_at', b.finished_at, 'bytes', b.bytes)
      from public.backup_runs b
      order by b.finished_at desc limit 1),
    'offsite', jsonb_build_object('copied_at', (select max(b.copied_at) from public.backup_runs b)),
    'days', jsonb_build_object(
      'written_ahead', (select count(*) from public.quran_days d
        where d.date between (now() at time zone 'UTC')::date and (now() at time zone 'UTC')::date + 13),
      'last', (select max(d.date) from public.quran_days d)))
$$;
