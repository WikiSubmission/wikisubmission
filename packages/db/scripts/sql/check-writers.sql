-- Fails (raises) when the writers stop answering to admins alone: an admin sets a writer, queues a
-- target with a note, sees it, queues it again (one live job a target), cancels it; the service
-- claims the oldest request first, jobs of one age by target, only of the writers it names and a
-- scheduled job only of a writer on its schedule, fails a job left running, and queues the schedule's targets past the
-- live ones; a claim reserves the most its job may cost, so two claims never spend the same
-- dollars, and a finish settles it; a day is written with its cards in one call, a day a person
-- edited kept unless the call forces it, and saved by a job only while it holds the claim; a day's study and cards hold their shape; a member does
-- none of it, and no browser role reads the jobs or calls the service's functions. Rolled back.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000c01', 'writer-admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000c02', 'writer-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000c01';
-- The claims below see only this check's jobs: anything else is cleared, and the lock holds off
-- another run of this check, or a local ai service, from queuing or claiming until the rollback.
lock table public.writer_jobs in exclusive mode;
delete from public.writer_jobs;

do $$
declare
  admin_id constant uuid := '00000000-0000-4000-8000-000000000c01';
  member constant uuid := '00000000-0000-4000-8000-000000000c02';
  a uuid;
  b uuid;
  o jsonb;
  job public.writer_jobs;
  refused boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform public.save_writer_settings('today', true, 10, 4.5);
  a := public.request_writer_job('today', '2026-12-01', 'Harder cards.');
  b := public.request_writer_job('today', '2026-12-01', 'Easier cards.');
  if a <> b then raise exception 'a target took two live jobs'; end if;
  o := public.writer_overview('today');
  if (o->'settings'->>'ahead')::integer <> 10 or jsonb_array_length(o->'jobs') <> 1
    or o->'jobs'->0->>'note' <> 'Easier cards.' then
    raise exception 'the overview came back as %', o;
  end if;
  perform public.request_writer_job('today', '2026-12-02', '');
  refused := false;
  begin
    perform public.request_writer_job('today', 'tomorrow', '');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a target that is not a date was queued'; end if;
  refused := false;
  begin
    perform 1 from public.writer_jobs limit 1;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'an admin read the jobs table directly'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
  refused := false;
  begin
    perform public.request_writer_job('today', '2026-12-03', '');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member queued a writer''s job'; end if;
  refused := false;
  begin
    perform public.writer_overview('today');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member read a writer'; end if;

  refused := false;
  begin
    perform public.claim_writer_job('{"today": 0.5}', array['today']);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member claimed a writer''s job'; end if;

  execute 'reset role';
  if public.queue_writer_jobs('today', array['2026-12-01', '2026-12-04', '2026-12-05']) <> 2 then
    raise exception 'the schedule queued a target that had a live job';
  end if;
  if public.queue_writer_jobs('today', array['2026-12-04']) <> 0 then
    raise exception 'the schedule queued a target twice';
  end if;
  -- One transaction gives every job the same created_at, which would leave "oldest" to where the
  -- rows fall on disk; each job is made as old as its target, so the order is the fixture's own.
  update public.writer_jobs set created_at = now() - interval '1 day' + (target::date - date '2026-12-01') * interval '1 minute';
  job := public.claim_writer_job('{"other": 0.5}', array['other']);
  if job.id is not null then raise exception 'the service claimed a job of a writer it did not name'; end if;
  job := public.claim_writer_job('{"today": 0.5}', array['today']);
  if job.target <> '2026-12-01' or job.status <> 'running' or job.started_at is null then
    raise exception 'the service claimed % first, not the oldest request', job.target;
  end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform public.cancel_writer_job(job.id);
  execute 'reset role';
  if (select status from public.writer_jobs where id = job.id) <> 'running' then
    raise exception 'a running job was cancelled';
  end if;

  -- A writer off or past its dollars: the requests alone, then nothing.
  job := public.claim_writer_job('{"today": 0.5}', '{}');
  if job.target <> '2026-12-02' or job.reason <> 'request' then
    raise exception 'a writer off ran % (%), not its request', job.target, job.reason;
  end if;
  job := public.claim_writer_job('{"today": 0.5}', '{}');
  if job.id is not null then raise exception 'a writer off ran its schedule (%)', job.target; end if;
  update public.writer_jobs set started_at = now() - interval '2 hours' where target = '2026-12-01';
  job := public.claim_writer_job('{"today": 0.5}', array['today']);
  if job.target <> '2026-12-04' then raise exception 'the schedule ran % next, not the oldest', job.target; end if;
  if (select status from public.writer_jobs where target = '2026-12-01') <> 'failed' then
    raise exception 'a job left running was not failed';
  end if;
  if public.queue_writer_jobs('today', array['2026-12-01']) <> 1 then
    raise exception 'a target whose job failed was not queued again';
  end if;

  raise notice 'writers answer to admins alone: settings kept, one live job a target, requests claimed first, a running job left to finish, a writer off runs requests alone, a job left running failed';
