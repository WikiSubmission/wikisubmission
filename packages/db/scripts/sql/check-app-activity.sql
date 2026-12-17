begin;
do $$
declare
  today date := (now() at time zone 'UTC')::date;
  dev uuid := gen_random_uuid();
  reader uuid := gen_random_uuid();
  before_history record;
  after_history record;
  row_counted record;
begin
  insert into auth.users(id, email, aud, role) values
    (dev, dev::text || '@check.local', 'authenticated', 'authenticated'),
    (reader, reader::text || '@check.local', 'authenticated', 'authenticated');
  update public.profiles set role = 'developer' where id = dev;

  -- Isolate the counters inside this rolled back transaction.
  delete from public.app_action_counts;
  insert into public.app_action_counts (day, platform, activity, signed_out)
    values (today - 100, 'ios', 'search', 1);
  delete from public.app_activity_counts;
  insert into public.app_activity_counts (day, platform, gap, signed_out, signed_in)
    values (today - 7, 'ios', 31, 1, 0), (today - 2, 'ios', 5, 1, 0);
  execute 'set local role anon';
  begin
    perform public.app_activity();
    raise exception 'a guest read app activity';
  exception when insufficient_privilege then null; end;
  begin
    perform public.count_app_open('web', 1, false);
    raise exception 'a browser counted as an app';
  exception when check_violation then null; end;
  begin
    perform public.count_app_open('ios', 0, true);
    raise exception 'an invalid gap was counted';
  exception when check_violation then null; end;
  if public.count_app_open('ios', 2, true) <> today - date '1970-01-01' then
    raise exception 'the app did not get its UTC day';
  end if;
  perform public.count_app_open('android', 31, false);
  perform public.count_app_open('android', 31, true);
  begin
    perform public.count_app_action('ios', 'other', false);
    raise exception 'invalid activity accepted';
  exception when check_violation then null; end;
  begin
    perform public.app_action_days();
    raise exception 'a guest read action totals';
  exception when insufficient_privilege then null; end;
  if public.count_app_action('ios', 'reading', false) <> today - date '1970-01-01' then
    raise exception 'incorrect UTC day';
  end if;
  perform public.count_app_action('ios', 'reading', true);
  perform public.count_app_action('ios', 'reading', true);
  perform public.count_app_action('android', 'listening', false);
  perform public.count_app_action('android', 'search', true);
  execute 'reset role';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', reader, 'role', 'authenticated')::text, true);
  begin
    perform public.app_activity();
    raise exception 'a member read app activity';
  exception when insufficient_privilege then null; end;
  begin
    perform public.app_action_days();
    raise exception 'a member read action totals';
  exception when insufficient_privilege then null; end;
  begin
    perform public.app_history_activity();
    raise exception 'a member read app history totals';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', dev, 'role', 'authenticated')::text, true);
  if (select count(*) from public.app_action_days()) <> 273
    or (select signed_in from public.app_action_days() where day = today and platform = 'android' and activity = 'search') <> 1
    or (select signed_out from public.app_action_days() where day = today and platform = 'android' and activity = 'listening') <> 1
    or (select signed_out from public.app_action_days() where day = today - 1 and activity = 'reading') <> 0 then
    raise exception 'incorrect platform, activity or missing day';
  end if;
  select * into strict row_counted from public.app_action_days() where day = today and activity = 'reading' and platform = 'ios';
  if row_counted.signed_in <> 2 or row_counted.signed_out <> 1 then raise exception 'incorrect split'; end if;
  select * into strict row_counted from public.app_activity() where platform = 'android' and days = 1;
  if row_counted.signed_out <> 1 or row_counted.signed_in <> 1 or row_counted.returning_installs <> 0 then
    raise exception 'wrong Android counts';
  end if;
  select * into strict row_counted from public.app_activity() where platform = 'ios' and days = 1 and day = today - 1;
  if row_counted.signed_in + row_counted.signed_out <> 0 then raise exception 'missing day was not empty'; end if;
  select * into strict row_counted from public.app_activity() where platform = 'ios' and days = 7;
  if row_counted.signed_out <> 1 or row_counted.signed_in <> 0 or row_counted.returning_installs <> 1 then
    raise exception 'seven days counted a repeat or used the later sign-in';
  end if;
  select * into strict row_counted from public.app_activity() where platform = 'ios' and days = 30;
  if row_counted.signed_out <> 1 or row_counted.signed_in <> 0 or row_counted.returning_installs <> 0 then
    raise exception 'the month did not count just the first visit';
  end if;
  select * into strict before_history from public.app_history_activity() where days = 7;
  execute 'reset role';
  insert into public.reading_history(user_id, kind, ref, client, listened) values
    (reader, 'chapter', '1', 'ios', true), (reader, 'chapter', '2', 'android', false),
    (dev, 'chapter', '1', 'web', true);
  insert into public.search_history(user_id, query, client, searched_at) values
    (reader, 'test', 'ios', now() - interval '1 day'),
    (reader, 'test', 'android', now() - interval '7 days'),
    (dev, 'test', 'web', now());
  execute 'set local role authenticated';
  select * into strict after_history from public.app_history_activity() where days = 7;
  if after_history.active - before_history.active <> 1
    or after_history.repeat_accounts - before_history.repeat_accounts <> 1
    or after_history.readers - before_history.readers <> 1
    or after_history.visits - before_history.visits <> 2
    or after_history.listens - before_history.listens <> 1
    or after_history.ios_readers - before_history.ios_readers <> 1
    or after_history.android_readers - before_history.android_readers <> 1
    or after_history.searches - before_history.searches <> 1 then
    raise exception 'app history counted web activity, old rows or one account twice';
  end if;
  execute 'reset role';
end;
$$;
rollback;
