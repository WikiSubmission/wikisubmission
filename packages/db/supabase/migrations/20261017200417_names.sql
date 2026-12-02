-- One set of names before launch (docs/Audits/2026-10-17-launch-audit.md, section H, and findings 16,
-- 19 and 35). Every caller changes with it; the rename manifest of the launch work lists them.
--
-- - Devices are devices: notification_endpoints is notification_devices, a delivery's endpoint_id
--   its device_id, and the RPCs say device. The admin's two are admin_set_notification_device and
--   admin_remove_notification_device.
-- - The Graphics tool's tables are graphics_prompts and graphics_runs.
-- - Every parameter of a function the clients call by name takes p_. has_role keeps its own, since
--   the policies call it.
-- - set_display_name goes: set_member sets a person's own display name.
-- - Stored values: the Updates stream is announcements and prayer.sunrise is sunrise, in every
--   preference, guest setting and delivery; enum values are snake case (two religions); fcm is no
--   longer a kind of device, since nothing sends to it.
-- - The content tables' values (ai_sources.kind singular, communities.area snake case) are edited
--   in production, not here: their checks name the new values and hold for every row written from
--   now on (not valid), and the operator's pnpm db prod:run rewrites the stored rows.
-- - Limits: an account keeps at most 100 preferences, every key notify.* or email.*, and at most 20
--   devices. A time zone is UTC or an Area/Location name, never Factory or posix/ and right/
--   aliases, which the worker's Intl refuses.
-- - Below contributor, a person joins only a published community.
-- - The older functions run with an empty search_path.

/* Renamed tables keep their constraints', indexes' and triggers' names in step. */

alter table public.notification_endpoints rename to notification_devices;
alter table public.notification_deliveries rename column endpoint_id to device_id;
alter table public.artwork_prompts rename to graphics_prompts;
alter table public.artwork_generations rename to graphics_runs;

do $$
declare
  r record;
begin
  for r in
    select c.conrelid::regclass as rel, c.conname,
      replace(replace(replace(replace(c.conname,
        'notification_endpoints', 'notification_devices'),
        'notification_deliveries_endpoint_id', 'notification_deliveries_device_id'),
        'artwork_prompts', 'graphics_prompts'),
        'artwork_generations', 'graphics_runs') as renamed
    from pg_constraint c
    where c.conrelid in ('public.notification_devices'::regclass, 'public.notification_deliveries'::regclass,
      'public.graphics_prompts'::regclass, 'public.graphics_runs'::regclass)
  loop
    if r.renamed <> r.conname then
      execute format('alter table %s rename constraint %I to %I', r.rel, r.conname, r.renamed);
    end if;
  end loop;
  -- Indexes that back no constraint; a constraint's index took its new name above.
  for r in
    select i.relname,
      replace(replace(replace(i.relname,
        'notification_endpoints', 'notification_devices'),
        'artwork_prompts', 'graphics_prompts'),
        'artwork_generations', 'graphics_runs') as renamed
    from pg_index x
    join pg_class i on i.oid = x.indexrelid
    where x.indrelid in ('public.notification_devices'::regclass, 'public.graphics_prompts'::regclass,
      'public.graphics_runs'::regclass)
  loop
    if r.renamed <> r.relname then
      execute format('alter index public.%I rename to %I', r.relname, r.renamed);
    end if;
  end loop;
end
$$;

alter trigger notification_endpoints_guest_admission on public.notification_devices
  rename to notification_devices_guest_admission;
alter trigger artwork_prompts_record_changes on public.graphics_prompts rename to graphics_prompts_record_changes;
alter trigger artwork_prompts_refuse_truncate on public.graphics_prompts rename to graphics_prompts_refuse_truncate;
alter trigger artwork_prompts_touch on public.graphics_prompts rename to graphics_prompts_touch;
alter policy "Developers edit artwork prompts" on public.graphics_prompts rename to "Developers edit Graphics prompts";
alter policy "Developers read artwork prompts" on public.graphics_prompts rename to "Developers read Graphics prompts";
alter policy "Developers read artwork runs" on public.graphics_runs rename to "Developers read Graphics runs";

comment on table public.notification_devices is 'A phone or browser that takes notifications: its push address, its owner (null for a guest), and a guest''s own choices and city. Runtime data, written only through the notification functions.';
comment on table public.graphics_prompts is 'The Graphics tool''s prompts: the house prompt and the kinds beneath it. Content; edited by developers.';
comment on table public.graphics_runs is 'Every Graphics run: the prompt sent and, once kept, where its picture is stored. Runtime data; written by the ai service.';
comment on column public.graphics_runs.image_path is 'Where the picture is stored in the public artwork bucket, written by the ai service when it draws. The public link is the backend''s /storage/v1/object/public/artwork/ plus this.';

-- The change log names a renamed content table by its new name, so a row's history stays whole.
update public.content_changes set table_name = 'graphics_prompts' where table_name = 'artwork_prompts';

/* Stored values. */

-- No sender ever served fcm, so no device of that kind does anything.
delete from public.notification_devices where kind = 'fcm';
alter table public.notification_devices drop constraint notification_devices_kind_check;
alter table public.notification_devices add constraint notification_devices_kind_check
  check (kind in ('apns', 'web'));

-- The Updates stream is announcements, and sunrise is a stream of its own name.
update public.preferences set key = 'notify.announcements' where key = 'notify.updates';
update public.preferences set key = 'email.announcements' where key = 'email.updates';
update public.preferences set key = 'notify.sunrise' where key = 'notify.prayer.sunrise';
update public.notification_devices set settings = (
    select coalesce(jsonb_object_agg(case s.key
        when 'notify.updates' then 'notify.announcements'
        when 'notify.prayer.sunrise' then 'notify.sunrise'
        else s.key end, s.value), '{}'::jsonb)
    from jsonb_each(settings) s)
  where settings ?| array['notify.updates', 'notify.prayer.sunrise'];
update public.notification_deliveries set stream = 'announcements', key = 'announcements:' || substr(key, 9)
  where stream = 'updates' and key like 'updates:%';
update public.notification_deliveries set stream = 'announcements' where stream = 'updates';
update public.notification_deliveries set stream = 'sunrise', key = 'sunrise:' || substr(key, 16)
  where stream = 'prayer.sunrise' and key like 'prayer.sunrise:%';
update public.notification_deliveries set stream = 'sunrise' where stream = 'prayer.sunrise';

-- A planned delivery names one of the streams; a test names what it tests.
alter table public.notification_deliveries add constraint notification_deliveries_stream_check check (
  case when test then stream ~ '^[a-z]+(\.[a-z]+)*$' and length(stream) <= 40
  else stream in ('prayer.dawn', 'sunrise', 'prayer.noon', 'prayer.afternoon', 'prayer.sunset',
    'prayer.night', 'fasting.month', 'fasting.begin', 'fasting.break', 'fasting.destiny', 'day.verse',
    'day.reminder', 'announcements') end
);

-- Snake case for enum values.
alter table public.profiles drop constraint profiles_religion_check;
update public.profiles set religion = replace(religion, '-', '_') where religion like '%-%';
alter table public.profiles add constraint profiles_religion_check check (religion in (
  'submitter', 'muslim', 'christian', 'christian_nontrinitarian', 'jewish', 'buddhist', 'hindu',
  'bahai', 'sikh', 'agnostic_atheist', 'undecided', 'other'));

-- Content: the checks hold every row written from now on; the stored rows are rewritten with
-- pnpm db prod:run, and the checks validated once they are.
alter table public.communities drop constraint communities_area_check;
alter table public.communities add constraint communities_area_check check (area in (
  '', 'united_states', 'canada', 'south_america', 'europe', 'middle_east', 'north_africa',
  'sub_saharan_africa', 'central_asia', 'south_asia', 'east_asia', 'australia', 'new_zealand')) not valid;
alter table public.ai_sources drop constraint ai_sources_kind_check;
alter table public.ai_sources add constraint ai_sources_kind_check check (kind in (
  'quran', 'recording', 'newsletter', 'appendix', 'file', 'book', 'post')) not valid;

-- A preference is a notification's or an email's.
alter table public.preferences drop constraint preferences_key_check;
alter table public.preferences add constraint preferences_key_check
  check (key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$');

/* Functions. The ones whose parameters are renamed are dropped and made again, with their grants. */

drop function public.announcement_reach(jsonb);
drop function public.claim_notification_deliveries(integer);
drop function public.community_history(text, integer);
drop function public.content_versions(text[]);
drop function public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb);
drop function public.link_contact(text, uuid);
drop function public.link_location(text, uuid);
drop function public.link_online_contact(text, uuid);
drop function public.member_ai_usage(uuid);
drop function public.member_notification_preferences(uuid);
drop function public.notices_for(text, text);
drop function public.plan_notification_deliveries(uuid, text, timestamptz, jsonb);
drop function public.publish_notification_announcement(text, text, text, text, boolean, jsonb);
drop function public.quran_chapter_words(integer, integer);
drop function public.quran_root(text);
drop function public.quran_root_verses(text, text, text, integer, integer);
drop function public.register_notification_endpoint(text, text, text, jsonb, text, text, text, boolean, uuid, text);
drop function public.remove_community(text);
drop function public.remove_contact(uuid);
drop function public.remove_location(uuid);
drop function public.remove_notice(uuid);
drop function public.remove_notification_device(uuid);
drop function public.remove_notification_endpoint(uuid, text);
drop function public.remove_online_community(text);
drop function public.reorder_online_communities(text[]);
drop function public.replace_quran_suggestions(jsonb, integer);
drop function public.save_community(text, jsonb, boolean);
drop function public.save_contact(text, jsonb, uuid);
drop function public.save_location(text, jsonb, uuid);
drop function public.save_meetup(text, jsonb, uuid);
drop function public.save_notice(uuid, text, text, text, jsonb, text, text, boolean, timestamptz, timestamptz);
drop function public.save_notification_template(text, text, text, text);
drop function public.save_online_community(text, jsonb, boolean);
drop function public.save_online_contact(text, jsonb);
drop function public.save_quran_day(date, text, text, text, text);
drop function public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[]);
drop function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid);
drop function public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[]);
drop function public.search_quran(text[], text, text, text, integer, integer);
drop function public.search_quran_documents(text[], text, integer);
drop function public.send_test_notification(uuid, text, text);
drop function public.set_display_name(text);
drop function public.set_member(uuid, jsonb);
drop function public.set_notice_published(uuid, boolean);
drop function public.set_notification_device(uuid, boolean);
drop function public.set_notification_endpoint(uuid, text, boolean, jsonb, jsonb, boolean);
drop function public.set_practice_place(text, double precision, double precision, text);
drop function public.set_preference(text, jsonb);
drop function public.set_religion(text);
drop function public.set_role(text, public.app_role);
drop function public.unlink_contact(text, uuid);
drop function public.unlink_location(text, uuid);
drop function public.unlink_online_contact(text, uuid);
drop function public.unsubscribe_email(text);
drop function public.withdraw_notification_announcement(uuid);
drop function public.notification_endpoint_for(uuid, text);