end
$$;

-- A writer's daily dollars, reserved at the claim: a claim holds its job's bound against what the
-- writer has spent or holds this UTC day, so a second claim cannot spend the same dollars; the
-- finish settles the hold with what was spent, a failed job releases it, and one left running
-- releases it when it is failed. A late finish of such a job keeps its cost but not its outcome.
do $$
declare
  a public.writer_jobs;
  b public.writer_jobs;
  c public.writer_jobs;
  refused boolean;
begin
  delete from public.writer_jobs;
  insert into public.writer_settings (writer, enabled, ahead, daily_dollars) values ('today', true, 7, 1)
    on conflict (writer) do update set daily_dollars = 1;
  -- Queued in one call, the three share a created_at, and stored latest first: the claim takes
  -- them by target all the same, never in the order they lie on disk.
  perform public.queue_writer_jobs('today', array['2099-02-03', '2099-02-02', '2099-02-01']);

  a := public.claim_writer_job('{"today": 0.6}', array['today']);
  if a.target <> '2099-02-01' or a.reserved_usd <> 0.6 then
    raise exception 'the first claim took % holding %', a.target, a.reserved_usd;
  end if;
  b := public.claim_writer_job('{"today": 0.6}', array['today']);
  if b.id is not null then raise exception 'two claims spent the same remaining dollars (% and %)', a.target, b.target; end if;

  if not public.finish_writer_job(a.id, 'done', 'Wrote it.', 0.25) then raise exception 'a running job did not finish'; end if;
  select * into a from public.writer_jobs where id = a.id;
  if a.status <> 'done' or a.cost_usd <> 0.25 or a.reserved_usd <> 0 or a.finished_at is null then
    raise exception 'a finish left % costing % and holding %', a.status, a.cost_usd, a.reserved_usd;
  end if;
  b := public.claim_writer_job('{"today": 0.6}', array['today']);
  if b.target <> '2099-02-02' then raise exception 'the settled dollars were not free for the next job'; end if;
  c := public.claim_writer_job('{"today": 0.6}', array['today']);
  if c.id is not null then raise exception 'a claim spent dollars a running job holds'; end if;
  perform public.finish_writer_job(b.id, 'failed', 'Claude answered 500.', 0.1);
  if (select reserved_usd from public.writer_jobs where id = b.id) <> 0 then raise exception 'a failed job kept its hold'; end if;
  c := public.claim_writer_job('{"today": 0.6}', array['today']);
  if c.target <> '2099-02-03' then raise exception 'a failed job''s hold was not released'; end if;

  update public.writer_jobs set started_at = now() - interval '2 hours' where id = c.id;
  if (public.claim_writer_job('{"today": 0.6}', array['today'])).id is not null then
    raise exception 'a claim found a job with nothing queued';
  end if;
  select * into c from public.writer_jobs where id = c.id;
  if c.status <> 'failed' or c.reserved_usd <> 0 then raise exception 'a job left running kept % holding %', c.status, c.reserved_usd; end if;
  if public.finish_writer_job(c.id, 'done', 'Wrote it late.', 0.2) then raise exception 'a job failed as left running finished'; end if;
  select * into c from public.writer_jobs where id = c.id;
  if c.status <> 'failed' or c.cost_usd <> 0.2 then raise exception 'a late finish left % costing %', c.status, c.cost_usd; end if;

  refused := false;
  begin
    perform public.finish_writer_job(c.id, 'queued', '', 0);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a job finished as queued'; end if;
  refused := false;
  begin
    perform public.claim_writer_job('{"today": -1}', array['today']);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a claim took a bound below zero'; end if;
  execute 'set local role authenticated';
  refused := false;
  begin
    perform public.finish_writer_job(c.id, 'done', '', 0);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser role finished a writer''s job'; end if;
  execute 'reset role';
  raise notice 'a claim reserves its bound: two claims never spend the same dollars, a finish settles, a failure or a job left running releases';
