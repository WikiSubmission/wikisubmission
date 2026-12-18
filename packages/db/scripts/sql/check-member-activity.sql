-- Developer account reads must stay scoped to one member and refuse lower roles, and the usage
-- reads must count only the fixture's own rows, by account and by day.
begin;
do $$
declare
  member_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  developer_id uuid := gen_random_uuid();
  refused boolean;
  usage record;
  n integer;
begin
  insert into auth.users(id, email, aud, role, raw_user_meta_data) values
    (member_id, member_id::text || '@check.local', 'authenticated', 'authenticated',
      '{"app": {"ios": "4.5", "android": "2.1", "web": "9", "ios2": "1"}}'),
    (other_id, other_id::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (developer_id, developer_id::text || '@check.local', 'authenticated', 'authenticated', '{}');
  update public.profiles set role = 'developer' where id = developer_id;
  update public.profiles set display_name = 'A check', created_at = now() where id = member_id;
  update public.profiles set display_name = 'Z check', created_at = now() - interval '1 day' where id = other_id;
  insert into public.preferences(user_id, key, value) values
    (member_id, 'notify.announcements', 'false'), (member_id, 'email.announcements', 'true'),
    (other_id, 'notify.prayer', 'false');
  insert into public.ai_chat_usage(subject, user_id, day, messages, deeper) values
    ('user:' || member_id, member_id, (now() at time zone 'UTC')::date, 7, 2),
    ('user:' || other_id, other_id, (now() at time zone 'UTC')::date - 1, 12, 3);
  insert into public.ai_conversations(id, user_id, title) values
    (member_id, member_id, 'Check'), (other_id, other_id, 'Old');
  insert into public.ai_messages(conversation_id, seq, role, text, request_id, created_at) values
    (member_id, 0, 'user', 'a', gen_random_uuid(), now() - interval '1 day'),
    (member_id, 1, 'assistant', 'b', gen_random_uuid(), now() - interval '1 day'),
    (member_id, 2, 'user', 'c', gen_random_uuid(), now()),
    (other_id, 0, 'user', 'd', gen_random_uuid(), now() - interval '40 days');
  insert into public.reading_history(user_id, kind, ref, started_at, last_at, seconds) values
    (member_id, 'chapter', '2', now() - interval '2 hours', now() - interval '1 hour', 600);
  -- Phones that reported a version only when they took notifications, as older builds did; the
  -- other account's, both seen before its last question 40 days ago.
  insert into public.notification_devices (user_id, kind, address, label, secret_hash, environment, app_version, seen_at)
    values
      (member_id, 'fcm', 'fcm-token-for-the-member-check-1', 'Pixel', '\x00', 'production', '1.0 (462)', now()),
      (other_id, 'fcm', 'fcm-token-for-the-member-check-2', 'Pixel', '\x00', 'production', '0.9 (400)', now() - interval '50 days'),
      (other_id, 'fcm', 'fcm-token-for-the-member-check-3', 'Pixel', '\x00', 'production', '1.0 (462)', now() - interval '45 days');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.member_notification_preferences(other_id);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member read another account notification settings'; end if;
  refused := false;
  begin perform public.member_ai_usage(other_id);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member read another account AI usage'; end if;
  refused := false;
  begin perform public.member_snapshot(other_id);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member read another account''s snapshot'; end if;
  refused := false;
  begin perform public.member_directory();
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member read the accounts'; end if;
  refused := false;
  begin perform public.ai_usage_accounts(30, 25);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member read who asked SubmissionAI'; end if;
  refused := false;
  begin perform public.member_join_days();
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member read account totals'; end if;
  refused := false;
  begin perform public.ai_usage_days(30);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member read SubmissionAI''s use by day'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', developer_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.member_notification_preferences(member_id);
  if n <> 2 then raise exception 'notification preferences leaked another member''s'; end if;
  select * into usage from public.member_ai_usage(member_id);
  if usage.messages_used <> 7 or usage.deeper_used <> 2 then raise exception 'incorrect daily usage'; end if;
  select * into usage from public.member_ai_usage(other_id);
  if usage.messages_used <> 0 or usage.deeper_used <> 0 then raise exception 'yesterday counted as today'; end if;
  select * into usage from public.member_ai_usage(developer_id);
  if usage.messages_used <> 0 or usage.deeper_used <> 0 then raise exception 'unused account not zero'; end if;
  select count(*) into n from public.member_ai_usage(gen_random_uuid());
  if n <> 0 then raise exception 'usage returned for a missing account'; end if;
  select * into usage from public.member_snapshot(member_id);
  if usage.app is distinct from '{"ios": "4.5", "android": "2.1"}'::jsonb then
    raise exception 'the snapshot misread the versions an account reported: %', usage.app;
  end if;
  if usage.ai_messages <> 2 or usage.ai_conversations <> 1 or usage.visits <> 1
    or usage.read_seconds <> 600 or usage.ai_last_at is null or usage.seen_at < usage.ai_last_at then
    raise exception 'the snapshot miscounted its member';
  end if;
  select * into usage from public.member_snapshot(other_id);
  if usage.ai_messages <> 0 or usage.ai_last_at is null then
    raise exception 'the snapshot counted a question past 30 days';
  end if;
  -- The directory finds the fixture's own accounts by their addresses, which no other account has.
  select * into usage from public.member_directory(member_id::text);
  if usage.total <> 1 or usage.id <> member_id or usage.seen_at is null or usage.edits is not null
    or usage.manager then
    raise exception 'the directory misread its member';
  end if;
  -- The apps' versions come from the account's own metadata: the known platforms only.
  if usage.app is distinct from '{"ios": "4.5", "android": "2.1"}'::jsonb then
    raise exception 'the directory misread the versions an account reported: %', usage.app;
  end if;
  -- An account that reported nothing takes its latest device's version, the build left off.
  select * into usage from public.member_directory(other_id::text);
  if usage.app is distinct from '{"android": "1.0"}'::jsonb then
    raise exception 'the directory misread a device''s version: %', usage.app;
  end if;
  select * into usage from public.member_directory(developer_id::text);
  if usage.app <> '{}'::jsonb then raise exception 'the directory invented a version'; end if;
  select count(*) into n from public.member_directory('@check.local', 'developer');
  if n <> 1 then raise exception 'the directory did not keep to a role'; end if;
  select count(*) into n from public.member_directory(member_id::text, null, 'access');
  if n <> 0 then raise exception 'the directory listed an account with no grant as holding one'; end if;
  -- A developer edits everything by role, and holds no community as its manager.
  select * into usage from public.member_directory(developer_id::text);
  if usage.edits <> 'Everything' or usage.manager then
    raise exception 'the directory misread what a developer edits';
  end if;
  select count(*) into n from public.member_directory(member_id::text, null, 'managers');
  if n <> 0 then raise exception 'the directory listed a member with no community as a manager'; end if;
  select count(*) into n from public.member_directory(member_id::text, null, 'new');
  if n <> 1 then raise exception 'the directory missed an account made this week'; end if;
  select count(*) into n from public.member_directory('100%_' || member_id::text);
  if n <> 0 then raise exception 'the directory read a typed wildcard as one'; end if;
  -- By last seen, the account that read an hour ago stands before the one last seen 40 days ago.
  select d.id into usage from public.member_directory('@check.local', 'member', null, 'seen') d limit 1;
  if usage.id <> member_id then raise exception 'the directory did not order by last seen'; end if;
  select d.id into usage from public.member_directory('@check.local', 'member', null, 'seen-asc') d limit 1;
  if usage.id <> other_id then raise exception 'the directory did not order by oldest seen'; end if;
  select d.id into usage from public.member_directory('@check.local', 'member', null, 'name') d limit 1;
  if usage.id <> member_id then raise exception 'the directory did not order names ascending'; end if;
  select d.id into usage from public.member_directory('@check.local', 'member', null, 'name-desc') d limit 1;
  if usage.id <> other_id then raise exception 'the directory did not order names descending'; end if;
  select d.id into usage from public.member_directory('@check.local', 'member', null, 'joined-asc') d limit 1;
  if usage.id <> other_id then raise exception 'the directory did not order oldest joined first'; end if;
  select * into usage from public.ai_usage_accounts(30, 200) a where a.user_id = member_id;
  if usage.messages <> 2 or usage.days <> 2 then raise exception 'an account''s usage miscounted'; end if;
  select count(*) into n from public.ai_usage_accounts(30, 200) a where a.user_id = other_id;
  if n <> 0 then raise exception 'an account counted past the window'; end if;
  select joined into strict n from public.member_join_days() where day = (now() at time zone 'UTC')::date;
  execute 'reset role';
  update public.profiles set created_at = now() - interval '1 day' where id = member_id;
  execute 'set local role authenticated';
  if (select joined from public.member_join_days() where day = (now() at time zone 'UTC')::date) <> n - 1 then
    raise exception 'account trend misplaced a registration';
  end if;
  select count(*) into n from public.ai_usage_days(30);
  if n <> 30 then raise exception 'usage by day is not a row a day'; end if;
  -- A guest's shared chat has no owner; its question is no account's message, so keeping one
  -- leaves the day's count where it was.
  select d.messages into n from public.ai_usage_days(1) d;
  execute 'reset role';
  perform public.share_guest_conversation('everything', null,
    '[{"role":"user","text":"A guest asks"},{"role":"assistant","text":"An answer.","sources":[]}]'::jsonb);
  execute 'set local role authenticated';
  if (select d.messages from public.ai_usage_days(1) d) <> n then
    raise exception 'a guest''s shared question was counted as an account''s message';
  end if;
  execute 'reset role';
end;
$$;
rollback;
