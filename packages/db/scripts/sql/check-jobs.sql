-- Fails (raises) when job_health(), which /health/jobs reads, stops telling the scheduled work's
-- state or says more than it should: anon calls it and still reads none of the run tables; it
-- counts notify's failed passes since the last good one, takes the newest index run but an
-- interrupted one, marks one that failed on single documents only, and carries no run's error.
-- It tells a worker that runs and falls behind (since when the oldest due delivery has waited, how
-- many went unsent today) and a job that runs and fails (when the index and the suggestions last
-- succeeded).
-- It names the first date from today (UTC) on which the Daily is not ready (missing, without a
-- study, or with fewer than six cards) and the state of today and the six days after it, each
-- saying whether a person edited it.
-- The copy to R2 is stamped on its dump by record_offsite_copy, which only the service key calls
-- and which refuses a dump it does not know.
-- Its own rows only; everything is rolled back.
begin;
do $$
declare
  h jsonb;
  refused boolean;
  t text;
  device uuid;
  missed integer;
  today constant date := (now() at time zone 'UTC')::date;
  study constant jsonb := jsonb_build_object('paragraphs', jsonb_build_array(
    'The opening sura praises God and asks for His guidance on the straight path.',
    'It is recited in every unit of the Contact Prayers, so a reader says it many times a day.'),
    'quotes', '[]'::jsonb);
  cards constant jsonb := (select jsonb_agg(jsonb_build_object(
      'front', format('What does the opening sura ask in part %s?', n),
      'back', 'It asks God to guide the reader on the straight path.',
      'verses', jsonb_build_array('1:' || n), 'deeper', '[]'::jsonb))
    from generate_series(1, 6) n);