end
$$;

-- A day of Today, written with its cards in one call: a day a person edited kept unless forced,
-- and forcing clears the edit; a day without six good cards refused.
delete from public.quran_days where date = '2099-01-05';
do $$
declare
  cards_ constant jsonb := (select jsonb_agg(jsonb_build_object(
      'front', format('What does the opening sura ask in part %s?', n),
      'back', 'It asks God to guide the reader on the straight path.',
      'verses', jsonb_build_array('1:' || n),
      'deeper', case when n = 1 then jsonb_build_array(jsonb_build_object(
        'front', 'Where else is the straight path named?',
        'back', 'Abraham''s religion is called the straight path in another sura.',
        'verses', jsonb_build_array('6:161'))) else '[]'::jsonb end) order by n)
    from generate_series(1, 6) n);
  day_ jsonb := jsonb_build_object('date', '2099-01-05', 'kind', 'passage', 'theme', 'Check written day',
    'cover_chapter', 1, 'passage_from', '1:1', 'passage_to', '1:7', 'verse_id', '1:1',
    'heading', 'God is merciful', 'reminder', 'God is the Most Gracious, the Most Merciful. Pray on time today.',
    'study', jsonb_build_object('paragraphs', jsonb_build_array(
        'The opening sura praises God and asks for His guidance on the straight path.',
        'It is recited in every unit of the Contact Prayers, so a reader says it many times a day.'),
      'quotes', jsonb_build_array(jsonb_build_object('key', '1:1', 'text', 'In the name of GOD', 'after', 0))),
    'cards', cards_);
  d public.quran_days;
  bad jsonb;
  refused boolean;
begin
  if public.write_quran_day(day_, 'check', 'check-1') <> 'written' then raise exception 'a new day was not written'; end if;
  select * into d from public.quran_days where date = '2099-01-05';
  if d.cards <> cards_ or d.study is null or d.prompt_version <> 'check-1' then
    raise exception 'the day was written as % cards', jsonb_array_length(d.cards);
  end if;
  update public.quran_days set theme = 'Edited by a person', edited_at = now() where date = '2099-01-05';
  if public.write_quran_day(day_ || '{"theme": "Written again"}', 'check', 'check-2') <> 'kept'
    or (select theme from public.quran_days where date = '2099-01-05') <> 'Edited by a person' then
    raise exception 'the schedule wrote over a day a person edited';
  end if;
  if public.write_quran_day(day_ || '{"theme": "Written again"}', 'check', 'check-2', true) <> 'written' then
    raise exception 'a forced write was refused';
  end if;
  select * into d from public.quran_days where date = '2099-01-05';
  if d.theme <> 'Written again' or d.edited_at is not null or d.prompt_version <> 'check-2' then
    raise exception 'a forced write left % (edited %)', d.theme, d.edited_at;
  end if;
  foreach bad in array array[day_ - 'cards', day_ || '{"cards": []}', jsonb_set(day_, '{cards}', cards_ - 0)] loop
    refused := false;
    begin
      perform public.write_quran_day(bad, 'check', 'check-3', true);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'a day was written with % cards', jsonb_array_length(coalesce(bad->'cards', '[]')); end if;
  end loop;
  refused := false;
  begin
    perform public.write_quran_day(day_ || '{"theme": "x"}', 'check', 'check-3', true);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a day the table refuses was written'; end if;

  execute 'set local role authenticated';
  refused := false;
  begin
    perform public.write_quran_day(day_, 'check', 'check', true);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser role wrote a day'; end if;
  refused := false;
  begin
    perform public.queue_writer_jobs('today', array['2099-01-05']);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser role queued a writer''s job'; end if;
  execute 'reset role';
  raise notice 'a day is written with its cards in one call, an edited day kept unless forced, a day without cards refused';
