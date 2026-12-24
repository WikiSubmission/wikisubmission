-- Fails (raises) when a notice reaches the wrong reader or the wrong hands: a reader sees only what
-- is shown, has started and has not ended, and whose audience takes them, on their platform and
-- the app's version; a new notice begins hidden, and is shown only with its message; only an admin
-- writes, shows, hides or removes one; a browser reads the table only as a developer; a notice
-- for people chosen by name reaches them alone; and a malformed audience is refused. Its own rows
-- only; made for the test and rolled back with it.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000071', 'notices-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000072', 'notices-developer@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000073', 'notices-admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'developer' where id = '00000000-0000-4000-8000-000000000072';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000073';

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000071';
  developer_id constant uuid := '00000000-0000-4000-8000-000000000072';
  admin_id constant uuid := '00000000-0000-4000-8000-000000000073';
  everyone uuid;
  members uuid;
  guests uuid;
  developers uuid;
  web_only uuid;
  android_only uuid;
  app_range uuid;
  android_range uuid;
  later uuid;
  ended uuid;
  named uuid;
  seen uuid[];
  kept public.notices;
  bad jsonb;
  n integer;
  refused boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  everyone := public.save_notice('Check everyone', 'Read [the Quran](/quran).', 'high');
  members := public.save_notice('Check members', 'For members.', 'normal', '{"who":"members"}');
  guests := public.save_notice('Check guests', 'For guests.', 'low', '{"who":"guests"}');
  developers := public.save_notice('Check developers', 'For developers.', 'low', '{"role":"developer"}');
  web_only := public.save_notice('Check web', 'The site alone.', 'high', '{"platforms":["web"]}');
  android_only := public.save_notice('Check android', 'The Android app alone.', 'normal', '{"platforms":["android"]}');
  app_range := public.save_notice('Check versions', 'Update the app.', 'normal',
    '{"platforms":["ios"],"versions":{"min":"4.0","max":"4.1"}}', 'Update', 'https://apps.apple.com/app/id1');
  android_range := public.save_notice('Check android versions', 'Update the app.', 'normal',
    '{"android_versions":{"max":"1.3"}}');
  later := public.save_notice('Check later', 'Not yet.', 'low', '{}', null, null, true, now() + interval '1 day');
  ended := public.save_notice('Check ended', 'Over.', 'low');
  named := public.save_notice('Check named', 'For one member.', 'normal',
    jsonb_build_object('people', jsonb_build_array(member_id)));

  -- A new notice begins hidden; shown, it starts now, or later where it is set to.
  select count(*) into n from public.notices_for('web') where title like 'Check %';
  if n <> 0 then raise exception 'a new notice was shown before it was turned on'; end if;
  foreach kept.id in array array[everyone, members, guests, developers, web_only, android_only, app_range, android_range, later, ended, named] loop
    perform public.set_notice_published(kept.id, true);
  end loop;
  select * into kept from public.notices where id = later;
  if kept.starts_at < now() + interval '23 hours' then raise exception 'showing moved a later start to now'; end if;
  perform public.save_notice('Check ended', 'Over.', 'low', '{}', null, null, true,
    now() - interval '2 days', now() - interval '1 day', p_notice => ended);

  -- A notice without its message is never shown.
  kept.id := public.save_notice('Check draft', '');
  refused := false;
  begin
    perform public.set_notice_published(kept.id, true);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a notice without its message was shown'; end if;
  perform public.remove_notice(kept.id);

  -- Guests read on the site: everyone, guests and the site's own; never members' or a role's.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select array_agg(id) into seen from public.notices_for('web') where title like 'Check %';
  if not (seen @> array[everyone, guests, web_only]) or seen && array[members, developers, android_only, app_range, later, ended, named] then
    raise exception 'a guest on the site saw the wrong notices';
  end if;
  select id into kept.id from public.notices_for('web') where title like 'Check %' limit 1;
  if kept.id not in (everyone, web_only) then raise exception 'a high notice did not lead'; end if;
  refused := false;
  begin
    perform 1 from public.notices limit 1;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a guest read the notices table'; end if;

  -- The app's versions: 4.0 (1) and 4.1.3 are in range; 3.9 and 4.2 are not, nor no version.
  select array_agg(id) into seen from public.notices_for('ios', '4.0 (1)') where title like 'Check %';
  if not seen @> array[app_range] or seen && array[web_only] then
    raise exception 'the app at 4.0 saw the wrong notices';
  end if;
  select array_agg(id) into seen from public.notices_for('ios', '4.1.3');
  if not seen @> array[app_range] then raise exception 'a ceiling of 4.1 left out 4.1.3'; end if;
  for bad in select to_jsonb(v) from unnest(array['3.9', '4.2', '']) v loop
    select count(*) into n from public.notices_for('ios', bad #>> '{}') where id = app_range;
    if n <> 0 then raise exception 'the app at % saw a notice for 4.0 to 4.1', bad; end if;
  end loop;
  select count(*) into n from public.notices_for('ios') where id = app_range;
  if n <> 0 then raise exception 'an app that gave no version saw a ranged notice'; end if;
  select array_agg(id) into seen from public.notices_for('ios', '4.0') where title like 'Check %';
  if seen && array[android_only] then raise exception 'the iPhone app saw an Android notice'; end if;

  -- Each app is narrowed by its own range alone: Android's 1.3 takes 1.3 and 0.1, not 1.4, and
  -- neither the site nor the iPhone app is narrowed by it.
  for bad in select to_jsonb(v) from unnest(array['1.3', '0.1']) v loop
    select count(*) into n from public.notices_for('android', bad #>> '{}') where id = android_range;
    if n <> 1 then raise exception 'Android % missed a notice for 1.3 and earlier', bad; end if;
  end loop;
  select count(*) into n from public.notices_for('android', '1.4') where id = android_range;
  if n <> 0 then raise exception 'Android 1.4 saw a notice for 1.3 and earlier'; end if;
  select count(*) into n from public.notices_for('ios', '4.0') where id = android_range;
  if n <> 1 then raise exception 'the iPhone app was narrowed by Android''s versions'; end if;
  select count(*) into n from public.notices_for('web') where id = android_range;
  if n <> 1 then raise exception 'the site was narrowed by Android''s versions'; end if;

  -- The Android app reads its own and everyone's; the iPhone app's versions do not narrow it.
  select array_agg(id) into seen from public.notices_for('android', '0.1') where title like 'Check %';
  if not seen @> array[everyone, guests, android_only] or seen && array[web_only, app_range] then
    raise exception 'the Android app saw the wrong notices';
  end if;
  refused := false;
  begin
    perform public.notices_for('windows');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'an unknown platform was answered'; end if;

  -- A member sees members' notices, not guests' or a developer's; a developer sees theirs.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  select array_agg(id) into seen from public.notices_for('web') where title like 'Check %';
  if not seen @> array[everyone, members, named] or seen && array[guests, developers] then
    raise exception 'a member saw the wrong notices';
  end if;
  select count(*) into n from public.notices;
  if n <> 0 then raise exception 'a member read the notices table'; end if;
  refused := false;
  begin
    perform public.save_notice('Check refused', 'No.');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member wrote a notice'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', developer_id, 'role', 'authenticated')::text, true);
  select array_agg(id) into seen from public.notices_for('web') where title like 'Check %';
  if not seen @> array[developers, members] then raise exception 'a developer missed their notice'; end if;
  if seen && array[named] then raise exception 'a notice for one member reached another'; end if;
  select count(*) into n from public.notices where title like 'Check %';
  if n <> 11 then raise exception 'a developer did not read every notice'; end if;
  refused := false;
  begin
    perform public.set_notice_published(everyone, false);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer hid a notice'; end if;
  refused := false;
  begin
    perform public.remove_notice(everyone);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer removed a notice'; end if;
  refused := false;
  begin
    update public.notices set title = 'Direct';
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser changed a notice directly'; end if;

  -- An edit keeps the id; hiding drops it everywhere and showing brings it back; removing deletes it.
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  if public.save_notice('Check everyone', 'Changed.', 'low', p_notice => everyone) <> everyone then
    raise exception 'an edit made a new notice';
  end if;
  select * into kept from public.notices where id = everyone;
  if kept.body <> 'Changed.' or kept.priority <> 'low' or kept.updated_at < kept.created_at then
    raise exception 'an edit was not kept';
  end if;
  perform public.set_notice_published(everyone, false);
  select count(*) into n from public.notices_for('web') where id = everyone;
  if n <> 0 then raise exception 'a hidden notice was still shown'; end if;
  perform public.set_notice_published(everyone, true);
  select count(*) into n from public.notices_for('web') where id = everyone;
  if n <> 1 then raise exception 'a notice shown again was not shown'; end if;
  perform public.remove_notice(guests);
  select count(*) into n from public.notices where id = guests;
  if n <> 0 then raise exception 'a removed notice remained'; end if;

  for bad in select * from (values
    ('{"who":"nobody"}'::jsonb), ('{"role":"king"}'), ('{"who":"guests","role":"member"}'),
    ('{"platforms":["windows"]}'), ('{"platforms":"web"}'), ('{"regions":["europe"]}'),
    ('{"versions":{"min":"four"}}'), ('{"versions":{"min":"4.2","max":"4.1"}}'), ('{"versions":{"at":"4"}}'), ('[]'),
    ('{"android_versions":{"min":"2","max":"1"}}'), ('{"people":[]}'), ('{"people":["someone"]}'),
    ('{"who":"guests","people":["00000000-0000-4000-8000-000000000071"]}')
  ) as t(a) loop
    refused := false;
    begin
      perform public.save_notice('Check bad', 'Bad.', 'low', bad);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'the audience % was kept', bad; end if;
  end loop;
  refused := false;
  begin
    perform public.save_notice('Check bad', 'Bad.', 'urgent');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an unknown priority was kept'; end if;
  refused := false;
  begin
    perform public.save_notice('Check bad', 'Bad.', 'low', '{}', 'Open', 'javascript:alert(1)');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a script address was kept as an action'; end if;
  refused := false;
  begin
    perform public.save_notice('Check bad', 'Bad.', 'low', '{}', 'Open');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an action without an address was kept'; end if;

  execute 'reset role';
  select count(*) into n from public.content_changes where table_name = 'notices' and row_key->>'id' = everyone::text;
  if n < 3 then raise exception 'a notice''s writes were not logged'; end if;
  raise notice 'a notice reaches only its audience, on its platform and versions, while shown and holding, and only an admin writes it';
end $$;
rollback;
