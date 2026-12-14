-- Fails (raises) when history stops being its owner's alone or stops merging as the clients expect:
-- a reader without a sign-in keeps none; a member's visit grows under its id and never shrinks; a
-- search keeps the result it opened; nothing is kept while history is paused; forgetting takes
-- what it names and no one else's; a browser writes none directly; a malformed reference is
-- refused; an account keeps at most 50,000 visits; and what a member removed or cleared is not
-- kept again from a late copy, while a visit still open at a clear keeps what came after it. Its own rows only; everything is made for
-- the test and rolled back with it.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000071', 'history-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000072', 'history-other@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000071';
  other_id constant uuid := '00000000-0000-4000-8000-000000000072';
  visit constant uuid := '00000000-0000-4000-8000-0000000007a1';
  search constant uuid := '00000000-0000-4000-8000-0000000007b1';
  kept public.reading_history;
  found public.search_history;
  bad record;
  n integer;
  refused boolean;
  ok boolean;
begin
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  refused := false;
  begin
    perform public.record_reading(visit, 'chapter', '2', now(), now(), 30);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a reader without a sign-in kept a visit'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);

  -- A visit grows under its id: later, longer, further; a late or repeated send shrinks nothing.
  perform public.record_reading(visit, 'chapter', '2', now() - interval '10 minutes',
    now() - interval '9 minutes', 40, 0.1, '29', false, 'ios');
  perform public.record_reading(visit, 'chapter', '2', now() - interval '10 minutes',
    now() - interval '2 minutes', 300, 0.4, '114', true, 'ios');
  perform public.record_reading(visit, 'chapter', '2', now() - interval '10 minutes',
    now() - interval '9 minutes', 40, 0.1, '29', false, 'ios');
  select * into kept from public.reading_history where id = visit;
  if kept.seconds <> 300 or kept.progress < 0.39 or kept.reached <> '114' or not kept.listened then
    raise exception 'a visit did not keep its furthest: % % % %', kept.seconds, kept.progress, kept.reached, kept.listened;
  end if;
  if kept.last_at < now() - interval '3 minutes' then raise exception 'a visit went back in time'; end if;

  -- Where it began only goes back: the lowest verse seen, whatever order the sends come in.
  perform public.record_reading(visit, 'chapter', '2', now() - interval '10 minutes',
    now() - interval '2 minutes', 300, 0.4, '114', true, 'ios', '12');
  perform public.record_reading(visit, 'chapter', '2', now() - interval '10 minutes',
    now() - interval '2 minutes', 300, 0.4, '114', true, 'ios', '5');
  perform public.record_reading(visit, 'chapter', '2', now() - interval '10 minutes',
    now() - interval '2 minutes', 300, 0.4, '114', true, 'ios', '20');
  select * into kept from public.reading_history where id = visit;
  if kept.began <> '5' then raise exception 'a visit''s beginning went on: %', kept.began; end if;

  -- Ahead of now is now.
  perform public.record_reading('00000000-0000-4000-8000-0000000007a2', 'verse', '2:255',
    now() + interval '1 day', now() + interval '2 days', 20);
  select * into kept from public.reading_history where id = '00000000-0000-4000-8000-0000000007a2';
  if kept.started_at > now() or kept.last_at > now() then raise exception 'a visit was dated ahead of now'; end if;
  perform public.record_reading('00000000-0000-4000-8000-0000000007a3', 'introduction', 'introduction', now(), now(), 25);
  perform public.record_reading('00000000-0000-4000-8000-0000000007a4', 'work', 'quran-the-final-testament',
    now(), now(), 60, 0.2, 'page:34');

  -- A search, then the result it opened.
  perform public.record_search(search, '  mercy ', 'quran');
  perform public.record_search(search, 'mercy', 'quran', null, '/quran/7?verse=156');
  select * into found from public.search_history where id = search;
  if found.query <> 'mercy' or found.opened <> '/quran/7?verse=156' then
    raise exception 'a search did not keep its query and the result it opened';
  end if;

  refused := false;
  begin
    insert into public.reading_history (kind, ref) values ('chapter', '3');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser wrote a visit directly'; end if;
  refused := false;
  begin
    update public.search_history set query = 'Direct';
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser changed a search directly'; end if;

  for bad in select * from (values
    ('chapter', '115'), ('verse', '2'), ('appendix', 'a'), ('introduction', '1'), ('work', 'Not A Slug'),
    ('track', 'x')
  ) as t(kind, ref) loop
    refused := false;
    begin
      perform public.record_reading(gen_random_uuid(), bad.kind, bad.ref, now(), now(), 30);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'the reference % % was kept', bad.kind, bad.ref; end if;
  end loop;

  -- Paused, nothing new is kept, and the client is told so.
  perform public.set_preference('history.paused', 'true'::jsonb);
  ok := public.record_reading(gen_random_uuid(), 'chapter', '36', now(), now(), 30);
  if ok then raise exception 'a paused history said it kept a visit'; end if;
  ok := public.record_search(gen_random_uuid(), 'paused', '');
  if ok then raise exception 'a paused history said it kept a search'; end if;
  select count(*) into n from public.reading_history where ref = '36';
  if n <> 0 then raise exception 'a paused history kept a visit'; end if;
  perform public.set_preference('history.paused', 'false'::jsonb);
  ok := public.record_search(gen_random_uuid(), 'again', '');
  if not ok then raise exception 'a resumed history kept nothing'; end if;

  -- Another account reads none of it and forgets none of it.
  perform set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.reading_history;
  if n <> 0 then raise exception 'an account read someone else''s reading'; end if;
  select count(*) into n from public.search_history;
  if n <> 0 then raise exception 'an account read someone else''s searches'; end if;
  perform public.forget_history('all');
  perform public.forget_history_entry('reading', visit);
  perform public.record_reading(gen_random_uuid(), 'chapter', '1', now(), now(), 30);

  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.reading_history;
  if n <> 4 then raise exception 'a member did not read exactly their own reading: %', n; end if;
  perform public.forget_history_entry('searches', search);
  select count(*) into n from public.search_history where id = search;
  if n <> 0 then raise exception 'a forgotten search remained'; end if;
  -- Since a moment: the visit last read two minutes ago stays when the last minute is forgotten.
  perform public.forget_history('reading', now() - interval '1 minute');
  select count(*) into n from public.reading_history;
  if n <> 1 then raise exception 'forgetting the last minute took the wrong visits: %', n; end if;
  perform public.forget_history('all');
  select count(*) into n from public.reading_history;
  if n <> 0 then raise exception 'forgetting everything left a visit'; end if;
  select count(*) into n from public.search_history;
  if n <> 0 then raise exception 'forgetting everything left a search'; end if;

  execute 'reset role';
  select count(*) into n from public.reading_history where user_id = other_id;
  if n <> 1 then raise exception 'a member forgot someone else''s reading'; end if;

  -- An account keeps its latest 50,000 visits; a visit growing past the cap trims nothing, a new
  -- one does.
  insert into public.reading_history (user_id, kind, ref, started_at, last_at)
  select member_id, 'chapter', (1 + i % 114)::text, now() - (i || ' minutes')::interval,
    now() - (i || ' minutes')::interval
  from generate_series(1, 50010) i;
  execute 'set local role authenticated';
  perform public.record_reading(gen_random_uuid(), 'chapter', '1', now(), now(), 30);
  execute 'reset role';
  select count(*) into n from public.reading_history where user_id = member_id;
  if n <> 50000 then raise exception 'an account kept % visits', n; end if;
