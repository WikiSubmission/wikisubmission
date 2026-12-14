-- The notify worker says how each of its loops is doing: planning, sending, email and pruning,
-- each with when it last started, last succeeded and last failed. The health check counted failed
-- passes of every loop together, so a sending loop that kept working hid a planner that did not,
-- and the next hours went unplanned while the worker looked well. The worker keeps the loops in
-- its heartbeat row, so nothing more is written than before; the health answer, which anyone may
-- read, carries the loops' times and not the words of a failure.

alter table public.notification_worker add column loops jsonb not null default '{}';
comment on column public.notification_worker.loops is 'Each loop''s last start, success and failure (plan, deliver, mail, prune), as the worker last reported them.';

create or replace function public.job_health() returns jsonb
  language sql stable security definer set search_path = '' as $$
  with notify_ok as (
    select r.started_at from public.notification_runs r
    where r.ok order by r.started_at desc limit 1
  ),
  today as (select (now() at time zone 'UTC')::date as d),
  span as (
    select g::date as date,
      case when q.date is null then 'missing'
        when q.study is null then 'no_study'
        when jsonb_array_length(q.cards) < 6 then 'few_cards'
        else 'ready' end as state,
      q.edited_at is not null as edited
    from today
    cross join generate_series(today.d,
      greatest(today.d + 6, (select max(x.date) from public.quran_days x) + 1), interval '1 day') g
    left join public.quran_days q on q.date = g::date
  )
  select jsonb_build_object(
    'now', now(),
    'notify', jsonb_build_object(
      'seen_at', (select w.seen_at from public.notification_worker w where w.id = 'notify'),
      'dry_run', (select w.dry_run from public.notification_worker w where w.id = 'notify'),
      'senders', (select to_jsonb(w.senders) from public.notification_worker w where w.id = 'notify'),
      -- The loops' times alone: job_health answers anyone, and a failure's words can name a device.
      'loops', (select jsonb_object_agg(e.key, e.value - 'error')
        from public.notification_worker w, jsonb_each(w.loops) e where w.id = 'notify'),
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
      'today', (select d from today),
      'first_unready', (select min(s.date) from span s where s.state <> 'ready'),
      'week', (select jsonb_agg(jsonb_build_object('date', s.date, 'state', s.state,
          'edited', s.edited) order by s.date)
        from span s where s.date <= (select d from today) + 6),
      'last_ready', (select max(q.date) from public.quran_days q
        where q.study is not null and jsonb_array_length(q.cards) >= 6)))
$$;