end
$$;

-- A job saves its day only while it holds the claim: a live claim saves; a job for another date,
-- a job failed as left running, the same job once a newer one holds its date, and a finished job
-- are each refused, and the day stays as the holder wrote it.
delete from public.quran_days where date = '2099-01-08';
do $$
declare
  cards_ constant jsonb := (select jsonb_agg(jsonb_build_object(
      'front', format('What does the opening sura ask in part %s?', n),
      'back', 'It asks God to guide the reader on the straight path.',
      'verses', jsonb_build_array('1:' || n),
      'deeper', case when n = 1 then jsonb_build_array(jsonb_build_object(
        'front', 'Where else is the straight path named?',
        'back', 'Abraham''s religion is called the straight path in another sura.',
        'verses', jsonb_build_array('6:161'))) else '[]'::jsonb end) order by n)
    from generate_series(1, 6) n);
  day_ constant jsonb := jsonb_build_object('date', '2099-01-08', 'kind', 'passage', 'theme', 'Check claimed day',
    'cover_chapter', 1, 'passage_from', '1:1', 'passage_to', '1:7', 'verse_id', '1:1',
    'heading', 'God is merciful', 'reminder', 'God is the Most Gracious, the Most Merciful. Pray on time today.',
    'study', jsonb_build_object('paragraphs', jsonb_build_array(
        'The opening sura praises God and asks for His guidance on the straight path.',
        'It is recited in every unit of the Contact Prayers, so a reader says it many times a day.'),
      'quotes', jsonb_build_array(jsonb_build_object('key', '1:1', 'text', 'In the name of GOD', 'after', 0))),
    'cards', cards_);
  a public.writer_jobs;
  b public.writer_jobs;
  c public.writer_jobs;
  refused boolean;
begin
  delete from public.writer_jobs;
  insert into public.writer_settings (writer, enabled, ahead, daily_dollars) values ('today', true, 7, 100)
    on conflict (writer) do update set daily_dollars = 100;
  perform public.queue_writer_jobs('today', array['2099-01-08']);
  a := public.claim_writer_job('{"today": 0.5}', array['today']);
  if a.target <> '2099-01-08' then raise exception 'the check claimed % for its day', a.target; end if;
  if public.write_quran_day(day_ || '{"theme": "Written by the first job"}', 'check', 'check-1', false, a.id) <> 'written' then
    raise exception 'a job holding its claim did not write its day';
  end if;

  perform public.queue_writer_jobs('today', array['2099-01-09']);
  b := public.claim_writer_job('{"today": 0.5}', array['today']);
  refused := false;
  begin
    perform public.write_quran_day(day_ || '{"theme": "Written by another date''s job"}', 'check', 'check-2', true, b.id);
  exception when object_not_in_prerequisite_state then refused := true;
  end;
  if not refused then raise exception 'a job wrote a day it was not claimed for'; end if;

  update public.writer_jobs set started_at = now() - interval '2 hours' where id = a.id;
  if (public.claim_writer_job('{"today": 0.5}', array['today'])).id is not null then
    raise exception 'a claim found a job with nothing queued';
  end if;
  if (select status from public.writer_jobs where id = a.id) <> 'failed' then raise exception 'a job left running was not failed'; end if;
  refused := false;
  begin
    perform public.write_quran_day(day_ || '{"theme": "Written late"}', 'check', 'check-3', true, a.id);
  exception when object_not_in_prerequisite_state then refused := true;
  end;
  if not refused then raise exception 'a job failed as left running wrote its day'; end if;

  perform public.queue_writer_jobs('today', array['2099-01-08']);
  c := public.claim_writer_job('{"today": 0.5}', array['today']);
  if c.target <> '2099-01-08' or c.id = a.id then raise exception 'the day was not claimed again by a new job'; end if;
  refused := false;
  begin
    perform public.write_quran_day(day_ || '{"theme": "Written late"}', 'check', 'check-3', true, a.id);
  exception when object_not_in_prerequisite_state then refused := true;
  end;
  if not refused then raise exception 'a stale job wrote over the day a newer job holds'; end if;
  if public.write_quran_day(day_ || '{"theme": "Written by the holder"}', 'check', 'check-4', false, c.id) <> 'written' then
    raise exception 'the job now holding the day did not write it';
  end if;

  perform public.finish_writer_job(c.id, 'done', 'Wrote it.', 0.1);
  refused := false;
  begin
    perform public.write_quran_day(day_ || '{"theme": "Written after the finish"}', 'check', 'check-5', true, c.id);
  exception when object_not_in_prerequisite_state then refused := true;
  end;
  if not refused then raise exception 'a finished job wrote its day again'; end if;
  if (select theme from public.quran_days where date = '2099-01-08') <> 'Written by the holder' then
    raise exception 'the day was left as %', (select theme from public.quran_days where date = '2099-01-08');
  end if;
  raise notice 'a job saves its day only while it holds the claim: a failed, finished, or other date''s job refused';