-- A time zone a device or a person may keep: UTC, or an Area/Location name the database knows.
-- Factory, the posix/ and right/ copies and the like are in pg_timezone_names but not in Intl.
create function public.time_zone_ok(p_zone text) returns boolean
  language sql stable set search_path = '' as $$
  select p_zone = 'UTC' or (
    p_zone ~ '^[A-Za-z]+(/[A-Za-z0-9_+-]+)+$'
    and p_zone !~ '^(posix|right)/'
    and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_zone))
$$;
revoke all on function public.time_zone_ok(text) from public, anon, authenticated;

/* Notifications. */

-- The device a caller may act on: their own, or a guest's by the secret it keeps.
create function public.notification_device_for(p_device uuid, p_secret text)
  returns public.notification_devices
  language sql stable security definer set search_path = '' as $$
  select d.* from public.notification_devices d
  where d.id = p_device
    and ((auth.uid() is not null and d.user_id = auth.uid())
      or (p_secret is not null and d.secret_hash = public.notification_secret_hash(p_secret)))
$$;
revoke all on function public.notification_device_for(uuid, text) from public, anon, authenticated;

create or replace function public.notification_guest_admission() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then
    perform pg_advisory_xact_lock(hashtext('notification_guest_admission'));
    if (select count(*) from public.notification_devices d
        where d.user_id is null and d.created_at > now() - interval '1 hour') >= 300 then
      raise exception 'too many new devices, try again later' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;

/*
 * A device says where it is and what it is: on first launch, on its token changing, on the
 * system's permission or its locale changing, and on signing in or out. The address is the device:
 * whoever presents it holds the device. The id and secret let a device that knows them change its
 * address (a rotated token). Signed in, the device is the account's: a guest's choices move to an
 * account that has none, and its city is dropped for the account's; an account holds at most 20.
 * Signed out, an account's device stays as a muted guest. Returns the id, and a new secret whenever
 * the caller did not prove one.
 */
create function public.register_notification_device(
  p_kind text, p_address text, p_label text,
  p_keys jsonb default null, p_environment text default null, p_app_version text default null,
  p_locale text default null, p_hour12 boolean default true,
  p_device uuid default null, p_secret text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  device public.notification_devices;
  proven boolean := false;
  fresh text;
begin
  if p_kind = 'web' and p_address !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)/' then
    raise exception 'not a push service' using errcode = '22023';
  end if;
  if p_device is not null then
    device := public.notification_device_for(p_device, p_secret);
    proven := device.id is not null and p_secret is not null;
  end if;
  if device.id is null then
    select * into device from public.notification_devices d
    where d.kind = p_kind and d.address = p_address;
  elsif device.address <> p_address then
    -- A rotated token: the new address may already stand as a device of its own.
    delete from public.notification_devices d
    where d.kind = p_kind and d.address = p_address and d.id <> device.id;
  end if;
  if me is not null and device.user_id is distinct from me then
    perform pg_advisory_xact_lock(hashtext('register_notification_device:' || me::text));
    if (select count(*) from public.notification_devices d where d.user_id = me) >= 20 then
      raise exception 'twenty devices' using errcode = '54000';
    end if;
  end if;
  if not proven then fresh := encode(extensions.gen_random_bytes(24), 'base64'); end if;

  if device.id is null then
    insert into public.notification_devices
      (user_id, kind, address, keys, environment, label, app_version, locale, hour12, secret_hash)
    values (me, p_kind, p_address, p_keys, p_environment, btrim(p_label), p_app_version, p_locale,
      coalesce(p_hour12, true), public.notification_secret_hash(fresh))
    returning * into device;
    return jsonb_build_object('id', device.id, 'secret', fresh);
  end if;

  update public.notification_devices d set
    address = p_address,
    keys = p_keys,
    environment = p_environment,
    label = btrim(p_label),
    app_version = p_app_version,
    locale = p_locale,
    hour12 = coalesce(p_hour12, true),
    secret_hash = case when fresh is null then d.secret_hash else public.notification_secret_hash(fresh) end,
    seen_at = now(),
    disabled_at = null,
    disabled_reason = null,
    plan_hash = null,
    user_id = me,
    -- Signing out keeps the device as a muted guest; an account registering it (signing in, or
    -- launching the app already signed in) wants it, so it is unmuted.
    enabled = case
      when me is null and d.user_id is not null then false
      when me is not null then true
      else d.enabled end,
    settings = case when me is not null then '{}'::jsonb
      when d.user_id is not null then '{}'::jsonb else d.settings end,
    place_label = case when me is null and d.user_id is null then d.place_label end,
    latitude = case when me is null and d.user_id is null then d.latitude end,
    longitude = case when me is null and d.user_id is null then d.longitude end,
    time_zone = case when me is null and d.user_id is null then d.time_zone end
  where d.id = device.id;

  -- A guest device signing in: its choices become the account's when the account has none.
  if me is not null and device.user_id is null and device.settings <> '{}'::jsonb
    and not exists (select 1 from public.preferences p where p.user_id = me and p.key like 'notify.%') then
    insert into public.preferences (user_id, key, value)
    select me, s.key, s.value from jsonb_each(device.settings) s
    where s.key ~ '^notify\.[a-z][a-z0-9.-]{0,60}$'
    on conflict (user_id, key) do nothing;
  end if;
  return jsonb_build_object('id', device.id, 'secret', fresh);
end;
$$;
comment on function public.register_notification_device(text, text, text, jsonb, text, text, text, boolean, uuid, text) is 'A device registers or reports its state, signed in or as a guest; returns its id and, unless it proved its secret, a new one.';

/*
 * A device's own state: muted or not, and for a guest its choices, its sound and its city. The
 * account's choices and city are its preferences and practice_places.
 */
