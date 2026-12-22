-- Fails (raises) when a device stops being its owner's alone: a browser's address must name a push
-- service, a guest registers only through the site (as guest_registrar, never anon), manages its
-- device only with its secret and keeps a string only as its sound, signing in moves a guest's
-- choices to an account that has none, a member reads their own devices but never an address, a test is
-- limited to one a minute, deliveries are the worker's, signing out keeps the device muted, and the old
-- push service hears which of its tokens are registered here and nothing more. A
-- developer reads every device but never its address or city, and only an admin turns one off,
-- forgets one, or edits a title. A city's zone is one Intl knows, fcm is no kind of device, and an
-- account keeps at most 20 devices and 100 settings, each a notification's or an email's.
-- Everything is made for the test and rolled back with it.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000061', 'notify-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000062', 'notify-other@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000063', 'notify-developer@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000064', 'notify-admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000065', 'notify-capped@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'developer' where id = '00000000-0000-4000-8000-000000000063';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000064';

do $$
declare
  member constant uuid := '00000000-0000-4000-8000-000000000061';
  other constant uuid := '00000000-0000-4000-8000-000000000062';
  developer constant uuid := '00000000-0000-4000-8000-000000000063';
  admin constant uuid := '00000000-0000-4000-8000-000000000064';
  capped constant uuid := '00000000-0000-4000-8000-000000000065';
  zone text;
  state text;
  phone constant text := 'apns-token-for-the-check-0001';
  made jsonb;
  device uuid;
  secret text;
  n integer;
  refused boolean;
  retired text;
  announcement uuid;
  once uuid;