end;
$$;
-- What a member let go stays gone: a late copy of a removed visit or search, or of anything a
-- clear covered, is refused, a visit open across the clear keeps only what came after it, and a
-- new visit is kept as ever. A clear is moved back in time by hand, since now() stands still in
-- one transaction.
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000073', 'history-forget@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
do $$
declare
  me constant uuid := '00000000-0000-4000-8000-000000000073';
  removed constant uuid := '00000000-0000-4000-8000-0000000007c1';
  covered constant uuid := '00000000-0000-4000-8000-0000000007c2';
  open_visit constant uuid := '00000000-0000-4000-8000-0000000007c3';
  older constant uuid := '00000000-0000-4000-8000-0000000007c4';
  gone_search constant uuid := '00000000-0000-4000-8000-0000000007c5';
  kept public.reading_history;
  ok boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);

  perform public.record_reading(removed, 'chapter', '3', now() - interval '20 minutes', now() - interval '19 minutes', 60);
  perform public.forget_history_entry('reading', removed);
  ok := public.record_reading(removed, 'chapter', '3', now() - interval '20 minutes', now() - interval '18 minutes', 90);
  if ok or exists (select 1 from public.reading_history where id = removed) then
    raise exception 'a removed visit came back from a late copy';
  end if;

  perform public.record_search(gone_search, 'mercy', '', now() - interval '20 minutes');
  perform public.forget_history_entry('searches', gone_search);
  perform public.record_search(gone_search, 'mercy', '', now() - interval '20 minutes', '2:255');
  if exists (select 1 from public.search_history where id = gone_search) then
    raise exception 'a removed search came back from a late copy';
  end if;

  -- The last hour cleared, five minutes ago.
  perform public.forget_history('all', now() - interval '1 hour');
  execute 'reset role';
  update public.history_cleared set cleared_at = now() - interval '5 minutes' where user_id = me;
  execute 'set local role authenticated';

  ok := public.record_reading(covered, 'chapter', '4', now() - interval '30 minutes', now() - interval '10 minutes', 600);
  if ok or exists (select 1 from public.reading_history where id = covered) then
    raise exception 'a visit inside a cleared span came back from a late copy';
  end if;

  ok := public.record_reading(open_visit, 'chapter', '5', now() - interval '30 minutes', now(), 1800);
  select * into kept from public.reading_history where id = open_visit;
  if not ok or kept.id is null then raise exception 'a visit read on past a clear was not kept'; end if;
  if kept.started_at <> now() - interval '5 minutes' or kept.seconds > 300 then
    raise exception 'a visit open at a clear kept what came before it: % %', kept.started_at, kept.seconds;
  end if;

  -- Older than the span cleared: not what the clear named.
  ok := public.record_reading(older, 'chapter', '6', now() - interval '3 hours', now() - interval '2 hours', 60);
  if not ok then raise exception 'a visit older than the span cleared was refused'; end if;

  if public.record_search(gen_random_uuid(), 'light', '', now() - interval '20 minutes') then
    raise exception 'a search inside a cleared span was kept';
  end if;
  if not public.record_reading(gen_random_uuid(), 'chapter', '7', now(), now(), 5)
    or not public.record_search(gen_random_uuid(), 'peace') then
    raise exception 'a new visit or search after the clear was refused';
  end if;

  -- Neither the browser's roles nor another member reads what was let go.
  ok := false;
  begin
    perform 1 from public.history_forgotten;
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'a member could read history_forgotten'; end if;
  execute 'reset role';