create function public.set_notification_device(
  p_device uuid, p_secret text default null, p_enabled boolean default null,
  p_settings jsonb default null, p_place jsonb default null, p_forget_place boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  device public.notification_devices := public.notification_device_for(p_device, p_secret);
begin
  if device.id is null then raise exception 'no such device' using errcode = '42501'; end if;
  if (p_settings is not null or p_place is not null or p_forget_place) and device.user_id is not null then
    raise exception 'an account''s choices are its preferences' using errcode = '22023';
  end if;
  if p_settings is not null and (jsonb_typeof(p_settings) <> 'object' or exists (
    select 1 from jsonb_each(p_settings) s
    where s.key !~ '^notify\.[a-z][a-z0-9.-]{0,60}$'
      or not (
        jsonb_typeof(s.value) in ('boolean', 'number')
        or (s.key = 'notify.sound' and jsonb_typeof(s.value) = 'string' and (s.value #>> '{}') ~ '^[a-z][a-z-]{0,39}$')
      )
  )) then
    raise exception 'not a notification setting' using errcode = '22023';
  end if;
  if p_place is not null and not coalesce(public.time_zone_ok(p_place->>'timeZone'), false) then
    raise exception 'no such time zone' using errcode = '22023';
  end if;
  update public.notification_devices d set
    enabled = coalesce(p_enabled, d.enabled),
    settings = coalesce(p_settings, d.settings),
    place_label = case when p_forget_place then null when p_place is not null then btrim(p_place->>'label') else d.place_label end,
    latitude = case when p_forget_place then null when p_place is not null then (p_place->>'latitude')::double precision else d.latitude end,
    longitude = case when p_forget_place then null when p_place is not null then (p_place->>'longitude')::double precision else d.longitude end,
    time_zone = case when p_forget_place then null when p_place is not null then p_place->>'timeZone' else d.time_zone end,
    seen_at = now()
  where d.id = device.id;
end;
$$;
comment on function public.set_notification_device(uuid, text, boolean, jsonb, jsonb, boolean) is 'Mutes or unmutes a device, and keeps a guest device''s own choices, its sound and its city.';

create function public.remove_notification_device(p_device uuid, p_secret text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  device public.notification_devices := public.notification_device_for(p_device, p_secret);
begin
  if device.id is null then raise exception 'no such device' using errcode = '42501'; end if;
  delete from public.notification_devices where id = device.id;
end;
$$;
comment on function public.remove_notification_device(uuid, text) is 'Forgets a device: its owner''s, or a guest''s by its secret.';

create function public.send_test_notification(p_device uuid, p_stream text, p_secret text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  device public.notification_devices := public.notification_device_for(p_device, p_secret);
  made uuid;
begin
  if device.id is null then raise exception 'no such device' using errcode = '42501'; end if;
  if p_stream !~ '^[a-z]+(\.[a-z]+)*$' or length(p_stream) > 40 then
    raise exception 'no such stream' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('notification_test:' || coalesce(device.user_id::text, device.id::text)));
  if exists (
    select 1 from public.notification_deliveries x
    where x.device_id = device.id and x.test and x.created_at > now() - interval '1 minute'
  ) then
    raise exception 'one test a minute' using errcode = '54000';
  end if;
  if (
    select count(*) from public.notification_deliveries x
    join public.notification_devices d on d.id = x.device_id
    where x.test and x.created_at > now() - interval '1 hour'
      and (d.id = device.id or (device.user_id is not null and d.user_id = device.user_id))
  ) >= 6 then
    raise exception 'six tests an hour' using errcode = '54000';
  end if;
  insert into public.notification_deliveries (device_id, stream, key, due_at, expires_at, test)
  values (device.id, p_stream, 'test:' || p_stream || ':' || gen_random_uuid(), now(), now() + interval '10 minutes', true)
  returning id into made;
  return made;
end;
$$;
comment on function public.send_test_notification(uuid, text, text) is 'Asks the worker to send one stream now to the caller''s own device, as it would next arrive. Limited.';

/** An admin turns any device off or on; off, what was waiting for it is cancelled. */
create function public.admin_set_notification_device(p_device uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin manages a device' using errcode = '42501';
  end if;
  update public.notification_devices d set enabled = p_enabled, plan_hash = null
  where d.id = p_device;
  if not found then raise exception 'no such device' using errcode = '42501'; end if;
  if not p_enabled then
    update public.notification_deliveries x set status = 'cancelled'
    where x.device_id = p_device and x.status = 'pending';
  end if;
end;
$$;

/** An admin forgets any device, and what was planned for it. It comes back if it registers again. */
create function public.admin_remove_notification_device(p_device uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin manages a device' using errcode = '42501';
  end if;
  delete from public.notification_devices d where d.id = p_device;
  if not found then raise exception 'no such device' using errcode = '42501'; end if;
end;
$$;

/*
 * One device's plan up to p_until: each planned delivery made or moved (never one already sent),
 * and every pending delivery of the device in that span that the plan no longer has, cancelled.
 */
create function public.plan_notification_deliveries(
  p_device uuid, p_hash text, p_until timestamptz, p_planned jsonb
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  insert into public.notification_deliveries (device_id, stream, key, due_at, expires_at, payload)
  select p_device, p->>'stream', p->>'key', (p->>'due_at')::timestamptz, (p->>'expires_at')::timestamptz, p->'payload'
  from jsonb_array_elements(p_planned) p
  on conflict (device_id, key) do update set
    due_at = excluded.due_at, expires_at = excluded.expires_at, payload = excluded.payload,
    status = 'pending', attempts = case when public.notification_deliveries.status = 'cancelled' then 0 else public.notification_deliveries.attempts end,
    next_attempt_at = case when public.notification_deliveries.status = 'cancelled' then null else public.notification_deliveries.next_attempt_at end
  where public.notification_deliveries.status in ('pending', 'cancelled');
  get diagnostics n = row_count;
  update public.notification_deliveries x set status = 'cancelled'
  where x.device_id = p_device and x.status = 'pending' and not x.test and x.due_at <= p_until
    and x.key not in (select p->>'key' from jsonb_array_elements(p_planned) p);
  update public.notification_devices set plan_hash = p_hash where id = p_device;
  return n;
end;
$$;

/** Up to p_size deliveries that are due, each claimed once however many workers ask. */
create function public.claim_notification_deliveries(p_size integer)
  returns setof public.notification_deliveries
language sql security definer set search_path = '' as $$
  update public.notification_deliveries d set status = 'sending', attempts = d.attempts + 1, claimed_at = now()
  where d.id in (
    select x.id from public.notification_deliveries x
    where (x.status = 'pending' and x.due_at <= now() and coalesce(x.next_attempt_at, x.due_at) <= now())
      or (x.status = 'sending' and x.claimed_at < now() - interval '10 minutes')
    order by x.due_at
    limit p_size
    for update skip locked
  )
  returning d.*
$$;

/** How a send went: sent, back to pending at p_retry_at, missed, failed, or cancelled. */
create function public.finish_notification_delivery(
  p_delivery uuid, p_outcome text, p_error text default null, p_retry_at timestamptz default null,
  p_payload jsonb default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.notification_deliveries d set
    status = case when p_outcome = 'retry' then 'pending' else p_outcome end,
    next_attempt_at = p_retry_at,
    last_error = p_error,
    payload = coalesce(p_payload, d.payload),
    sent_at = case when p_outcome = 'sent' then now() else d.sent_at end,
    claimed_at = null
  where d.id = p_delivery and d.status = 'sending';
  get diagnostics n = row_count;
  return n = 1;
end;
$$;

create function public.save_notification_template(
  p_stream text, p_title text default null, p_body text default null, p_due text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t text := nullif(btrim(p_title), '');
  b text := nullif(btrim(p_body), '');
  d text := nullif(btrim(p_due), '');
begin
  if not public.has_role('admin') then
    raise exception 'only an admin edits a notification' using errcode = '42501';
  end if;
  if t is null and b is null and d is null then
    delete from public.notification_templates x where x.stream = p_stream;
    return;
  end if;
  insert into public.notification_templates as x (stream, title, body, due)
  values (p_stream, t, b, d)
  on conflict on constraint notification_templates_pkey do update
  set title = excluded.title, body = excluded.body, due = excluded.due
  where x.title is distinct from excluded.title or x.body is distinct from excluded.body
    or x.due is distinct from excluded.due;
end;
$$;

create function public.publish_notification_announcement(
  p_title text, p_body text, p_action_href text default null, p_action_label text default null,
  p_by_email boolean default false, p_audience jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an announcement' using errcode = '42501';
  end if;
  insert into public.notification_announcements (title, body, action_href, action_label, by_email, audience)
  values (btrim(p_title), btrim(p_body), nullif(btrim(p_action_href), ''), nullif(btrim(p_action_label), ''),
    coalesce(p_by_email, false), coalesce(p_audience, '{}'::jsonb))
  returning id into made;
  return made;
end;
$$;

create function public.withdraw_notification_announcement(p_announcement uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin withdraws an announcement' using errcode = '42501';
  end if;
  update public.notification_announcements a set withdrawn_at = now()
  where a.id = p_announcement and a.withdrawn_at is null;
  if not found then raise exception 'no such announcement' using errcode = '22023'; end if;
  update public.notification_deliveries d set status = 'cancelled'
  where d.key = 'announcements:' || p_announcement and d.status = 'pending';
end;
$$;

-- How many devices and inboxes an announcement's audience reaches now.
create function public.announcement_reach(p_audience jsonb)
  returns table (devices integer, emails integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  who text := coalesce(p_audience->>'who', 'everyone');
  least_role public.app_role := nullif(p_audience->>'role', '')::public.app_role;
  platforms text[] := array(select jsonb_array_elements_text(coalesce(p_audience->'platforms', '[]'::jsonb)));
  regions text[] := array(select jsonb_array_elements_text(coalesce(p_audience->'regions', '[]'::jsonb)));
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads an audience' using errcode = '42501';
  end if;
  return query
  with reached as (
    select d.id from public.notification_devices d
    left join public.profiles p on p.id = d.user_id
    left join public.practice_places pl on pl.user_id = d.user_id
    where d.enabled and d.disabled_at is null
      and (who = 'everyone' or (who = 'members') = (d.user_id is not null))
      and (least_role is null or (p.role is not null and p.role >= least_role))
      and (cardinality(platforms) = 0 or (case d.kind when 'apns' then 'ios' else d.kind end) = any (platforms))
      and (cardinality(regions) = 0
        or public.time_zone_region(coalesce(pl.time_zone, d.time_zone)) = any (regions))
  ), mailed as (
    select p.id from public.profiles p
    left join public.practice_places pl on pl.user_id = p.id
    where p.email is not null and who <> 'guests'
      and not exists (
        select 1 from public.preferences pr
        where pr.user_id = p.id and pr.value = 'false'::jsonb
          and pr.key in ('email.announcements', 'notify.all')
      )
      and (least_role is null or p.role >= least_role)
      and (cardinality(regions) = 0 or public.time_zone_region(pl.time_zone) = any (regions))
  )
  select (select count(*)::integer from reached), (select count(*)::integer from mailed);
end;
$$;

create function public.unsubscribe_email(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  sent public.notification_emails;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 128 then return false; end if;
  select * into sent from public.notification_emails e
  where e.unsubscribe_hash = public.notification_secret_hash(p_token);
  if sent.id is null then return false; end if;
  insert into public.preferences (user_id, key, value)
  select sent.user_id, k, 'false'::jsonb
  from unnest(case
    when sent.announcement_id is not null then array['email.announcements']
    when sent.day is not null then array['email.day.verse', 'email.day.reminder']
    when sent.key like 'prayer.%' then array['email.prayer']
    else array['email.fasting'] end) k
  on conflict on constraint preferences_pkey do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;
comment on function public.unsubscribe_email(text) is 'Turns off the kind of email an unsubscribe token''s email was, for the member it names. No sign-in.';

create function public.member_notification_preferences(p_member uuid)
  returns table (key text, value jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads member notification settings' using errcode = '42501';
  end if;
  return query select p.key, p.value from public.preferences p
    where p.user_id = p_member and (p.key like 'notify.%' or p.key like 'email.%');
end;
$$;

create function public.member_ai_usage(p_member uuid)
  returns table (messages_used integer, deeper_used integer, messages_limit integer, deeper_limit integer, resets_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads member AI usage' using errcode = '42501';
  end if;
  return query select
    case when u.day = (now() at time zone 'UTC')::date then u.messages else 0 end,
    case when u.day = (now() at time zone 'UTC')::date then u.deeper else 0 end,
    a.messages, a.deeper,
    (((now() at time zone 'UTC')::date + 1)::timestamp at time zone 'UTC')
  from public.ai_chat_allowance(p_member) a
  left join public.ai_chat_usage u on u.user_id = p_member
  where exists (select 1 from public.profiles p where p.id = p_member);
end;
$$;

/* Notices. */

create function public.notices_for(p_platform text, p_app_version text default null)
  returns table (id uuid, title text, body text, priority text, action_label text, action_href text,
    dismissible boolean, starts_at timestamptz, ends_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_platform is null or p_platform not in ('web', 'ios') then
    raise exception 'no such platform' using errcode = '22023';
  end if;
  return query
  select n.id, n.title, n.body, n.priority, n.action_label, n.action_href, n.dismissible,
    n.starts_at, n.ends_at, n.updated_at
  from public.notices n
  where n.published
    and n.starts_at <= now()
    and (n.ends_at is null or n.ends_at > now())
    and public.notice_reaches(n.audience, p_platform, p_app_version)
  order by case n.priority when 'high' then 0 when 'normal' then 1 else 2 end, n.starts_at desc, n.id
  limit 50;
end;
$$;

-- A notice written or rewritten; p_notice is the one rewritten, none for a new one.
create function public.save_notice(
  p_title text, p_body text, p_priority text default 'normal', p_audience jsonb default '{}'::jsonb,
  p_action_label text default null, p_action_href text default null, p_dismissible boolean default true,
  p_starts_at timestamptz default null, p_ends_at timestamptz default null, p_notice uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  kept jsonb;
  words text := btrim(replace(coalesce(p_body, ''), E'\r\n', E'\n'));
begin
  if not public.has_role('admin') then
    raise exception 'only an admin writes a notice' using errcode = '42501';
  end if;
  kept := public.notice_audience(p_audience);
  if p_notice is null then
    insert into public.notices
      (title, body, priority, audience, action_label, action_href, dismissible, starts_at, ends_at)
    values (btrim(p_title), words, p_priority, kept, nullif(btrim(p_action_label), ''),
      nullif(btrim(p_action_href), ''), coalesce(p_dismissible, true), coalesce(p_starts_at, now()), p_ends_at)
    returning id into saved;
  else
    update public.notices n set
      title = btrim(p_title),
      body = words,
      priority = p_priority,
      audience = kept,
      action_label = nullif(btrim(p_action_label), ''),
      action_href = nullif(btrim(p_action_href), ''),
      dismissible = coalesce(p_dismissible, true),
      starts_at = coalesce(p_starts_at, n.starts_at),
      ends_at = p_ends_at,
      updated_at = now()
    where n.id = p_notice
    returning n.id into saved;
    if saved is null then raise exception 'no such notice' using errcode = '22023'; end if;
  end if;
  return saved;
end;
$$;

create function public.set_notice_published(p_notice uuid, p_published boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin shows a notice' using errcode = '42501';
  end if;
  update public.notices n set
    published = p_published,
    starts_at = case when p_published then greatest(n.starts_at, now()) else n.starts_at end,
    updated_at = now()
  where n.id = p_notice;
  if not found then raise exception 'no such notice' using errcode = '22023'; end if;
end;
$$;

create function public.remove_notice(p_notice uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin removes a notice' using errcode = '42501';
  end if;
  delete from public.notices n where n.id = p_notice;
  if not found then raise exception 'no such notice' using errcode = '22023'; end if;
end;
$$;

/* A person's own account. */

-- A person sets their own display name, bio or community; an admin sets anyone's, and their role
-- within rank. Below contributor, a community newly chosen is one that is published.
create function public.set_member(p_target uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  own text[] := array['display_name', 'bio', 'community_id'];
  admin text[] := array['display_name', 'bio', 'community_id', 'role'];
  allowed text[];
  k text;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'the patch is an object';
  end if;
  if public.has_role('admin') then
    allowed := admin;
  elsif p_target = auth.uid() then
    allowed := own;
  else
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_target is distinct from auth.uid() and public.role_rank(
    (select p.role from public.profiles p where p.id = p_target)
  ) > public.role_rank(public.viewer_role()) then
    raise exception 'a person above your own role' using errcode = '42501';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(allowed)) then
      raise exception 'no such field: %', k;
    end if;
  end loop;
  if p_patch ? 'role' and p_target = auth.uid() then
    raise exception 'an admin cannot change their own role';
  end if;
  if nullif(p_patch->>'community_id', '') is not null and not public.has_role('contributor')
    and p_patch->>'community_id' is distinct from (select p.community_id from public.profiles p where p.id = p_target)
    and not exists (
      select 1 from public.communities c where c.id = p_patch->>'community_id' and c.published
    ) then
    raise exception 'no such community' using errcode = '22023';
  end if;
  update public.profiles p
    set display_name = case when p_patch ? 'display_name'
          then left(btrim(coalesce(p_patch->>'display_name', '')), 60)
          else p.display_name end,
        bio = case when p_patch ? 'bio'
          then left(btrim(coalesce(p_patch->>'bio', '')), 1000)
          else p.bio end,
        community_id = case when p_patch ? 'community_id'
          then nullif(p_patch->>'community_id', '')
          else p.community_id end,
        role = case when p_patch ? 'role'
          then (p_patch->>'role')::public.app_role
          else p.role end
    where p.id = p_target;
  if not found then
    raise exception 'no such account';
  end if;
end;
$$;
comment on function public.set_member(uuid, jsonb) is 'A person sets their own display name, bio or community (a published one, below contributor); an admin sets anyone''s, and their role within rank. Runs as the owner; the profiles triggers still hold.';

create function public.set_religion(p_religion text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'no such account'; end if;
  update public.profiles p set
    religion = p_religion,
    religion_given_at = now(),
    community_id = case when p_religion = 'submitter' then p.community_id end
  where p.id = auth.uid();
end;
$$;
comment on function public.set_religion(text) is 'Gives the signed-in person''s religion; leaving Submitter leaves their community.';

-- One of the signed-in person's settings, made if it is missing. A setting is a notification's
-- or an email's, and an account keeps at most 100.
create function public.set_preference(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'no such account' using errcode = '42501'; end if;
  if p_key is null or p_key !~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$' then
    raise exception 'no such setting' using errcode = '22023';
  end if;
  if not exists (select 1 from public.preferences where user_id = me and key = p_key) then
    perform pg_advisory_xact_lock(hashtext('set_preference:' || me::text));
    if (select count(*) from public.preferences where user_id = me) >= 100 then
      raise exception 'one hundred settings' using errcode = '54000';
    end if;
  end if;
  insert into public.preferences (user_id, key, value)
  values (me, p_key, p_value)
  on conflict (user_id, key) do update
    set value = excluded.value, updated_at = now();
end;
$$;
comment on function public.set_preference(text, jsonb) is 'Sets one of the signed-in person''s settings, making the row if it is missing. At most 100.';

create function public.set_practice_place(
  p_label text, p_latitude double precision, p_longitude double precision, p_time_zone text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'no such account' using errcode = '42501';
  end if;
  if not coalesce(public.time_zone_ok(p_time_zone), false) then
    raise exception 'no such time zone' using errcode = '22023';
  end if;
  insert into public.practice_places (user_id, label, latitude, longitude, time_zone)
    values (auth.uid(), btrim(p_label), p_latitude, p_longitude, p_time_zone)
    on conflict (user_id) do update set
      label = excluded.label, latitude = excluded.latitude, longitude = excluded.longitude,
      time_zone = excluded.time_zone, updated_at = now();
end;
$$;
comment on function public.set_practice_place(text, double precision, double precision, text) is 'Keeps the signed-in person''s city for their practices, replacing the one before.';

-- An operator's, through pnpm db role and prod:role.
create function public.set_role(p_email text, p_role public.app_role) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  updated public.profiles;
begin
  update public.profiles set role = p_role
  where lower(email) = lower(p_email)
  returning * into updated;
  if updated.id is null then
    raise exception 'no account has signed in as %', p_email;
  end if;
  return updated;
end
$$;

/* Communities. */

create function public.community_history(p_community text, p_max_rows integer default 40)
  returns table (id uuid, table_name text, row_key jsonb, operation text, column_name text, old_value jsonb,
    new_value jsonb, changed_at timestamptz, actor uuid, actor_name text, actor_label text, actor_role text,
    subject text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('contributor') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return query
  select ch.id, ch.table_name, ch.row_key, ch.operation, ch.column_name, ch.old_value,
    ch.new_value, ch.changed_at, ch.actor,
    coalesce(nullif(p.display_name, ''), split_part(p.email, '@', 1)),
    ch.actor_label, ch.actor_role,
    -- The person or place an edit was about, by the name it has now, or had when it went.
    case
      when ch.table_name in ('contacts', 'community_contacts')
        then coalesce(t.name, ch.old_value ->> 'name')
      when ch.table_name in ('locations', 'community_locations')
        then coalesce(nullif(l.name, ''), nullif(l.address, ''), ch.old_value ->> 'name')
    end
  from public.content_changes ch
  left join public.profiles p on p.id = ch.actor
  left join public.contacts t on t.id = case ch.table_name
      when 'contacts' then (ch.row_key ->> 'id')::uuid
      when 'community_contacts' then (ch.row_key ->> 'contact_id')::uuid
    end
  left join public.locations l on l.id = case ch.table_name
      when 'locations' then (ch.row_key ->> 'id')::uuid
      when 'community_locations' then (ch.row_key ->> 'location_id')::uuid
    end
  where (ch.table_name = 'communities' and ch.row_key ->> 'id' = p_community)
    or (ch.table_name in ('community_contacts', 'community_locations')
      and ch.row_key ->> 'community_id' = p_community)
    -- A meetup's whole row is logged when it is made or removed; an edit names its row alone.
    or (ch.table_name = 'community_meetups' and (
      coalesce(ch.new_value, ch.old_value) ->> 'community_id' = p_community
      or exists (
        select 1 from public.community_meetups m
        where m.community_id = p_community
          and m.id = case when ch.table_name = 'community_meetups' then (ch.row_key ->> 'id')::uuid end)))
    -- A shared contact's or location's edits, while this community lists it and since it linked it.
    or (ch.table_name = 'contacts' and ch.operation = 'update' and exists (
      select 1 from public.community_contacts cc
      where cc.community_id = p_community
        and cc.contact_id = case when ch.table_name = 'contacts' then (ch.row_key ->> 'id')::uuid end)
      and ch.changed_at >= coalesce((
        select max(k.changed_at) from public.content_changes k
        where k.table_name = 'community_contacts' and k.operation = 'insert'
          and k.row_key ->> 'community_id' = p_community and k.row_key ->> 'contact_id' = ch.row_key ->> 'id'
      ), '-infinity'))
    or (ch.table_name = 'locations' and ch.operation = 'update' and exists (
      select 1 from public.community_locations cl
      where cl.community_id = p_community
        and cl.location_id = case when ch.table_name = 'locations' then (ch.row_key ->> 'id')::uuid end)
      and ch.changed_at >= coalesce((
        select max(k.changed_at) from public.content_changes k
        where k.table_name = 'community_locations' and k.operation = 'insert'
          and k.row_key ->> 'community_id' = p_community and k.row_key ->> 'location_id' = ch.row_key ->> 'id'
      ), '-infinity'))
  order by ch.changed_at desc, ch.id desc
  limit greatest(1, least(coalesce(p_max_rows, 40), 200));
end;
$$;
comment on function public.community_history(text, integer) is 'One community''s part of the content log, for whoever may edit it: the community, its meetups, its contact and location links and the edits to those while linked, newest first, with who made each and what it was about.';

create function public.save_community(p_id text, p_patch jsonb, p_fresh boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['name', 'description', 'address', 'locality', 'region', 'country', 'latitude', 'longitude', 'place_id', 'time_zone', 'position', 'area', 'image_url'];
  k text;
  present boolean;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  select exists (select 1 from public.communities c where c.id = p_id) into present;
  if present and p_fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys) or k = 'published') then raise exception 'no such field: %', k; end if;
  end loop;
  if not present then
    insert into public.communities (id, name) values (p_id, coalesce(p_patch->>'name', p_id));
  end if;
  update public.communities c set
    name = case when p_patch ? 'name' then left(btrim(p_patch->>'name'), 80) else c.name end,
    description = case when p_patch ? 'description' then left(btrim(coalesce(p_patch->>'description', '')), 1000) else c.description end,
    address = case when p_patch ? 'address' then left(btrim(coalesce(p_patch->>'address', '')), 200) else c.address end,
    locality = case when p_patch ? 'locality' then left(btrim(coalesce(p_patch->>'locality', '')), 80) else c.locality end,
    region = case when p_patch ? 'region' then left(btrim(coalesce(p_patch->>'region', '')), 80) else c.region end,
    country = case when p_patch ? 'country' then left(btrim(coalesce(p_patch->>'country', '')), 2) else c.country end,
    latitude = case when p_patch ? 'latitude' then (p_patch->>'latitude')::double precision else c.latitude end,
    longitude = case when p_patch ? 'longitude' then (p_patch->>'longitude')::double precision else c.longitude end,
    place_id = case when p_patch ? 'place_id' then left(coalesce(p_patch->>'place_id', ''), 200) else c.place_id end,
    time_zone = case when p_patch ? 'time_zone' then left(coalesce(p_patch->>'time_zone', ''), 60) else c.time_zone end,
    position = case when p_patch ? 'position' then (p_patch->>'position')::integer else c.position end,
    area = case when p_patch ? 'area' then coalesce(p_patch->>'area', '') else c.area end,
    image_url = case when p_patch ? 'image_url' then left(btrim(coalesce(p_patch->>'image_url', '')), 500) else c.image_url end,
    published = case when p_patch ? 'published' then (p_patch->>'published')::boolean else c.published end
  where c.id = p_id;
end;
$$;

create function public.remove_community(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes a community' using errcode = '42501'; end if;
  delete from public.communities c where c.id = p_id;
  if not found then raise exception 'no such community'; end if;
end;
$$;

create function public.save_contact(p_community text, p_patch jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['name', 'phone', 'email', 'instagram', 'discord'];
  k text;
  out_id uuid := p_id;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  if out_id is null then
    if p_community is null then raise exception 'a new contact is a community''s'; end if;
    insert into public.contacts (name) values (left(btrim(coalesce(p_patch->>'name', '')), 80))
      returning id into out_id;
    insert into public.community_contacts (community_id, contact_id) values (p_community, out_id);
  end if;
  update public.contacts t set
    name = case when p_patch ? 'name' then left(btrim(p_patch->>'name'), 80) else t.name end,
    phone = case when p_patch ? 'phone' then nullif(left(btrim(coalesce(p_patch->>'phone', '')), 40), '') else t.phone end,
    email = case when p_patch ? 'email' then nullif(left(btrim(coalesce(p_patch->>'email', '')), 120), '') else t.email end,
    instagram = case when p_patch ? 'instagram' then nullif(left(btrim(coalesce(p_patch->>'instagram', '')), 60), '') else t.instagram end,
    discord = case when p_patch ? 'discord' then nullif(left(btrim(coalesce(p_patch->>'discord', '')), 60), '') else t.discord end
  where t.id = out_id;
  if not found then raise exception 'no such contact'; end if;
  return out_id;
end;
$$;

create function public.remove_contact(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes a contact' using errcode = '42501'; end if;
  delete from public.contacts t where t.id = p_id;
  if not found then raise exception 'no such contact'; end if;
end;
$$;

create function public.link_contact(p_community text, p_contact uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.community_contacts (community_id, contact_id) values (p_community, p_contact)
    on conflict do nothing;
end;
$$;

create function public.unlink_contact(p_community text, p_contact uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  delete from public.community_contacts cc where cc.community_id = p_community and cc.contact_id = p_contact;
  if not found then raise exception 'no such contact'; end if;
end;
$$;

create function public.save_location(p_community text, p_patch jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['name', 'address', 'latitude', 'longitude', 'place_id', 'notes'];
  k text;
  out_id uuid := p_id;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  if out_id is null then
    if p_community is null then raise exception 'a new location is a community''s'; end if;
    insert into public.locations (name) values (left(btrim(coalesce(p_patch->>'name', '')), 120))
      returning id into out_id;
    insert into public.community_locations (community_id, location_id) values (p_community, out_id);
  end if;
  update public.locations l set
    name = case when p_patch ? 'name' then left(btrim(p_patch->>'name'), 120) else l.name end,
    address = case when p_patch ? 'address' then left(btrim(coalesce(p_patch->>'address', '')), 200) else l.address end,
    latitude = case when p_patch ? 'latitude' then (p_patch->>'latitude')::double precision else l.latitude end,
    longitude = case when p_patch ? 'longitude' then (p_patch->>'longitude')::double precision else l.longitude end,
    place_id = case when p_patch ? 'place_id' then left(coalesce(p_patch->>'place_id', ''), 200) else l.place_id end,
    notes = case when p_patch ? 'notes' then left(btrim(coalesce(p_patch->>'notes', '')), 500) else l.notes end
  where l.id = out_id;
  if not found then raise exception 'no such location'; end if;
  return out_id;
end;
$$;

create function public.remove_location(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes a location' using errcode = '42501'; end if;
  delete from public.locations l where l.id = p_id;
  if not found then raise exception 'no such location'; end if;
end;
$$;

create function public.link_location(p_community text, p_location uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.community_locations (community_id, location_id) values (p_community, p_location)
    on conflict do nothing;
end;
$$;

create function public.unlink_location(p_community text, p_location uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  delete from public.community_locations cl where cl.community_id = p_community and cl.location_id = p_location;
  if not found then raise exception 'no such location'; end if;
end;
$$;

create function public.save_meetup(p_community text, p_patch jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['location_id', 'weekday', 'starts_at', 'ends_at', 'notes'];
  k text;
  out_id uuid := p_id;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys)) then raise exception 'no such field: %', k; end if;
  end loop;
  if p_patch ? 'location_id' and nullif(p_patch->>'location_id', '') is not null and not exists (
    select 1 from public.community_locations cl
    where cl.community_id = p_community and cl.location_id = (p_patch->>'location_id')::uuid
  ) then
    raise exception 'the location is not the community''s';
  end if;
  if out_id is null then
    insert into public.community_meetups (community_id) values (p_community) returning id into out_id;
  end if;
  update public.community_meetups m set
    location_id = case when p_patch ? 'location_id' then nullif(p_patch->>'location_id', '')::uuid else m.location_id end,
    weekday = case when p_patch ? 'weekday' then (p_patch->>'weekday')::smallint else m.weekday end,
    starts_at = case when p_patch ? 'starts_at' then (p_patch->>'starts_at')::time else m.starts_at end,
    ends_at = case when p_patch ? 'ends_at' then nullif(p_patch->>'ends_at', '')::time else m.ends_at end,
    notes = case when p_patch ? 'notes' then left(btrim(coalesce(p_patch->>'notes', '')), 500) else m.notes end
  where m.id = out_id and m.community_id = p_community;
  if not found then raise exception 'no such meetup'; end if;
  return out_id;
end;
$$;

create function public.save_online_community(p_id text, p_patch jsonb, p_fresh boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  keys text[] := array['name', 'platform', 'url', 'language', 'description', 'members', 'community_id', 'access'];
  k text;
  present boolean;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'the patch is an object'; end if;
  select exists (select 1 from public.online_communities o where o.id = p_id) into present;
  if present and p_fresh then raise exception 'that id is taken' using errcode = '23505'; end if;
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any(keys) or k = 'published') then raise exception 'no such field: %', k; end if;
  end loop;
  if not present then
    insert into public.online_communities (id, name, platform, url)
    values (p_id, left(btrim(coalesce(p_patch->>'name', p_id)), 80), coalesce(p_patch->>'platform', 'discord'), coalesce(p_patch->>'url', 'https://'));
  end if;
  update public.online_communities o set
    name = case when p_patch ? 'name' then left(btrim(p_patch->>'name'), 80) else o.name end,
    platform = case when p_patch ? 'platform' then p_patch->>'platform' else o.platform end,
    url = case when p_patch ? 'url' then left(btrim(p_patch->>'url'), 300) else o.url end,
    language = case when p_patch ? 'language' then left(btrim(coalesce(p_patch->>'language', 'en')), 8) else o.language end,
    description = case when p_patch ? 'description' then left(btrim(coalesce(p_patch->>'description', '')), 500) else o.description end,
    members = case when p_patch ? 'members' then nullif(p_patch->>'members', '')::integer else o.members end,
    community_id = case when p_patch ? 'community_id' then nullif(p_patch->>'community_id', '') else o.community_id end,
    access = case when p_patch ? 'access' then p_patch->>'access' else o.access end,
    published = case when p_patch ? 'published' then (p_patch->>'published')::boolean else o.published end
  where o.id = p_id;
end;
$$;

create function public.remove_online_community(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then raise exception 'only a developer removes an online community' using errcode = '42501'; end if;
  delete from public.online_communities o where o.id = p_id;
  if not found then raise exception 'no such online community'; end if;
end;
$$;

create function public.reorder_online_communities(p_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare i integer;
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    update public.online_communities set position = i where id = p_ids[i];
  end loop;
end;
$$;

create function public.save_online_contact(p_online text, p_patch jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare out_id uuid;
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.contacts (name) values (left(btrim(coalesce(p_patch->>'name', '')), 80))
    returning id into out_id;
  insert into public.online_community_contacts (online_id, contact_id) values (p_online, out_id);
  return out_id;
end;
$$;

create function public.link_online_contact(p_online text, p_contact uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  insert into public.online_community_contacts (online_id, contact_id) values (p_online, p_contact)
    on conflict do nothing;
end;
$$;

create function public.unlink_online_contact(p_online text, p_contact uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('contributor') then raise exception 'not yours to change' using errcode = '42501'; end if;
  delete from public.online_community_contacts oc where oc.online_id = p_online and oc.contact_id = p_contact;
  if not found then raise exception 'no such contact'; end if;
end;
$$;

/* The Quran. */

create function public.content_versions(p_tables text[])
  returns table (table_name text, changed uuid)
language sql stable security definer set search_path = '' as $$
  select t.name, (
    select c.id from public.content_changes c
    where c.table_name = t.name
    order by c.id desc
    limit 1
  )
  from unnest(p_tables[1:64]) as t(name)
$$;
comment on function public.content_versions(text[]) is 'The id of the newest change to each named content table, null for one never changed; the apps'' offline packs are versioned by it.';

create function public.quran_chapter_words(p_chapter integer, p_only_verse integer default null)
  returns table (verse_number integer, arabic text[], transliterated text[], glosses text[], roots text[],
    root_gists text[], root_words bigint[])
language sql stable set search_path = '' as $$
  with here as (
    select w.verse_number, w.word_index, w.arabic, w.transliterated, w.english,
           nullif(nullif(trim(w.root_word), '-'), '') as root,
           w.meanings
    from public.quran_words w
    where w.chapter_number = p_chapter
      and (p_only_verse is null or w.verse_number = p_only_verse)
  ),
  counts as (
    select w.root_word as root, count(*) as n
    from public.quran_words w
    where w.verse_number > 0
      and w.root_word in (select distinct h.root from here h where h.root is not null)
    group by 1
  )
  select h.verse_number,
         array_agg(h.arabic order by h.word_index),
         array_agg(h.transliterated order by h.word_index),
         array_agg(h.english order by h.word_index),
         array_agg(h.root order by h.word_index),
         -- The first two senses are enough for a glance; the study reads the rest.
         array_agg(
           nullif(left(trim(array_to_string((string_to_array(h.meanings, ';'))[1:2], ';')), 80), '')
           order by h.word_index
         ),
         array_agg(coalesce(c.n, 0) order by h.word_index)
  from here h
  left join counts c on c.root = h.root
  group by h.verse_number
  order by h.verse_number
$$;
comment on function public.quran_chapter_words(integer, integer) is 'A sura''s words, one row per verse with the Basmalah as verse 0: parallel arrays of Arabic, transliteration, gloss, root, the root''s first senses, and its word count over the numbered verses.';

create function public.quran_root(p_root text)
  returns table (form text, spelling text, gloss text, words bigint, verses bigint, meanings text)
language sql stable set search_path = '' as $$
  select public.arabic_form(w.arabic),
         mode() within group (order by w.arabic),
         mode() within group (order by w.english),
         count(*),
         count(distinct w.verse_id),
         max(w.meanings)
  from public.quran_words w
  where w.root_word = p_root and w.verse_number > 0
  group by 1
  order by 4 desc, 1
$$;
comment on function public.quran_root(text) is 'A root''s forms over the numbered verses, most used first, with their usual spelling, gloss and counts, and the root''s meanings.';

create function public.quran_root_verses(
  p_root text, p_form text default null, p_translation text default 'english', p_skip integer default 0,
  p_max_rows integer default 50
) returns table (chapter_number integer, verse_number integer, word_indexes integer[], arabic text[],
    glosses text[], body text, total bigint)
language plpgsql stable set search_path = '' as $$
begin
  if not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'quran_verses'
      and c.column_name = p_translation and c.data_type = 'text'
      and c.column_name not in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
  ) then
    raise exception 'unknown translation %', p_translation;
  end if;
  if p_skip < 0 or p_max_rows < 1 or p_max_rows > 200 then
    return;
  end if;

  return query execute format($q$
    with hits as (
      select w.verse_id,
             array_agg(w.word_index order by w.word_index) as word_indexes,
             array_agg(w.arabic order by w.word_index) as arabic,
             array_agg(w.english order by w.word_index) as glosses
      from public.quran_words w
      where w.root_word = $1 and w.verse_number > 0
        and ($2 is null or public.arabic_form(w.arabic) = $2)
      group by w.verse_id
    ),
    counted as (
      select h.*, count(*) over () as total from hits h
    )
    select t.chapter_number, t.verse_number, c.word_indexes, c.arabic, c.glosses,
           t.%1$I as body, c.total
    from counted c
    join public.quran_verses t on t.verse_id = c.verse_id
    order by t.verse_index
    offset $3
    limit $4
  $q$, p_translation)
  using p_root, p_form, p_skip, p_max_rows;
end
$$;
comment on function public.quran_root_verses(text, text, text, integer, integer) is 'The numbered verses using a root, or one form of it, in book order, with the root''s words in each and the verse in one translation.';

create function public.search_quran(
  p_words text[], p_phrase text, p_translation text, p_segment text, p_only_chapter integer default null,
  p_max_rows integer default 100
) returns table (chapter_number integer, verse_number integer, body text, score integer, total bigint)
language plpgsql stable set search_path = '' as $$
declare
  tbl text;
  words text[] := p_words[1:12];
  max_rows integer := greatest(1, least(p_max_rows, 500));
begin
  tbl := case p_segment
    when 'verses' then 'quran_verses'
    when 'subtitles' then 'quran_subtitles'
    when 'footnotes' then 'quran_footnotes'
  end;
  if tbl is null then
    raise exception 'unknown segment %', p_segment;
  end if;
  if not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = tbl and c.column_name = p_translation
      and c.data_type = 'text'
  ) then
    raise exception 'unknown translation %', p_translation;
  end if;
  if not exists (select 1 from unnest(words) as w where length(w) > 0) then
    return;
  end if;

  -- core is the word without the punctuation around it, which a whole-word match cannot start
  -- or end on; inside the pattern every character but a letter or digit is escaped. offset 0
  -- keeps the folded text a column, computed once a row, rather than an expression the planner
  -- copies into the filter and the score.
  return query execute format($q$
    with wanted as (
      select f.w,
             replace(replace(replace(f.w, '\', '\\'), '%%', '\%%'), '_', '\_') as pattern,
             regexp_replace(f.w, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g') as core
      from unnest($1) as u(w)
      cross join lateral (select public.search_fold(u.w) as w) as f
      where length(u.w) > 0
    ),
    matched as (
      select t.chapter_number, t.verse_number, t.%1$I as body, f.l
      from public.%2$I as t
      cross join lateral (select public.search_fold(t.%1$I) as l offset 0) as f
      where ($3 is null or t.chapter_number = $3)
        and not exists (select 1 from wanted where f.l not like '%%' || wanted.pattern || '%%')
    ),
    scored as (
      select m.chapter_number, m.verse_number, m.body,
        (case when m.l like '%%' || replace(replace(replace(public.search_fold($2), '\', '\\'), '%%', '\%%'), '_', '\_') || '%%' then 100 else 0 end)
        + 10 * (
          select coalesce(sum(regexp_count(m.l, '\m' || regexp_replace(wanted.core, '([^[:alnum:]])', '\\\1', 'g') || '\M')), 0)
          from wanted
          where length(wanted.core) > 1
        ) as score,
        count(*) over () as total
      from matched m
    )
    select s.chapter_number, s.verse_number, s.body, s.score::integer, s.total
    from scored s
    order by s.score desc, s.chapter_number, s.verse_number
    limit $4
  $q$, p_translation, tbl)
  using words, p_phrase, p_only_chapter, max_rows;
end
$$;
comment on function public.search_quran(text[], text, text, text, integer, integer) is 'Ranked keyword search over one text table in one translation. Every word must appear; phrase first, then occurrences.';

create function public.search_quran_documents(p_words text[], p_phrase text, p_max_rows integer default 100)
  returns table (document text, appendix_number integer, title text, block integer, page text, body text,
    score integer, total bigint)
language sql stable set search_path = '' as $$
  with wanted as (
    select public.search_fold(w) as w,
           replace(replace(replace(public.search_fold(w), '\', '\\'), '%', '\%'), '_', '\_') as pattern
    from unnest(p_words[1:12]) as w
    where length(w) > 0
  ),
  hits as (
    select b.document, b.position, b.page, b.plain as body, public.search_fold(b.plain) as l
    from public.quran_document_blocks b
    where exists (select 1 from wanted)
      and b.plain <> ''
  ),
  matched as (
    select h.* from hits h
    where not exists (select 1 from wanted where h.l not like '%' || wanted.pattern || '%')
  ),
  scored as (
    select h.document, h.position, h.page, h.body,
      (case when h.l like '%' || replace(replace(replace(public.search_fold(p_phrase), '\', '\\'), '%', '\%'), '_', '\_') || '%' then 100 else 0 end)
      + 10 * (
        select coalesce(sum((length(h.l) - length(replace(h.l, wanted.w, ''))) / length(wanted.w)), 0)
        from wanted
      ) as score,
      count(*) over () as total
    from matched h
  )
  select s.document, d.appendix_number, d.title, s.position, s.page, s.body, s.score::integer, s.total
  from scored s
  join public.quran_documents d on d.key = s.document
  order by d.position, s.position
  limit greatest(1, least(p_max_rows, 500))
$$;
comment on function public.search_quran_documents(text[], text, integer) is 'Keyword search over the introduction and the appendices, block by block, in reading order. Every word must appear.';

create function public.save_quran_day(p_day date, p_theme text, p_verse text, p_heading text, p_reminder text)
  returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer replaces a day' using errcode = '42501';
  end if;
  if p_day < (now() at time zone 'utc')::date then
    raise exception 'a day that has gone out stays as it went' using errcode = '22023';
  end if;
  if not exists (select 1 from public.quran_verse_notes n where n.verse_id = p_verse) then
    raise exception 'the verse has no note to give as its overview' using errcode = '22023';
  end if;
  insert into public.quran_days as d (date, theme, verse_id, heading, reminder, model, prompt_version, edited_at)
  values (p_day, btrim(p_theme), p_verse, nullif(btrim(p_heading), ''), btrim(p_reminder), 'developer', 'edited', now())
  on conflict on constraint quran_days_pkey do update set
    theme = excluded.theme, verse_id = excluded.verse_id, heading = excluded.heading,
    reminder = excluded.reminder, edited_at = now();
end;
$$;
comment on function public.save_quran_day(date, text, text, text, text) is 'A developer replaces a day''s theme, verse, reminder title and reminder before it goes out.';

create function public.replace_quran_suggestions(p_batch jsonb, p_expected integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if jsonb_typeof(p_batch) is distinct from 'array' then
    raise exception 'a batch is a JSON array of cards, got %', coalesce(jsonb_typeof(p_batch), 'nothing');
  end if;
  if p_expected is null then
    raise exception 'a batch needs the number of cards it is expected to hold, got null';
  end if;
  if jsonb_array_length(p_batch) <> p_expected then
    raise exception 'a batch is exactly % cards, got %', p_expected, jsonb_array_length(p_batch);
  end if;
  -- The stack's safeupdate guard wants a clause on every delete; the primary key is never null.
  delete from public.quran_suggestions where slot is not null;
  insert into public.quran_suggestions
    (slot, section, kind, title, note, figure, chapter_number, verse_number, appendix_number, query, position, generated_at)
  select r.slot, r.section, r.kind, r.title, r.note, r.figure, r.chapter_number, r.verse_number,
    r.appendix_number, r.query, r.position, now()
  from jsonb_to_recordset(p_batch) as r(
    slot text, section text, kind text, title text, note text, figure text,
    chapter_number integer, verse_number integer, appendix_number integer, query text, position integer
  );
  get diagnostics n = row_count;
  if n <> p_expected then
    raise exception 'inserted % of % cards', n, p_expected;
  end if;
  return n;
end
$$;
comment on function public.replace_quran_suggestions(jsonb, integer) is 'Replaces every row of quran_suggestions with the batch, atomically. Service role only.';

/* The ai service's searches. A function that sets an hnsw option needs the extension loaded first. */

select '[0]'::extensions.vector;

create function public.search_ai_library(
  p_query text, p_query_embedding extensions.vector default null, p_match_count integer default 8,
  p_only_sources text[] default null, p_include_private boolean default false, p_only_work uuid default null,
  p_only_sections text[] default null
) returns table (passage_id uuid, source_id text, source_kind text, source_public boolean, document_key text,
    document_title text, document_url text, document_meta jsonb, locator text, body text, meta jsonb,
    score double precision, section_slug text)
language sql stable security definer
set search_path = public, extensions
set "hnsw.ef_search" = '100'
set "hnsw.iterative_scan" = 'strict_order'
as $$
  with eligible as (
    select s.id, s.kind
    from public.ai_sources s
    where s.enabled
      and (p_only_sources is null or s.id = any(p_only_sources))
  ),
  words as (
    select websearch_to_tsquery('english', coalesce(p_query, '')) as q
  ),
  in_section as (
    select d.id as document_id, coalesce(p.slug, s.slug) as section,
      (s.ai_enabled and coalesce(p.ai_enabled, true)) as answers,
      coalesce(s.ai_weight, p.ai_weight, 1)::double precision as weight
    from public.ai_documents d
    join public.library_works w on w.id = d.library_work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves p on p.id = s.parent_id
  ),
  by_meaning as (
    select p.id, row_number() over (order by p.embedding <=> p_query_embedding) as rank
    from public.ai_passages p
    where p_query_embedding is not null and p.embedding is not null
      and p.source_id = any(array(select id from eligible))
      and p.document_id in (select document_id from in_section where answers and (p_only_sections is null or section = any(p_only_sections)))
      and public.library_document_allowed(p.document_id, p_include_private, p_only_work)
    order by p.embedding <=> p_query_embedding
    limit 60
  ),
  by_words as (
    select p.id, row_number() over (order by ts_rank_cd(p.search, w.q) desc) as rank
    from public.ai_passages p
    cross join words w
    where numnode(w.q) > 0 and p.search @@ w.q
      and p.source_id = any(array(select id from eligible))
      and p.document_id in (select document_id from in_section where answers and (p_only_sections is null or section = any(p_only_sections)))
      and public.library_document_allowed(p.document_id, p_include_private, p_only_work)
    order by ts_rank_cd(p.search, w.q) desc
    limit 60
  ),
  fused as (
    select coalesce(m.id, k.id) as id,
      coalesce(1.0 / (60 + m.rank), 0) + coalesce(1.0 / (60 + k.rank), 0) as rrf
    from by_meaning m
    full outer join by_words k on k.id = m.id
  ),
  ranked as (
    select p.id as passage_id, e.id as source_id, e.kind as source_kind,
      (select access = 'public' from public.library_works where id = d.library_work_id) as source_public, d.key as document_key,
      d.title as document_title, d.url as document_url, d.meta as document_meta, p.locator,
      p.body, p.meta, (f.rrf * i.weight * p.quality)::double precision as score,
      row_number() over (partition by d.id order by f.rrf * p.quality desc) as in_document,
      i.section as section_slug
    from fused f
    join public.ai_passages p on p.id = f.id
    join public.ai_documents d on d.id = p.document_id and d.enabled
    join eligible e on e.id = d.source_id
    join in_section i on i.document_id = d.id
  )
  select passage_id, source_id, source_kind, source_public, document_key, document_title, document_url,
    document_meta, locator, body, meta, score, section_slug
  from ranked
  where in_document <= 2
  order by score desc
  limit greatest(1, least(p_match_count, 50));
$$;
comment on function public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[]) is 'Hybrid search over the AI library: meaning and words fused by rank, narrowed to the Library''s sections, weighted by shelf.';

create function public.search_ai_positions(
  p_query text, p_query_embedding extensions.vector default null, p_match_count integer default 6,
  p_only_sections text[] default null, p_include_private boolean default false, p_only_work uuid default null
) returns table (position_id uuid, statement text, voice text, work_id uuid, work_slug text, work_title text,
    work_format text, work_author text, section_slug text, work_ref jsonb, score double precision, evidence jsonb)
language sql stable security definer
set search_path = public, extensions
as $$
  with words as (
    -- Any of the question's words: a statement is short, so asking for all of them finds none.
    select to_tsquery('english', coalesce(nullif(array_to_string(tsvector_to_array(to_tsvector('english', coalesce(p_query, ''))), ' | '), ''), '')) as q
  ),
  eligible as (
    select p.id, w.id as work_id, w.slug, w.title, w.format, w.domain_ref,
      coalesce(sp.slug, s.slug) as section,
      -- His own work and scripture stand whole; another writer's, or one unresolved (the
      -- newsletter, a mix of writers), at half, so his own words lead where both speak.
      (coalesce(s.ai_weight, sp.ai_weight, 1) * case when w.authority in ('primary', 'scripture') then 1 else 0.5 end)::double precision as weight
    from public.ai_positions p
    join public.library_works w on w.id = p.work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves sp on sp.id = s.parent_id
    where p.state = 'approved'
      and w.status = 'published' and w.ai_allowed
      and (w.access = 'public' or (p_include_private and auth.role() = 'service_role'))
      and (s.ai_enabled and coalesce(sp.ai_enabled, true))
      and (p_only_sections is null or coalesce(sp.slug, s.slug) = any(p_only_sections))
      and (p_only_work is null or w.id = p_only_work)
      and exists (select 1 from public.ai_position_evidence e where e.position_id = p.id and e.state = 'valid')
  ),
  by_meaning as (
    select v.position_id as id, row_number() over (order by v.embedding <=> p_query_embedding) as rank
    from public.ai_position_vectors v
    where p_query_embedding is not null and v.position_id in (select id from eligible)
    order by v.embedding <=> p_query_embedding
    limit 40
  ),
  by_words as (
    select p.id, row_number() over (order by ts_rank_cd(p.search, w.q) desc) as rank
    from public.ai_positions p
    cross join words w
    where numnode(w.q) > 0 and p.search @@ w.q and p.id in (select id from eligible)
    order by ts_rank_cd(p.search, w.q) desc
    limit 40
  ),
  fused as (
    select coalesce(m.id, k.id) as id,
      coalesce(1.0 / (60 + m.rank), 0) + coalesce(1.0 / (60 + k.rank), 0) as rrf
    from by_meaning m
    full outer join by_words k on k.id = m.id
  )
  select p.id, p.statement, p.voice, e.work_id, e.slug, e.title, e.format,
    public.library_credit_line(e.work_id), e.section, e.domain_ref,
    (f.rrf * e.weight)::double precision as score,
    (select jsonb_agg(jsonb_build_object('quote', v.quote, 'location', v.location, 'part', v.part, 'voice', v.voice) order by v.part, v.id)
      from public.ai_position_evidence v where v.position_id = p.id and v.state = 'valid') as evidence
  from fused f
  join public.ai_positions p on p.id = f.id
  join eligible e on e.id = p.id
  order by score desc
  limit greatest(1, least(p_match_count, 30));
$$;
comment on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) is 'Approved positions with a valid quote, by meaning and words fused by rank, narrowed to the Library''s sections, weighted by shelf and by the work''s authority. The ai service''s alone.';

create function public.search_library(
  p_query text, p_query_embedding extensions.vector default null, p_only_sources text[] default null,
  p_per_source integer default 3, p_places integer default 3, p_only_work uuid default null,
  p_only_sections text[] default null
) returns table (source_id text, source_kind text, document_key text, document_title text, document_url text,
    document_meta jsonb, score double precision, places jsonb, section_slug text)
language sql stable security definer
set search_path = public, extensions
set "hnsw.ef_search" = '100'
set "hnsw.iterative_scan" = 'strict_order'
as $$
  with asked as (
    select websearch_to_tsquery('english', left(coalesce(p_query, ''), 200)) as q
  ),
  params as (
    select
      greatest(1, least(p_per_source, 50)) as each_source,
      greatest(1, least(p_places, 5)) as each_document,
      -- Enough candidates for the documents asked for, since several passages make one document.
      greatest(40, least(p_per_source, 50) * 4) as pool,
      a.q as q_all,
      -- Any of the words the reader wants: the query without what it excludes (querytree drops a
      -- negated branch, and answers T when nothing indexable is left), its ands turned to ors.
      case when querytree(a.q) not in ('', 'T')
        then replace(querytree(a.q), ' & ', ' | ')::tsquery end as q_any,
      -- What the reader excludes ("-anger", "-"two words""), any of which rules a passage out.
      (
        select string_agg(m[1], ' | ')::tsquery
        from regexp_matches(a.q::text, '!\s*(''(?:[^'']|'''')+''|\([^)]*\))', 'g') as m
      ) as q_not
    from asked a
  ),
  -- Where each document sits in the Library: its work's section (the shelf's parent, or the
  -- shelf itself), which is what a scope narrows to; whether its shelf and section are in
  -- answers; and how much its shelf counts (its own weight, else its section's, else even).
  in_section as materialized (
    select d.id as document_id, coalesce(p.slug, s.slug) as section,
      (s.ai_enabled and coalesce(p.ai_enabled, true)) as answers,
      coalesce(s.ai_weight, p.ai_weight, 1)::double precision as weight
    from public.ai_documents d
    join public.library_works w on w.id = d.library_work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves p on p.id = s.parent_id
  ),
  eligible as (
    select s.id, s.kind
    from public.ai_sources s
    where s.enabled
      and (p_only_sources is null or s.id = any(p_only_sources))
  ),
  -- Each source finds its own candidates, the nearest by meaning and the best by words, so every
  -- set under Everything has its own. They are then scored on what they are, not on where they
  -- stood among their own source's: a rank says nothing across sources, and made the best few of
  -- a few hundred appendix passages the equals of the best few of six thousand verses.
  candidates as materialized (
    select e.id as source_id, e.kind, c.id as passage_id
    from eligible e
    cross join params x
    cross join lateral (
      (
        select p.id
        from public.ai_passages p
        where p.source_id = e.id and p_query_embedding is not null and p.embedding is not null
          and (x.q_not is null or not p.search @@ x.q_not)
          and p.document_id in (select document_id from in_section where answers and (p_only_sections is null or section = any(p_only_sections)))
          and public.library_document_allowed(p.document_id, false, p_only_work)
        order by p.embedding <=> p_query_embedding
        limit x.pool
      )
      union
      (
        select p.id
        from public.ai_passages p
        where p.source_id = e.id and x.q_any is not null and p.search @@ x.q_any
          and (x.q_not is null or not p.search @@ x.q_not)
          and p.document_id in (select document_id from in_section where answers and (p_only_sections is null or section = any(p_only_sections)))
          and public.library_document_allowed(p.document_id, false, p_only_work)
        order by (p.search @@ x.q_all) desc, ts_rank_cd(p.search, x.q_any) desc
        limit x.pool
      )
    ) c
  ),
  -- A passage's relevance: how near it is in meaning (cosine similarity, the same measure in every
  -- source), a quarter of how strongly it holds the words (ts_rank_cd scaled to 0 to 1), and a
  -- little more for holding every word asked for; then its shelf's weight and its own quality.
  scored as (
    select c.source_id, c.kind, p.id, p.document_id, p.position, p.locator, p.body, p.meta,
      (
        (
          case when p_query_embedding is not null and p.embedding is not null
            then 1 - (p.embedding <=> p_query_embedding) else 0 end
          + case when x.q_any is not null
            then 0.25 * ts_rank_cd(p.search, x.q_any, 32) else 0 end
          + case when x.q_any is not null and p.search @@ x.q_all then 0.05 else 0 end
        ) * i.weight * p.quality
      )::double precision as score,
      case when c.kind = 'quran' then 'p' || p.id else 'd' || p.document_id end as hit
    from candidates c
    cross join params x
    join public.ai_passages p on p.id = c.passage_id
    join public.ai_documents d on d.id = p.document_id and d.enabled
    join in_section i on i.document_id = d.id
  ),
  ranked_places as (
    select s.*, row_number() over (partition by s.hit order by s.score desc) as in_hit
    from scored s
  ),
  -- A document is as good as its best place, and a little better for a second.
  hits as (
    select r.source_id, r.kind, r.hit, (array_agg(r.document_id))[1] as document_id,
      max(r.score) + 0.1 * coalesce(max(r.score) filter (where r.in_hit = 2), 0) as score
    from ranked_places r
    group by r.source_id, r.kind, r.hit
  ),
  top as (
    select h.*, row_number() over (partition by h.source_id order by h.score desc) as in_source
    from hits h
  )
  select t.source_id, t.kind, d.key, d.title, d.url, d.meta, t.score,
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'locator', r.locator, 'meta', r.meta, 'text', w.text,
          -- Where the window starts in the passage, in characters (0 when it is not found), so a
          -- link can land on the block that holds it.
          'at', greatest(0, strpos(r.body, left(g.plain, 40)) - 1)
        )
        order by r.position
      )
      from ranked_places r
      -- The words the reader wants are marked, never one they excluded. With none (a query of
      -- exclusions or of common words alone), the passage's opening words.
      cross join lateral (
        select case when x.q_any is null
          then substring(r.body from '^\S+(?:\s+\S+){0,44}')
          else ts_headline(
            'english', r.body, x.q_any,
            'StartSel=' || chr(10214) || ', StopSel=' || chr(10215)
              || ', MaxWords=45, MinWords=20, ShortWord=2, MaxFragments=1'
          )
        end as h
      ) f
      cross join lateral (
        select translate(f.h, chr(10214) || chr(10215), '') as plain
      ) g
      -- A verse's passage is its text, then "Footnote:" and the note, which has another author. A
      -- window that starts in the note, past where the passage says so, says so itself.
      cross join lateral (
        select case when r.kind = 'quran'
          and strpos(r.body, ' Footnote: ') > 0
          and strpos(r.body, left(g.plain, 40)) - 1 > strpos(r.body, ' Footnote: ')
          then 'Footnote: ' else '' end as label
      ) n
      -- A window cut from inside the passage says so at the edge it was cut.
      cross join lateral (
        select
          n.label
          || case when left(r.body, 24) <> left(g.plain, 24) then '... ' else '' end
          || f.h
          || case when right(r.body, 24) <> right(g.plain, 24) then ' ...' else '' end as text
      ) w
      where r.hit = t.hit and r.in_hit <= x.each_document
    ) as places,
    (select i.section from in_section i where i.document_id = d.id) as section_slug
  from top t
  join public.ai_documents d on d.id = t.document_id
  cross join params x
  where t.in_source <= x.each_source
  order by t.score desc;
$$;
comment on function public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[]) is 'The reader''s search: each source''s best documents by relevance, narrowed to the Library''s sections, weighted by shelf.';

/* Grants: exactly the callers each had. */

revoke all on function
  public.notification_device_for(uuid, text),
  public.register_notification_device(text, text, text, jsonb, text, text, text, boolean, uuid, text),
  public.set_notification_device(uuid, text, boolean, jsonb, jsonb, boolean),
  public.remove_notification_device(uuid, text),
  public.send_test_notification(uuid, text, text),
  public.admin_set_notification_device(uuid, boolean),
  public.admin_remove_notification_device(uuid),
  public.plan_notification_deliveries(uuid, text, timestamptz, jsonb),
  public.claim_notification_deliveries(integer),
  public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb),
  public.save_notification_template(text, text, text, text),
  public.publish_notification_announcement(text, text, text, text, boolean, jsonb),
  public.withdraw_notification_announcement(uuid),
  public.announcement_reach(jsonb),
  public.unsubscribe_email(text),
  public.member_notification_preferences(uuid),
  public.member_ai_usage(uuid),
  public.notices_for(text, text),
  public.save_notice(text, text, text, jsonb, text, text, boolean, timestamptz, timestamptz, uuid),
  public.set_notice_published(uuid, boolean),
  public.remove_notice(uuid),
  public.set_member(uuid, jsonb),
  public.set_religion(text),
  public.set_preference(text, jsonb),
  public.set_practice_place(text, double precision, double precision, text),
  public.set_role(text, public.app_role),
  public.community_history(text, integer),
  public.save_community(text, jsonb, boolean),
  public.remove_community(text),
  public.save_contact(text, jsonb, uuid),
  public.remove_contact(uuid),
  public.link_contact(text, uuid),
  public.unlink_contact(text, uuid),
  public.save_location(text, jsonb, uuid),
  public.remove_location(uuid),
  public.link_location(text, uuid),
  public.unlink_location(text, uuid),
  public.save_meetup(text, jsonb, uuid),
  public.save_online_community(text, jsonb, boolean),
  public.remove_online_community(text),
  public.reorder_online_communities(text[]),
  public.save_online_contact(text, jsonb),
  public.link_online_contact(text, uuid),
  public.unlink_online_contact(text, uuid),
  public.content_versions(text[]),
  public.quran_chapter_words(integer, integer),
  public.quran_root(text),
  public.quran_root_verses(text, text, text, integer, integer),
  public.search_quran(text[], text, text, text, integer, integer),
  public.search_quran_documents(text[], text, integer),
  public.save_quran_day(date, text, text, text, text),
  public.replace_quran_suggestions(jsonb, integer),
  public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[]),
  public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid),
  public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[])
from public, anon, authenticated;

-- Anyone, signed in or not.
grant execute on function
  public.register_notification_device(text, text, text, jsonb, text, text, text, boolean, uuid, text),
  public.set_notification_device(uuid, text, boolean, jsonb, jsonb, boolean),
  public.remove_notification_device(uuid, text),
  public.send_test_notification(uuid, text, text),
  public.unsubscribe_email(text),
  public.notices_for(text, text),
  public.content_versions(text[]),
  public.quran_chapter_words(integer, integer),
  public.quran_root(text),
  public.quran_root_verses(text, text, text, integer, integer),
  public.search_quran(text[], text, text, text, integer, integer),
  public.search_quran_documents(text[], text, integer)
to anon, authenticated, service_role;

-- A signed-in person; each asks its own role inside.
grant execute on function
  public.admin_set_notification_device(uuid, boolean),
  public.admin_remove_notification_device(uuid),
  public.save_notification_template(text, text, text, text),
  public.publish_notification_announcement(text, text, text, text, boolean, jsonb),
  public.withdraw_notification_announcement(uuid),
  public.announcement_reach(jsonb),
  public.member_notification_preferences(uuid),
  public.member_ai_usage(uuid),
  public.save_notice(text, text, text, jsonb, text, text, boolean, timestamptz, timestamptz, uuid),
  public.set_notice_published(uuid, boolean),
  public.remove_notice(uuid),
  public.set_member(uuid, jsonb),
  public.set_religion(text),
  public.set_preference(text, jsonb),
  public.set_practice_place(text, double precision, double precision, text),
  public.community_history(text, integer),
  public.save_community(text, jsonb, boolean),
  public.remove_community(text),
  public.save_contact(text, jsonb, uuid),
  public.remove_contact(uuid),
  public.link_contact(text, uuid),
  public.unlink_contact(text, uuid),
  public.save_location(text, jsonb, uuid),
  public.remove_location(uuid),
  public.link_location(text, uuid),
  public.unlink_location(text, uuid),
  public.save_meetup(text, jsonb, uuid),
  public.save_online_community(text, jsonb, boolean),
  public.remove_online_community(text),
  public.reorder_online_communities(text[]),
  public.save_online_contact(text, jsonb),
  public.link_online_contact(text, uuid),
  public.unlink_online_contact(text, uuid),
  public.save_quran_day(date, text, text, text, text)
to authenticated, service_role;

-- The services' alone.
grant execute on function
  public.notification_device_for(uuid, text),
  public.plan_notification_deliveries(uuid, text, timestamptz, jsonb),
  public.claim_notification_deliveries(integer),
  public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb),
  public.set_role(text, public.app_role),
  public.replace_quran_suggestions(jsonb, integer),
  public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[]),
  public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid),
  public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[])
to service_role;
grant execute on function public.time_zone_ok(text) to service_role;