begin
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  -- A guest registers through the site, which limits each caller and calls as guest_registrar.
  refused := false;
  begin
    perform public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a guest registered a device without the site'; end if;

  execute 'set local role guest_registrar';
  perform set_config('request.jwt.claims', '{"role":"guest_registrar"}', true);

  refused := false;
  begin
    perform public.register_notification_device('web', 'https://evil.example/push/1', 'Browser',
      p_keys => '{"p256dh": "x", "auth": "y"}');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a browser address that names no push service was kept'; end if;

  made := public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production');
  device := (made->>'id')::uuid;
  secret := made->>'secret';
  if device is null or secret is null then raise exception 'a guest device was not given its id and secret'; end if;

  -- An Android phone registers by its FCM token, with no environment.
  made := public.register_notification_device('fcm', 'fcm-token-for-the-check-0001', 'Android');
  if made->>'id' is null or made->>'secret' is null then
    raise exception 'an Android device was not given its id and secret';
  end if;
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  refused := false;
  begin
    perform public.set_notification_device(device, 'not the secret', p_settings => '{"notify.prayer.noon": false}');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a guest device was changed without its secret'; end if;
  refused := false;
  begin
    perform public.set_notification_device(device, secret, p_settings => '{"notify.prayer.noon": "yes"}');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a guest kept a string as a switch'; end if;
  refused := false;
  begin
    perform public.set_notification_device(device, secret, p_settings => '{"practice.midpoint": 1}');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a guest kept the midpoint as other than true or false'; end if;
  perform public.set_notification_device(device, secret,
    p_settings => '{"notify.prayer.noon": false, "notify.prayer.lead": 15, "notify.sound": "oud-reminder", "practice.midpoint": true}',
    p_place => '{"label": "Tucson, AZ, USA", "latitude": 32.2, "longitude": -110.9, "timeZone": "America/Phoenix"}');

  refused := false;
  begin
    perform 1 from public.notification_devices;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a reader without a sign-in read the devices'; end if;
  -- The old push service asks, with no sign-in, which of its tokens are registered here, and
  -- hears only the ones that are.
  select count(*) into n from public.apns_addresses_known(array[phone, 'apns-token-nobody-has']) k
    where k = phone;
  if n <> 1 then raise exception 'the old service was not told the phone is registered here'; end if;
  select count(*) into n from public.apns_addresses_known(array['apns-token-nobody-has']);
  if n <> 0 then raise exception 'the old service was told of a token no device here carries'; end if;

  -- Signing in on the device: it becomes the member's, and its choices theirs.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
  made := public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production',
    p_device => device, p_secret => secret);
  if made->>'secret' is not null then raise exception 'a device that proved its secret was given another'; end if;
  select count(*) into n from public.notification_devices where id = device;
  if n <> 1 then raise exception 'a member did not read their own device'; end if;
  select count(*) into n from public.preferences where key in ('notify.prayer.noon', 'notify.prayer.lead', 'notify.sound');
  if n <> 3 then raise exception 'a guest''s choices did not move to the account'; end if;

  refused := false;
  begin
    perform address from public.notification_devices;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member read a device''s push address'; end if;
  select count(*) into n from public.notification_deliveries;
  if n <> 0 then raise exception 'a member read the deliveries'; end if;

  perform public.send_test_notification(device, 'prayer.noon');
  refused := false;
  begin
    perform public.send_test_notification(device, 'prayer.noon');
  exception when program_limit_exceeded then refused := true;
  end;
  if not refused then raise exception 'two tests went to one device in a minute'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  select count(*) into n from public.notification_devices;
  if n <> 0 then raise exception 'a member read someone else''s device'; end if;
  refused := false;
  begin
    perform public.send_test_notification(device, 'prayer.noon');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member sent a test to someone else''s device'; end if;

  -- A developer reads every device and its deliveries, but no address, and changes nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', developer, 'role', 'authenticated')::text, true);
  select count(*) into n from public.notification_devices where id = device;
  if n <> 1 then raise exception 'a developer did not read a member''s device'; end if;
  select count(*) into n from public.notification_deliveries where device_id = device;
  if n <> 1 then raise exception 'a developer did not read a device''s deliveries'; end if;
  refused := false;
  begin
    perform address from public.notification_devices;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer read a device''s push address'; end if;
  refused := false;
  begin
    perform latitude from public.notification_devices;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer read a device''s city'; end if;
  refused := false;
  begin
    perform public.admin_set_notification_device(device, false);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer turned a device off'; end if;
  refused := false;
  begin
    perform public.save_notification_template('prayer.dawn', 'Dawn');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer edited a notification'; end if;

  -- An admin turns the device off, which cancels what waits for it, and edits a title and back.
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  perform public.admin_set_notification_device(device, false);
  execute 'reset role';
  select count(*) into n from public.notification_deliveries where device_id = device and status = 'pending';
  if n <> 0 then raise exception 'turning a device off left its deliveries waiting'; end if;
  -- Its owner's app launching, signed in, registers it again and takes it back on.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
  perform public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production');
  -- A member cannot look people up, as the announcement composer does.
  refused := false;
  begin
    perform public.announcement_people('notify');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member looked people up by name'; end if;
  execute 'reset role';
  select count(*) into n from public.notification_devices where id = device and enabled;
  if n <> 1 then raise exception 'the owner''s launch did not unmute the device'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  perform public.admin_set_notification_device(device, true);
  perform public.save_notification_template('prayer.dawn', '  Dawn soon  ');
  select count(*) into n from public.notification_templates where stream = 'prayer.dawn' and title = 'Dawn soon';
  if n <> 1 then raise exception 'an admin''s title was not kept'; end if;
  perform public.save_notification_template('prayer.dawn', '  Dawn soon  ', '{countdown}, at {time}');
  select count(*) into n from public.notification_templates
  where stream = 'prayer.dawn' and title = 'Dawn soon' and body = '{countdown}, at {time}';
  if n <> 1 then raise exception 'an admin''s body was not kept'; end if;
  perform public.save_notification_template('prayer.dawn', null, null, '  Dawn is here ({time})  ');
  select count(*) into n from public.notification_templates
  where stream = 'prayer.dawn' and title is null and body is null and due = 'Dawn is here ({time})';
  if n <> 1 then raise exception 'an admin''s If due alone was not kept'; end if;
  perform public.save_notification_template('prayer.noon', p_due_title => ' Noon is here ',
    p_friday_greeting => ' Blessed Friday ');
  select count(*) into n from public.notification_templates
  where stream = 'prayer.noon' and title is null and due_title = 'Noon is here'
    and friday_greeting = 'Blessed Friday';
  if n <> 1 then raise exception 'an admin''s title if due and greeting were not kept'; end if;
  perform public.save_notification_template('prayer.noon');
  select count(*) into n from public.notification_templates where stream = 'prayer.noon';
  if n <> 0 then raise exception 'no parts did not return noon to its defaults'; end if;
  perform public.save_notification_template('prayer.dawn', '', null, ' ');
  select count(*) into n from public.notification_templates where stream = 'prayer.dawn';
  if n <> 0 then raise exception 'empty parts did not return the stream to its defaults'; end if;

  -- Signing out on the device: a guest again, muted.
  execute 'set local role guest_registrar';
  perform set_config('request.jwt.claims', '{"role":"guest_registrar"}', true);
  made := public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production');
  execute 'reset role';
  select count(*) into n from public.notification_devices
  where id = device and user_id is null and not enabled and settings = '{}'::jsonb;
  if n <> 1 then raise exception 'signing out did not leave the device a muted guest'; end if;

  -- Signing in on it again: the account's, and no longer muted.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
  perform public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production',
    p_device => device, p_secret => made->>'secret');
  execute 'reset role';
  select count(*) into n from public.notification_devices
  where id = device and user_id = member and enabled;
  if n <> 1 then raise exception 'signing in did not unmute the device'; end if;

  -- And out once more, before the guest forgets it.
  execute 'set local role guest_registrar';
  perform set_config('request.jwt.claims', '{"role":"guest_registrar"}', true);
  made := public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production');
  execute 'reset role';
  select count(*) into n from public.notification_devices where id = device and user_id is null and not enabled;
  if n <> 1 then raise exception 'signing out again did not mute the device'; end if;

  execute 'set local role anon';
  perform public.remove_notification_device(device, made->>'secret');
  execute 'reset role';
  select count(*) into n from public.notification_devices where id = device;
  if n <> 0 then raise exception 'a guest could not forget its device'; end if;

  -- An admin forgets a device that is not theirs.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
  device := (public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production')->>'id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  perform public.admin_remove_notification_device(device);
  execute 'reset role';
  select count(*) into n from public.notification_devices where id = device;
  if n <> 0 then raise exception 'an admin could not forget a device'; end if;
  -- A browser's key material must be the size a push subscription's is.
  execute 'set local role guest_registrar';
  perform set_config('request.jwt.claims', '{"role":"guest_registrar"}', true);
  refused := false;
  begin
    perform public.register_notification_device('web', 'https://fcm.googleapis.com/fcm/send/short-keys', 'Browser',
      p_keys => '{"p256dh": "x", "auth": "y"}');
  exception when check_violation then refused := true;
  end;
  execute 'reset role';
  if not refused then raise exception 'a browser with a stub of a key was registered'; end if;

  -- A paused stream returns on resume; a sent delivery stays sent; an unfinished claim is claimed
  -- again once it is old; a finish applies once.
  device := (public.register_notification_device('apns', phone, 'iPhone', p_environment => 'production')->>'id')::uuid;
  perform public.plan_notification_deliveries(device, 'a', now() + interval '2 days',
    jsonb_build_array(jsonb_build_object('stream', 'prayer.noon', 'key', 'recover', 'due_at', now() + interval '1 hour',
      'expires_at', now() + interval '2 hours', 'payload', '{}'::jsonb)));
  perform public.plan_notification_deliveries(device, 'b', now() + interval '2 days', '[]');
  select count(*) into n from public.notification_deliveries where device_id = device and status = 'cancelled';
  if n <> 1 then raise exception 'pausing did not cancel what was planned'; end if;
  perform public.plan_notification_deliveries(device, 'c', now() + interval '2 days',
    jsonb_build_array(jsonb_build_object('stream', 'prayer.noon', 'key', 'recover', 'due_at', now() + interval '1 hour',
      'expires_at', now() + interval '2 hours', 'payload', '{}'::jsonb)));
  select count(*) into n from public.notification_deliveries where device_id = device and status = 'pending';
  if n <> 1 then raise exception 'resuming did not restore what pausing cancelled'; end if;

  update public.notification_deliveries set due_at = now() - interval '1 minute' where device_id = device;
  select count(*) into n from public.claim_notification_deliveries(500) c where c.device_id = device;
  if n <> 1 then raise exception 'a due delivery was not claimed'; end if;
  select count(*) into n from public.claim_notification_deliveries(500) c where c.device_id = device;
  if n <> 0 then raise exception 'a claimed delivery was claimed again at once'; end if;
  update public.notification_deliveries set claimed_at = now() - interval '11 minutes' where device_id = device;
  select count(*) into n from public.claim_notification_deliveries(500) c where c.device_id = device;
  if n <> 1 then raise exception 'an abandoned claim was never recovered'; end if;
  -- The worker that held the claim before it was recovered finishes nothing with it.
  if public.finish_notification_delivery((select id from public.notification_deliveries where device_id = device),
      now() - interval '11 minutes', 'sent') then
    raise exception 'a claim that was taken again finished the delivery';
  end if;
  if not public.finish_notification_delivery((select id from public.notification_deliveries where device_id = device),
      (select claimed_at from public.notification_deliveries where device_id = device), 'sent') then
    raise exception 'a claimed delivery could not be finished';
  end if;
  if public.finish_notification_delivery((select id from public.notification_deliveries where device_id = device),
      now(), 'sent') then
    raise exception 'a delivery was finished twice';
  end if;
  perform public.plan_notification_deliveries(device, 'd', now() + interval '2 days',
    jsonb_build_array(jsonb_build_object('stream', 'prayer.noon', 'key', 'recover', 'due_at', now() + interval '1 hour',
      'expires_at', now() + interval '2 hours', 'payload', '{}'::jsonb)));
  select count(*) into n from public.notification_deliveries where device_id = device and status = 'sent';
  if n <> 1 then raise exception 'a sent delivery was planned again'; end if;

  -- A plan is its owner's: one read before the device changed hands writes nothing and leaves the
  -- device to be planned again, and a change of hands cancels what was waiting for the last owner.
  declare
    held timestamptz := (select owned_since from public.notification_devices where id = device);
  begin
    if public.plan_notification_deliveries(device, 'g', now() + interval '2 days',
        jsonb_build_array(jsonb_build_object('stream', 'prayer.noon', 'key', 'owner-check', 'due_at', now() + interval '3 hours',
          'expires_at', now() + interval '4 hours', 'payload', '{}'::jsonb)), held) <> 1 then
      raise exception 'a plan for the device''s present owner was not written';
    end if;
    update public.notification_devices set owned_since = held + interval '1 second' where id = device;
    if exists (select 1 from public.notification_deliveries where device_id = device and key = 'owner-check' and status = 'pending') then
      raise exception 'a device that changed hands kept what was planned for its last owner';
    end if;
    if (select plan_hash from public.notification_devices where id = device) is not null then
      raise exception 'a device that changed hands kept its last owner''s plan';
    end if;
    if public.plan_notification_deliveries(device, 'h', now() + interval '2 days',
        jsonb_build_array(jsonb_build_object('stream', 'prayer.noon', 'key', 'owner-check', 'due_at', now() + interval '3 hours',
          'expires_at', now() + interval '4 hours', 'payload', '{}'::jsonb)), held) <> 0
      or exists (select 1 from public.notification_deliveries where device_id = device and key = 'owner-check' and status = 'pending')
      or (select plan_hash from public.notification_devices where id = device) is not null then
      raise exception 'a plan read for the last owner was written';
    end if;
  end;

  -- A stream that is none of them may not be planned, the retired ones among them: the prayers'
  -- review and the day's challenge.
  foreach retired in array array['prayer.review', 'day.challenge'] loop
    refused := false;
    begin
      perform public.plan_notification_deliveries(device, 'f', now() + interval '2 days',
        jsonb_build_array(jsonb_build_object('stream', retired, 'key', retired || ':check',
          'due_at', now() + interval '1 hour', 'expires_at', now() + interval '2 hours', 'payload', '{}'::jsonb)));
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'a delivery was planned on %, no stream', retired; end if;
  end loop;

  -- The day's words: a developer replaces a day that has not gone out, with a verse that has a
  -- note, and the day is then theirs, not the model's; a member cannot, and a past day stays as
  -- it went.
  execute 'reset role';
  insert into public.quran_verse_notes (verse_id, chapter_number, verse_number, gist, model)
  values ('1:1', 1, 1, 'check', 'check') on conflict do nothing;
  delete from public.quran_verse_notes where verse_id = '1:2';
  -- The worker wrote the day first, so the developer's words replace a model's.
  insert into public.quran_days (date, theme, verse_id, reminder, model, prompt_version)
  values (current_date + 1, 'Worker', '1:1', repeat('A model reminder. ', 4), 'check-model', 'check')
  on conflict (date) do update set model = excluded.model, prompt_version = excluded.prompt_version,
    edited_at = null;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
  refused := false;
  begin
    perform public.save_quran_day(current_date + 1, 'Patience', '1:1', 'Steady today', repeat('A plain reminder. ', 4));
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member replaced a day'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', developer, 'role', 'authenticated')::text, true);
  perform public.save_quran_day(current_date + 1, '  Patience  ', '1:1', 'Steady today', repeat('A plain reminder. ', 4));
  select count(*) into n from public.quran_days
  where date = current_date + 1 and theme = 'Patience' and edited_at is not null
    and model = 'developer' and prompt_version = 'edited';
  if n <> 1 then raise exception 'a developer''s day was not kept as theirs'; end if;
  refused := false;
  begin
    perform public.save_quran_day(current_date - 2, 'Patience', '1:1', 'Steady today', repeat('A plain reminder. ', 4));
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a day that went out was replaced'; end if;
  refused := false;
  begin
    perform public.save_quran_day(current_date + 1, 'Patience', '1:2', 'Steady today', repeat('A plain reminder. ', 4));
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a day took a verse with no note'; end if;

  -- Announcements: a developer reads but does not publish; an admin publishes and withdraws, and
  -- withdrawing cancels what has not gone.
  refused := false;
  begin
    perform public.publish_notification_announcement('News', 'Something new.');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer published an announcement'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  announcement := public.publish_notification_announcement('  News  ', 'Something new.', '/apps',
    'Get the app', p_audience => '{"who":"members","regions":["europe"]}'::jsonb);
  select count(*) into n from public.notification_announcements
  where id = announcement and title = 'News' and action_href = '/apps' and action_label = 'Get the app'
    and audience->>'who' = 'members';
  if n <> 1 then raise exception 'an admin''s announcement was not kept'; end if;
  refused := false;
  begin
    perform public.publish_notification_announcement('News', 'Body', 'javascript:alert(1)');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a call to action took a link that is not a page or https'; end if;
  -- Channels: an email alone keeps its own subject and letter; with no channel, nothing is kept.
  announcement := public.publish_notification_announcement('Email only', 'The letter.', p_by_email => true,
    p_by_push => false, p_email_subject => 'Email only', p_email_title => 'A heading',
    p_email_body => 'The letter.', p_email_action_href => '/apps', p_email_action_label => 'Get the app');
  select count(*) into n from public.notification_announcements
  where id = announcement and not by_push and by_email and email_title = 'A heading' and email_action_label = 'Get the app';
  if n <> 1 then raise exception 'an email-only announcement was not kept as written'; end if;
  refused := false;
  begin
    perform public.publish_notification_announcement('Nowhere', 'Nothing.', p_by_push => false);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an announcement with no channel was kept'; end if;
  -- A publish carries the composer's id: sent again, it answers with the announcement the first
  -- send made and writes no second; without an id, each send is its own.
  once := public.publish_notification_announcement('Once', 'Only once.',
    p_request => '00000000-0000-4000-8000-0000000000a1');
  if public.publish_notification_announcement('Once', 'Only once.',
    p_request => '00000000-0000-4000-8000-0000000000a1') is distinct from once then
    raise exception 'a publish sent twice under one id made two announcements';
  end if;
  select count(*) into n from public.notification_announcements
  where request_id = '00000000-0000-4000-8000-0000000000a1';
  if n <> 1 then raise exception 'a publish sent twice under one id was kept % times', n; end if;
  -- The composer's reach counts by the audience: a guest-only audience reaches no inbox.
  select emails into n from public.announcement_reach('{"who":"guests"}'::jsonb);
  if n <> 0 then raise exception 'a guest audience reached an inbox'; end if;
  -- By name: the reach counts the people chosen alone, someone no account is reaches nothing, and
  -- the composer's table finds a person by a few letters of their email.
  select devices + emails into n from public.announcement_reach(
    '{"people":["00000000-0000-4000-8000-0000000000ff"]}'::jsonb);
  if n <> 0 then raise exception 'an audience naming no account reached someone'; end if;
  select count(*) into n from public.announcement_people('notify-oth') f where f.id = other;
  if n <> 1 then raise exception 'the composer did not find a person by their email'; end if;
  -- A device whose owner turned Announcements off is not counted, though the owner is named: an
  -- iPhone of the other account's own, counted, then not once Announcements are off.
  execute 'reset role';
  insert into public.notification_devices (user_id, kind, address, label, secret_hash, environment, app_version)
    values (other, 'apns', 'apns-token-for-the-check-0002', 'iPhone', '\x00', 'production', '4.5 (2998)');
  execute 'set local role authenticated';
  select devices into n from public.announcement_reach(jsonb_build_object('people', jsonb_build_array(other)));
  if n < 1 then raise exception 'the reach missed the device of the person named'; end if;
  -- Versions narrow the app by what it reported: "before 4.6" (up to 4.5) takes 4.5 (2998), up
  -- to 4.4 does not, and the composer names 4.5 among the versions in use.
  select devices into n from public.announcement_reach(jsonb_build_object('people', jsonb_build_array(other),
    'versions', '{"max":"4.5"}'::jsonb));
  if n <> 1 then raise exception 'the reach missed an app within the versions'; end if;
  select devices into n from public.announcement_reach(jsonb_build_object('people', jsonb_build_array(other),
    'versions', '{"min":"4.1","max":"4.4"}'::jsonb));
  if n <> 0 then raise exception 'the reach counted an app past the versions'; end if;
  select count(*) into n from public.announcement_app_versions() v where v.version = '4.5';
  if n <> 1 then raise exception 'the versions in use missed the app''s own'; end if;
  execute 'reset role';
  insert into public.preferences (user_id, key, value) values (other, 'notify.announcements', 'false'::jsonb)
    on conflict (user_id, key) do update set value = excluded.value;
  execute 'set local role authenticated';
  select devices into n from public.announcement_reach(jsonb_build_object('people', jsonb_build_array(other)));
  if n <> 0 then raise exception 'the reach counted a device whose owner turned announcements off'; end if;
  select count(*) into n from public.announcement_people('notify-other') f where f.id = other and f.muted and f.ios = 0;
  if n <> 1 then raise exception 'the composer''s table did not say the person turned announcements off'; end if;
  execute 'reset role';
  delete from public.preferences where user_id = other and key = 'notify.announcements';
  delete from public.notification_devices where address = 'apns-token-for-the-check-0002';
  execute 'set local role authenticated';
  execute 'reset role';
  insert into public.notification_deliveries (device_id, stream, key, due_at, expires_at)
  values (device, 'announcements', 'announcements:' || announcement, now(), now() + interval '1 day');
  execute 'set local role authenticated';
  perform public.withdraw_notification_announcement(announcement);
  select count(*) into n from public.notification_deliveries
  where key = 'announcements:' || announcement and status = 'cancelled';
  if n <> 1 then raise exception 'withdrawing an announcement left it waiting'; end if;
  -- Activity is grouped by the database: the announcement's delivery is one row, counted as it
  -- stands with the device it went to, for a developer or above; a member gets no row.
  select count(*) into n from public.notification_activity('cancelled') a
  where a.key = 'announcements:' || announcement and not a.test and a.devices = 1
    and (a.counts->>'cancelled')::integer = 1 and jsonb_array_length(a.sample) = 1
    and a.sample->0->>'device' = device::text;
  if n <> 1 then raise exception 'activity did not group the announcement''s delivery'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
  select count(*) into n from public.notification_activity();
  if n <> 0 then raise exception 'a member read the notifications'' activity'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  execute 'reset role';

  -- An email's unsubscribe link: whoever holds its token turns that member's Updates email off,
  -- signed out; a wrong token changes nothing, and the token itself is never stored.
  insert into public.preferences (user_id, key, value) values (member, 'email.announcements', 'true'::jsonb)
  on conflict (user_id, key) do update set value = excluded.value;
  insert into public.notification_emails (announcement_id, user_id, status, unsubscribe_hash)
  values (announcement, member, 'sent', public.notification_secret_hash(repeat('t', 43)));
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  if public.unsubscribe_email(repeat('u', 43)) then raise exception 'a wrong token unsubscribed someone'; end if;
  if not public.unsubscribe_email(repeat('t', 43)) then raise exception 'an email''s token did not unsubscribe'; end if;
  execute 'reset role';
  select count(*) into n from public.preferences
  where user_id = member and key = 'email.announcements' and value = 'false'::jsonb;
  if n <> 1 then raise exception 'unsubscribing left the Updates email on'; end if;
  -- A day's email unsubscribes from the day's words, and leaves announcements as they are.
  insert into public.notification_emails (day, user_id, status, unsubscribe_hash)
  values (current_date, member, 'sent', public.notification_secret_hash(repeat('d', 43)));
  delete from public.preferences where user_id = member and key = 'email.announcements';
  execute 'set local role anon';
  if not public.unsubscribe_email(repeat('d', 43)) then raise exception 'a day email''s token did not unsubscribe'; end if;
  execute 'reset role';
  select count(*) into n from public.preferences
  where user_id = member and key = 'email.day.verse' and value = 'false'::jsonb;
  if n <> 1 then raise exception 'a day email''s unsubscribe left the day''s words on'; end if;
  select count(*) into n from public.preferences where user_id = member and key = 'email.announcements';
  if n <> 0 then raise exception 'a day email''s unsubscribe touched announcements'; end if;
  -- A prayer's email unsubscribes from prayer emails alone.
  insert into public.notification_emails (key, user_id, status, unsubscribe_hash)
  values ('prayer.noon:' || current_date, member, 'sent', public.notification_secret_hash(repeat('p', 43)));
  execute 'set local role anon';
  if not public.unsubscribe_email(repeat('p', 43)) then raise exception 'a prayer email''s token did not unsubscribe'; end if;
  execute 'reset role';
  select count(*) into n from public.preferences
  where user_id = member and key = 'email.prayer' and value = 'false'::jsonb;
  if n <> 1 then raise exception 'a prayer email''s unsubscribe left prayer emails on'; end if;
  select count(*) into n from public.preferences where user_id = member and key = 'email.fasting';
  if n <> 0 then raise exception 'a prayer email''s unsubscribe touched fasting'; end if;
  -- Activity is one log of pushes and emails: the announcement's email joins its push in one row,
  -- the day's email and the prayer's are rows of their own, and a channel narrows the log.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', developer, 'role', 'authenticated')::text, true);
  select count(*) into n from public.notification_activity() a
  where a.key = 'announcements:' || announcement and a.devices = 2
    and (a.channels->>'ios')::integer = 1 and (a.channels->>'email')::integer = 1;
  if n <> 1 then raise exception 'activity did not join an announcement''s email to its push'; end if;
  select count(*) into n from public.notification_activity() a
  where (a.key = 'day.verse:' || current_date and a.stream = 'day.verse')
    or (a.key = 'prayer.noon:' || current_date and a.stream = 'prayer.noon');
  if n <> 2 then raise exception 'activity did not list the emails of the day and of a prayer'; end if;
  select count(*) into n from public.notification_activity(p_channel => 'email') a
  where a.channels ? 'ios';
  if n <> 0 then raise exception 'activity narrowed to email still counted a push'; end if;
  execute 'reset role';
  -- The link at an email's foot reads and sets every kind of email for its member, signed out; a
  -- wrong token reads nothing, and a key that is no kind of email is refused.
  execute 'set local role anon';
  if public.email_choices(repeat('u', 43)) is not null then raise exception 'a wrong token read someone''s emails'; end if;
  if (public.email_choices(repeat('p', 43)) ->> 'email.prayer') <> 'false' then
    raise exception 'an email''s token did not read its member''s choices';
  end if;
  if not public.set_email_choice(repeat('p', 43), 'email.fasting', true) then
    raise exception 'an email''s token did not set a kind of email';
  end if;
  if public.set_email_choice(repeat('p', 43), 'notify.prayer', true) then
    raise exception 'an email''s token set a choice that is not an email';
  end if;
  if public.set_email_choice(repeat('p', 43), 'email.day.reminder', true) then
    raise exception 'an email''s token set the daily reminder, which is no kind of email';
  end if;
  if public.set_email_choice(repeat('u', 43), 'email.fasting', false) then
    raise exception 'a wrong token set someone''s emails';
  end if;
  execute 'reset role';
  select count(*) into n from public.preferences
  where user_id = member and key = 'email.fasting' and value = 'true'::jsonb;
  if n <> 1 then raise exception 'the email choice did not hold'; end if;
  select count(*) into n from public.preferences where user_id = member and key = 'notify.prayer';
  if n <> 0 then raise exception 'an email''s token reached a push choice'; end if;

  -- A guest's city keeps a zone Intl knows: UTC or Area/Location, never Factory or an alias.
  execute 'set local role guest_registrar';
  perform set_config('request.jwt.claims', '{"role":"guest_registrar"}', true);
  made := public.register_notification_device('apns', 'apns-token-for-the-zone-check', 'iPhone', p_environment => 'production');
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  foreach zone in array array['Factory', 'posix/America/Phoenix', 'right/UTC', 'EST5EDT', 'Not/AZone'] loop
    refused := false;
    begin
      perform public.set_notification_device((made->>'id')::uuid, made->>'secret',
        p_place => jsonb_build_object('label', 'Somewhere', 'latitude', 1, 'longitude', 1, 'timeZone', zone));
    exception when invalid_parameter_value then refused := true;
    end;
    if not refused then raise exception 'a guest''s city kept the time zone %', zone; end if;
  end loop;
  perform public.set_notification_device((made->>'id')::uuid, made->>'secret',
    p_place => '{"label": "Greenwich", "latitude": 51.5, "longitude": 0, "timeZone": "UTC"}');
  -- A kind no sender serves is refused.
  execute 'set local role guest_registrar';
  perform set_config('request.jwt.claims', '{"role":"guest_registrar"}', true);
  refused := false;
  begin
    perform public.register_notification_device('gcm', 'gcm-token-for-the-check-0001', 'Android');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a device of no known kind was registered'; end if;

  -- An account keeps at most 20 devices; one it has registers again.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', capped, 'role', 'authenticated')::text, true);
  for n in 1..20 loop
    perform public.register_notification_device('apns', 'apns-token-for-the-cap-' || lpad(n::text, 4, '0'), 'iPhone',
      p_environment => 'production');
  end loop;
  perform public.register_notification_device('apns', 'apns-token-for-the-cap-0001', 'iPhone', p_environment => 'production');
  state := null;
  begin
    perform public.register_notification_device('apns', 'apns-token-for-the-cap-0021', 'iPhone', p_environment => 'production');
  exception when others then state := sqlstate;
  end;
  if state is distinct from '54000' then raise exception 'a 21st device was registered (%)', state; end if;

  -- And at most 100 settings, each a notification's or an email's; one it has changes freely.
  refused := false;
  begin
    perform public.set_preference('reader.theme', '"dark"'::jsonb);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a setting that is no notification''s or email''s was kept'; end if;
  -- The afternoon at the midpoint is the one other setting, and only as true or false.
  perform public.set_preference('practice.midpoint', 'true'::jsonb);
  refused := false;
  begin
    perform public.set_preference('practice.midpoint', '"yes"'::jsonb);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'the midpoint was kept as other than true or false'; end if;
  refused := false;
  begin
    perform public.set_preference('practice.other', 'true'::jsonb);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a practice setting other than the midpoint was kept'; end if;
  -- The midpoint above is one of the hundred.
  for n in 1..99 loop
    perform public.set_preference('notify.check.k' || n, 'true'::jsonb);
  end loop;
  perform public.set_preference('notify.check.k1', 'false'::jsonb);
  state := null;
  begin
    perform public.set_preference('notify.check.k101', 'true'::jsonb);
  exception when others then state := sqlstate;
  end;
  if state is distinct from '54000' then raise exception 'a 101st setting was kept (%)', state; end if;
  execute 'reset role';

  raise notice 'a device is its owner''s alone, a guest proves itself, choices move at sign-in, tests are limited, developers read and admins manage';
end $$;
rollback;