end;
$$;
-- A guest's history in one call: each entry's outcome, kept, refused or invalid, a malformed one
-- costing the rest nothing; a paused account keeps none and says so.
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000074', 'history-batch@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
do $$
declare
  me constant uuid := '00000000-0000-4000-8000-000000000074';
  good constant uuid := '00000000-0000-4000-8000-0000000007d1';
  bad constant uuid := '00000000-0000-4000-8000-0000000007d2';
  gone constant uuid := '00000000-0000-4000-8000-0000000007d3';
  asked constant uuid := '00000000-0000-4000-8000-0000000007d4';
  answer jsonb;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  perform public.record_reading(gone, 'chapter', '9', now() - interval '1 hour', now() - interval '59 minutes', 30);
  perform public.forget_history_entry('reading', gone);
  answer := public.record_history_batch(
    jsonb_build_array(
      jsonb_build_object('id', good, 'kind', 'chapter', 'ref', '2', 'started_at', now() - interval '1 hour',
        'last_at', now() - interval '50 minutes', 'seconds', 120, 'listened', false),
      jsonb_build_object('id', bad, 'kind', 'chapter', 'ref', '999', 'started_at', now(), 'last_at', now(), 'seconds', 1),
      jsonb_build_object('id', gone, 'kind', 'chapter', 'ref', '9', 'started_at', now() - interval '1 hour',
        'last_at', now() - interval '58 minutes', 'seconds', 60)),
    jsonb_build_array(jsonb_build_object('id', asked, 'query', 'mercy', 'searched_at', now() - interval '1 hour')));
  if answer->'visits'->>good::text <> 'kept' or answer->'visits'->>bad::text <> 'invalid'
    or answer->'visits'->>gone::text <> 'refused' or answer->'searches'->>asked::text <> 'kept' then
    raise exception 'a batch said %', answer;
  end if;
  if not exists (select 1 from public.reading_history where id = good)
    or exists (select 1 from public.reading_history where id in (bad, gone)) then
    raise exception 'a batch kept the wrong visits';
  end if;
  perform public.set_preference('history.paused', 'true'::jsonb);
  answer := public.record_history_batch(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(),
    'kind', 'chapter', 'ref', '3', 'started_at', now(), 'last_at', now(), 'seconds', 5)));
  if answer <> '{"paused": true}'::jsonb then raise exception 'a paused batch said %', answer; end if;
  execute 'reset role';
end;
$$;
rollback;