end
$$;

-- A day's study: the shape it had still holds; a context and readings to go on to are checked
-- when it has them, a reading one sura's verses in order, at most forty, with a line on why.
do $$
declare
  base constant jsonb := jsonb_build_object(
    'paragraphs', jsonb_build_array(
      'Joseph tells his father of a dream in which eleven planets, the sun and the moon bow to him.',
      'His brothers are jealous, throw him into the well and bring home his shirt with fake blood.'),
    'quotes', jsonb_build_array(jsonb_build_object('key', '12:18', 'text', 'A placeholder for the quoted line.', 'after', 1)));
  good constant jsonb := base || jsonb_build_object(
    'context', 'The sura opens by calling this the best of stories, and the passage begins it, Jacob speaking to his young son.',
    'further', jsonb_build_array(
      jsonb_build_object('from', '12:99', 'to', '12:101', 'why', 'The dream comes true when his family bows before him.'),
      jsonb_build_object('from', '40:34', 'to', '40:34', 'why', 'Joseph is named again in another sura.')));
  bad jsonb;
  refused boolean;
begin
  if not public.day_study_ok(base) then raise exception 'a study without context or readings was refused'; end if;
  if not public.day_study_ok(good) then raise exception 'a study with context and readings was refused'; end if;
  foreach bad in array array[
    base - 'paragraphs',
    base || '{"paragraphs": "One paragraph"}',
    base || '{"context": "Too short."}',
    base || '{"context": ["The context is one paragraph, written as words, not a list of them."]}',
    base || '{"further": {"from": "12:99", "to": "12:101", "why": "Not a list."}}',
    base || jsonb_build_object('further', (good->'further') || (good->'further')),
    base || '{"further": [{"from": "12:101", "to": "13:2", "why": "Runs into the next sura."}]}',
    base || '{"further": [{"from": "12:20", "to": "12:4", "why": "Runs backward."}]}',
    base || '{"further": [{"from": "2:1", "to": "2:41", "why": "Forty-one verses."}]}',
    base || '{"further": [{"from": "115:1", "to": "115:2", "why": "No such sura."}]}',
    base || '{"further": [{"from": "12:0", "to": "12:2", "why": "No verse zero."}]}',
    base || '{"further": [{"from": "12 4", "to": "12:9", "why": "Not a verse key."}]}',
    base || '{"further": [{"from": "12:4", "to": "12:9"}]}',
    base || jsonb_build_object('further', jsonb_build_array(jsonb_build_object('from', '12:4', 'to', '12:9', 'why', repeat('a', 201))))
  ] loop
    if public.day_study_ok(bad) then raise exception 'a study was let in: %', bad; end if;
  end loop;
  if not public.day_study_ok(base || '{"further": [{"from": "2:1", "to": "2:40", "why": "Forty verses, the most."}]}') then
    raise exception 'a reading of forty verses was refused';
  end if;

  delete from public.quran_days where date = '2099-01-06';
  insert into public.quran_days (date, kind, theme, verse_id, heading, reminder, model, prompt_version, study)
  values ('2099-01-06', 'passage', 'Check study', '1:1', 'Patience answers a lie',
    'Jacob answered a lie with a quiet patience and asked God for help.', 'check', 'check', good);
  refused := false;
  begin
    update public.quran_days set study = base || '{"further": [{"from": "12:101", "to": "13:2", "why": "Across two suras."}]}'
    where date = '2099-01-06';
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'the table kept a reading across two suras'; end if;
  raise notice 'a study holds an optional context and up to three readings of one sura each, at most forty verses';
