-- The allowance policy, access rules and resets, all rolled back after the check.
begin;
do $$
declare
  member_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  developer_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  task_subject text;
  request_id uuid;
  r jsonb;
  n integer;
  allowance jsonb;
  spend_id uuid := gen_random_uuid();
  denied boolean;
begin
  insert into auth.users(id, email, aud, role, raw_user_meta_data) values
    (member_id, member_id::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (other_id, other_id::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (developer_id, developer_id::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (admin_id, admin_id::text || '@check.local', 'authenticated', 'authenticated', '{}');
  update public.profiles set role = 'developer' where id = developer_id;
  update public.profiles set role = 'admin' where id = admin_id;
  insert into public.ai_limits(id) values('default') on conflict(id) do update set
    guest_messages = 5, member_messages = 30, member_deeper = 5,
    guest_per_minute = 2, member_per_minute = 5, service_answers = 3000, service_microdollars = 20000000;
  task_subject := 'user:' || member_id;
  execute 'set local role service_role';
  request_id := gen_random_uuid();
  r := public.reserve_ai_chat(task_subject, member_id, true, request_id);
  if not (r->>'allowed')::boolean then raise exception 'first chat refused: %', r; end if;
  -- A deeper answer's lease outlasts its 240-second clock; a fast one's stays 150 seconds.
  if not exists(select 1 from public.ai_chat_usage where subject = task_subject
      and active_until > now() + interval '240 seconds') then
    raise exception 'a deeper answer''s lease ends before its clock';
  end if;
  r := public.reserve_ai_chat(task_subject, member_id, false, gen_random_uuid());
  if r->>'reason' <> 'busy' then raise exception 'a second active answer was admitted'; end if;
  perform public.finish_ai_chat(task_subject, gen_random_uuid(), true);
  if not exists(select 1 from public.ai_chat_usage where subject = 'user:' || member_id and messages = 1 and active_request = request_id) then
    raise exception 'a stale release changed a newer request';
  end if;
  perform public.finish_ai_chat(task_subject, request_id, false);
  update public.ai_chat_usage set messages = 5, deeper = 5 where user_id = member_id;
  r := public.reserve_ai_chat(task_subject, member_id, true, gen_random_uuid());
  if r->>'reason' <> 'deep_daily' then raise exception 'deeper daily quota failed'; end if;
  request_id := gen_random_uuid();
  r := public.reserve_ai_chat(task_subject, member_id, false, request_id);
  if not (r->>'allowed')::boolean then raise exception 'fast answers spent the deeper quota'; end if;
  perform public.finish_ai_chat(task_subject, request_id, true);
  if not exists(select 1 from public.ai_chat_usage where user_id = member_id and messages = 5 and deeper = 5) then
    raise exception 'an early failure was not refunded';
  end if;
  update public.ai_chat_usage set messages = 30 where user_id = member_id;
  r := public.reserve_ai_chat(task_subject, member_id, false, gen_random_uuid());
  if r->>'reason' <> 'member_daily' then raise exception 'member daily quota failed'; end if;
  update public.ai_chat_usage set day = (now() at time zone 'UTC')::date - 1 where user_id = member_id;
  request_id := gen_random_uuid();
  r := public.reserve_ai_chat(task_subject, member_id, false, request_id);
  if not (r->>'allowed')::boolean then raise exception 'daily rollover failed'; end if;
  if not exists(select 1 from public.ai_chat_usage where subject = task_subject
      and active_until between now() + interval '140 seconds' and now() + interval '160 seconds') then
    raise exception 'a fast answer''s lease is not 150 seconds';
  end if;
  perform public.finish_ai_chat(task_subject, request_id, false);
  update public.ai_chat_usage set burst_tokens = 0, burst_at = now() where user_id = member_id;
  r := public.reserve_ai_chat(task_subject, member_id, false, gen_random_uuid());
  if r->>'reason' <> 'burst' then raise exception 'burst limit failed'; end if;
  request_id := gen_random_uuid();
  r := public.reserve_ai_chat('guest:check-ai', null, false, request_id);
  if not (r->>'allowed')::boolean then raise exception 'guest first request failed'; end if;
  perform public.finish_ai_chat('guest:check-ai', request_id, false);
  update public.ai_chat_usage set messages = 5 where subject = 'guest:check-ai';
  r := public.reserve_ai_chat('guest:check-ai', null, false, gen_random_uuid());
  if r->>'reason' <> 'guest_daily' then raise exception 'guest daily quota failed'; end if;
  -- A guest reads their day through the service, from the same row that admits them.
  allowance := public.ai_chat_allowance_of('guest:check-ai');
  if (allowance->>'messagesUsed')::integer <> 5 or (allowance->>'deeper')::integer <> 0 then
    raise exception 'guest allowance differs from enforcement: %', allowance;
  end if;

  -- One call admits the reader and takes the service's answer; a refund gives both back, and a
  -- reader refused for the service's day keeps their own.
  execute 'reset role';
  delete from public.ai_service_usage where day = (now() at time zone 'UTC')::date;
  execute 'set local role service_role';
  request_id := gen_random_uuid();
  r := public.reserve_ai_chat('guest:check-service', null, false, request_id);
  if not (r->>'allowed')::boolean then raise exception 'a chat within the service day was refused: %', r; end if;
  if (select answers from public.ai_service_usage where day = (now() at time zone 'UTC')::date) <> 1 then
    raise exception 'an admitted chat did not take the service''s answer';
  end if;
  if not exists (select 1 from public.ai_service_usage where day = (now() at time zone 'UTC')::date
      and guest_answers = 1 and member_answers = 0) then raise exception 'guest split failed'; end if;
  perform public.finish_ai_chat('guest:check-service', request_id, true);
  if not exists (select 1 from public.ai_service_usage where day = (now() at time zone 'UTC')::date
      and guest_answers = 0 and member_answers = 0) then raise exception 'guest refund failed'; end if;
  if (select answers from public.ai_service_usage where day = (now() at time zone 'UTC')::date) <> 0
    or (select messages from public.ai_chat_usage where subject = 'guest:check-service') <> 0 then
    raise exception 'a refund did not give back the reader''s and the service''s answer';
  end if;
  execute 'reset role';
  update public.ai_chat_usage set messages = 0, burst_tokens = 2 where subject = task_subject;
  execute 'set local role service_role';
  request_id := gen_random_uuid();
  perform public.reserve_ai_chat(task_subject, member_id, false, request_id);
  perform public.finish_ai_chat(task_subject, request_id, false);
  perform public.finish_ai_chat(task_subject, request_id, true);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', developer_id, 'role', 'authenticated')::text, true);
  if not exists (select 1 from public.ai_usage_days(1) where answers = 1 and guest_answers = 0
      and member_answers = 1) then raise exception 'member split or repeated refund failed'; end if;
  update public.ai_limits set service_answers = 0 where id = 'default';
  execute 'set local role service_role';
  r := public.reserve_ai_chat('guest:check-service', null, false, gen_random_uuid());
  if r->>'reason' <> 'service_daily' or r->>'resetsAt' is null then
    raise exception 'a spent service day admitted a chat: %', r;
  end if;
  if (select messages from public.ai_chat_usage where subject = 'guest:check-service') <> 0
    or (select active_request from public.ai_chat_usage where subject = 'guest:check-service') is not null then
    raise exception 'a chat refused for the service''s day spent the reader''s';
  end if;
  execute 'reset role';
  update public.ai_limits set service_answers = 3000 where id = 'default';
  execute 'set local role service_role';

  perform public.reserve_ai_chat('user:' || other_id, other_id, false, gen_random_uuid());

  -- The same saved policy feeds enforcement and the member dashboard. The limits are an admin's.
  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', developer_id, 'role', 'authenticated')::text, true);
  denied := false;
  begin perform public.save_ai_limits('{"member_messages": 999}');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'a developer edited limits'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform public.save_ai_limits('{"member_messages": 40, "guest_messages": 0, "service_microdollars": 100}');
  if not exists(select 1 from public.content_changes where table_name = 'ai_limits') then
    raise exception 'a limit edit was not logged';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  allowance := public.my_ai_allowance();
  if (allowance->>'messages')::integer <> 40 or (allowance->>'messagesUsed')::integer <> 1 then
    raise exception 'dashboard allowance differs from enforcement: %', allowance;
  end if;
  select count(*) into n from public.ai_chat_usage;
  if n <> 1 then raise exception 'a member reads other accounts usage'; end if;
  denied := false;
  begin perform public.save_ai_limits('{"member_messages": 999}');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'member edited limits'; end if;
  denied := false;
  begin perform public.reset_ai_allowances();
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'member reset allowances'; end if;
  denied := false;
  begin perform public.reserve_ai_chat('guest:forged', null, false, gen_random_uuid());
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'a browser may reserve or forge usage'; end if;
  denied := false;
  begin perform public.ai_chat_allowance_of('guest:check-ai');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'a browser may read another subject''s usage'; end if;

  execute 'reset role';
  execute 'set local role service_role';
  r := public.reserve_ai_chat('guest:disabled', null, false, gen_random_uuid());
  if r->>'reason' <> 'guest_daily' then raise exception 'zero guest allowance does not disable chat'; end if;
  if not public.reserve_ai_spend(spend_id, 80) then raise exception 'spend reservation failed'; end if;
  if public.reserve_ai_spend(gen_random_uuid(), 30) then raise exception 'spend ceiling exceeded'; end if;
  perform public.settle_ai_spend(spend_id, 20);
  perform public.settle_ai_spend(spend_id, 0);
  if (select microdollars from public.ai_service_usage where day = (now() at time zone 'UTC')::date) <> 20 then
    raise exception 'spend settlement was counted twice';
  end if;
  if not public.reserve_ai_spend(gen_random_uuid(), 80) then raise exception 'settled spend was not freed'; end if;

  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', developer_id, 'role', 'authenticated')::text, true);
  perform public.reset_ai_allowances(member_id);
  execute 'reset role';
  if (select messages from public.ai_chat_usage where user_id = member_id) <> 0 then raise exception 'targeted reset failed'; end if;
  if (select messages from public.ai_chat_usage where user_id = other_id) <> 1 then raise exception 'targeted reset changed someone else'; end if;
  execute 'set local role authenticated';
  perform public.reset_ai_allowances();
  execute 'reset role';
  if (select messages from public.ai_chat_usage where user_id = other_id) <> 1 then raise exception 'global reset discarded an active request'; end if;
  if (select microdollars from public.ai_service_usage where day = (now() at time zone 'UTC')::date) <> 100 then raise exception 'reset erased provider usage'; end if;
  select count(*) into n from public.ai_allowance_resets where actor = developer_id;
  if n <> 2 then raise exception 'resets were not attributed to the developer'; end if;

  -- A deeper allowance cannot exceed total messages, including through a direct RPC call.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  denied := false;
  begin perform public.save_ai_limits('{"member_deeper": 41}');
  exception when check_violation then denied := true; end;
  if not denied then raise exception 'invalid deeper limit was saved'; end if;
  execute 'reset role';
  execute 'set local role anon';
  denied := false;
  begin perform public.my_ai_allowance();
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'anon can read member allowances'; end if;
end;
$$;
rollback;