begin
  missed := (public.job_health() #>> '{notify,missed_today}')::integer;
  insert into public.notification_devices (kind, address, label, secret_hash, environment)
    values ('apns', 'apns-token-for-the-jobs-check', 'iPhone', '\x00', 'production')
    returning id into device;
  -- Due long ago and still waiting; one older whose retry is yet to come is not overdue. Unsent
  -- today, once: a test and yesterday's are not today's.
  insert into public.notification_deliveries (device_id, stream, key, due_at, expires_at, status, next_attempt_at, test) values
    (device, 'prayer.noon', 'check:overdue', '2000-01-01', now() + interval '1 hour', 'pending', null, false),
    (device, 'prayer.noon', 'check:retrying', '1999-01-01', now() + interval '1 hour', 'pending', now() + interval '1 minute', false),
    (device, 'prayer.noon', 'check:missed', now(), now(), 'missed', null, false),
    (device, 'check', 'check:missed-test', now(), now(), 'missed', null, true),
    (device, 'prayer.noon', 'check:missed-yesterday', now() - interval '1 day', now(), 'missed', null, false);
  insert into public.notification_worker (id, started_at, seen_at) values ('notify', now() - interval '1 hour', now())
    on conflict (id) do update set seen_at = excluded.seen_at;
  insert into public.notification_runs (started_at, finished_at, ok, error) values
    (now() + interval '1 second', now() + interval '1 second', true, null),
    (now() + interval '2 seconds', now() + interval '2 seconds', false, 'check: private words'),
    (now() + interval '3 seconds', now() + interval '3 seconds', false, 'check: private words');
  insert into public.ai_runs (started_at, finished_at, ok, documents_failed, detail, error) values
    (now() + interval '1 minute', now() + interval '2 minutes', false, 1, '["check: a document"]', '1 failed'),
    (now() + interval '3 minutes', now() + interval '4 minutes', false, 0, '[]', 'interrupted: the host stopped the run');
  insert into public.quran_suggestion_runs (started_at, finished_at, ok, error) values
    (now() + interval '1 minute', now() + interval '90 seconds', true, null),
    (now() + interval '1 minute', now() + interval '2 minutes', false, 'check: private words');
  insert into public.backup_runs (name, bytes) values ('postgres-check.dump', 4242);
  -- The week from today: two days ready, one without a study, one with its study and no cards
  -- that a person edited, one missing, then two ready; the first not ready is the third.
  delete from public.quran_days where date between today and today + 7;
  insert into public.quran_days (date, theme, verse_id, reminder, model, prompt_version, study, cards,
      edited_at)
    select today + n, 'Check day', '1:1', repeat('A plain reminder. ', 4), 'check', 'check',
      case when n <> 2 then study end, case when n not in (2, 3) then cards else '[]'::jsonb end,
      case when n = 3 then now() end
    from generate_series(0, 6) n where n <> 4;

  execute 'set local role anon';
  h := public.job_health();
  foreach t in array array['notification_runs', 'notification_worker', 'ai_runs', 'quran_suggestion_runs'] loop
    refused := false;
    begin
      execute format('select 1 from public.%I limit 1', t);
    exception when insufficient_privilege then refused := true;
    end;
    if not refused then raise exception 'anon read %', t; end if;
  end loop;
  -- The browser's roles cannot stamp a copy; the service key can, and only a dump it knows.
  foreach t in array array['anon', 'authenticated'] loop
    execute format('set local role %I', t);
    refused := false;
    begin
      perform public.record_offsite_copy('postgres-check.dump', 4242);
    exception when insufficient_privilege then refused := true;
    end;
    if not refused then raise exception '% stamped a copy to R2', t; end if;
    execute 'reset role';
  end loop;
  execute 'set local role service_role';
  perform public.record_offsite_copy('postgres-check.dump', 4242);
  refused := false;
  begin
    perform public.record_offsite_copy('postgres-check.dump', 1);
  exception when raise_exception then refused := true;
  end;
  if not refused then raise exception 'a copy of a size no dump has was stamped'; end if;
  execute 'reset role';
  if (public.job_health() #>> '{offsite,copied_at}')::timestamptz <> now() then
    raise exception 'the copy to R2 was not read: %', public.job_health() -> 'offsite';
  end if;

  if (h #>> '{notify,seen_at}')::timestamptz <> now() then raise exception 'notify''s check-in was not read'; end if;
  if (h #>> '{notify,failed_in_a_row}')::integer <> 2 then
    raise exception 'notify counted % failed passes since the last good one, not 2', h #>> '{notify,failed_in_a_row}';
  end if;
  if (h #>> '{index,finished_at}')::timestamptz <> now() + interval '2 minutes'
    or (h #>> '{index,documents_only}')::boolean is not true then
    raise exception 'the index''s summary is %', h -> 'index';
  end if;
  if (h #>> '{suggest,ok}')::boolean is not false then raise exception 'the suggestions'' failure was not read'; end if;
  if (h #>> '{suggest,succeeded_at}')::timestamptz <> now() + interval '90 seconds'
    or (h #>> '{index,succeeded_at}')::timestamptz <> now() + interval '2 minutes' then
    raise exception 'the last runs that succeeded are % and %', h #>> '{suggest,succeeded_at}', h #>> '{index,succeeded_at}';
  end if;
  if (h #>> '{notify,oldest_overdue_at}')::timestamptz <> '2000-01-01'::timestamptz then
    raise exception 'the oldest overdue delivery is %', h #>> '{notify,oldest_overdue_at}';
  end if;
  if (h #>> '{notify,missed_today}')::integer <> missed + 1 then
    raise exception 'today''s unsent deliveries went from % to %, not up by one', missed, h #>> '{notify,missed_today}';
  end if;
  if (h #>> '{days,today}')::date <> today or (h #>> '{days,first_unready}')::date <> today + 2
    or (h #>> '{days,last_ready}')::date <> today + 6
    or (select string_agg(w->>'state', ' ' order by w->>'date') from jsonb_array_elements(h #> '{days,week}') w)
      <> 'ready ready no_study few_cards missing ready ready'
    or (select string_agg(w->>'edited', ' ' order by w->>'date') from jsonb_array_elements(h #> '{days,week}') w)
      <> 'false false false true false false false' then
    raise exception 'the days ahead read as %', h -> 'days';
  end if;
  -- Today missing is the first not ready; with every day ready, the day after the last.
  delete from public.quran_days where date = today;
  if (public.job_health() #>> '{days,first_unready}')::date <> today then
    raise exception 'today missing read as %', public.job_health() -> 'days';
  end if;
  insert into public.quran_days (date, theme, verse_id, reminder, model, prompt_version, study, cards)
    select today + n, 'Check day', '1:1', repeat('A plain reminder. ', 4), 'check', 'check', study, cards
    from generate_series(0, 7) n
  on conflict (date) do update set study = excluded.study, cards = excluded.cards;
  delete from public.quran_days where date > today + 7;
  if (public.job_health() #>> '{days,first_unready}')::date <> today + 8 then
    raise exception 'a week ready read as %', public.job_health() -> 'days';
  end if;
  if h::text like '%check:%' then raise exception 'the summary carries a run''s words'; end if;

  -- Each notify loop's times, never the words of its failure.
  insert into public.notification_worker (id, started_at, loops) values ('notify', now(),
    '{"plan": {"started_at": "2026-12-14T10:00:00Z", "succeeded_at": null, "failed_at": "2026-12-14T10:00:01Z", "error": "check: a device"}}')
  on conflict (id) do update set loops = excluded.loops;
  h := public.job_health();
  if h #>> '{notify,loops,plan,failed_at}' is null then raise exception 'job_health did not tell the planner''s failure'; end if;
  if h::text like '%check: a device%' then raise exception 'job_health carries a loop''s error'; end if;

  raise notice 'anon reads the scheduled work''s state, and only that';
end $$;
rollback;