end
$$;

-- A day's cards: six to ten, each a front, a back and one to three verses, with up to two deeper
-- cards of the same shape and no deeper cards of their own; a day written before them holds none.
do $$
declare
  card constant jsonb := jsonb_build_object(
    'front', 'What did Joseph see in his dream?',
    'back', 'Eleven planets, the sun and the moon, all prostrating before him.',
    'verses', jsonb_build_array('12:4'),
    'deeper', jsonb_build_array(jsonb_build_object(
      'front', 'When does the dream come true?',
      'back', 'When his parents are raised upon the throne and the family falls prostrate before him.',
      'verses', jsonb_build_array('12:100'))));
  deck jsonb;
  bad jsonb;
  refused boolean;
begin
  -- Six cards, each its own front.
  deck := (select jsonb_agg(jsonb_set(card, '{front}', to_jsonb(format('Card %s: what did Joseph see?', n))) order by n)
    from generate_series(1, 6) n);
  if not public.day_cards_ok(deck) then raise exception 'a deck of six good cards was refused'; end if;
  if not public.day_cards_ok(deck || (select jsonb_agg(jsonb_set(card - 'deeper', '{front}', to_jsonb(format('Card %s: what did Joseph see?', n))) || '{"deeper": []}')
      from generate_series(7, 10) n)) then
    raise exception 'a deck of ten was refused';
  end if;
  foreach bad in array array[
    deck - 0,
    deck || (select jsonb_agg(jsonb_set(card, '{front}', to_jsonb(format('Card %s: what did Joseph see?', n)))) from generate_series(7, 11) n),
    jsonb_set(deck, '{0,verses}', '[]'),
    jsonb_set(deck, '{0,verses}', '["12:4", "12:5", "12:6", "12:7"]'),
    jsonb_set(deck, '{0,verses}', '["12:4", "12:4"]'),
    jsonb_set(deck, '{0,verses}', '["twelve"]'),
    jsonb_set(deck, '{0,deeper,0,deeper}', jsonb_build_array(card - 'deeper')),
    jsonb_set(deck, '{0,deeper}', jsonb_build_array(card - 'deeper', card - 'deeper', card - 'deeper')),
    jsonb_set(deck, '{0,front}', to_jsonb(repeat('a', 161))),
    jsonb_set(deck, '{0,back}', to_jsonb(repeat('a', 321))),
    jsonb_set(deck, '{0,back}', '"Too short."'),
    jsonb_set(deck, '{1,front}', deck->0->'front'),
    jsonb_set(deck, '{0}', card - 'deeper'),
    jsonb_set(deck, '{0,score}', '3'),
    '{"cards": []}'::jsonb
  ] loop
    if public.day_cards_ok(bad) then raise exception 'a deck was let in: %', bad; end if;
  end loop;

  delete from public.quran_days where date = '2099-01-07';
  insert into public.quran_days (date, kind, theme, verse_id, reminder, model, prompt_version)
  values ('2099-01-07', 'passage', 'Check cards', '1:4',
    'This reminder gives the sample Daily reading a line for its opening.', 'check', 'check');
  if (select cards from public.quran_days where date = '2099-01-07') <> '[]'::jsonb then
    raise exception 'a day written before the cards holds some';
  end if;
  update public.quran_days set cards = deck where date = '2099-01-07';
  refused := false;
  begin
    update public.quran_days set cards = deck - 0 where date = '2099-01-07';
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'the table kept a deck of five'; end if;
  raise notice 'a day holds six to ten cards of one shape, deeper cards one level down, or none';
end
$$;

rollback;
