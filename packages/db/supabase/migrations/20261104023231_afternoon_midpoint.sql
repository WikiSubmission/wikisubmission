-- The afternoon prayer at the midpoint between noon and sunset, a choice a few prefer and none by
-- default (`MIDPOINT_PREFERENCE` in the shared contract). An account keeps it among its
-- preferences and a guest's device among its settings, as `practice.midpoint`, true or false, so
-- the reminders and the emails read it where they read the notification choices. The key moves
-- with a guest's other settings when the guest signs in (`register_notification_device`).

alter table public.preferences drop constraint preferences_key_check;
alter table public.preferences add constraint preferences_key_check
  check (key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$' or key = 'practice.midpoint');

create or replace function public.set_preference(p_key text, p_value jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'no such account' using errcode = '42501'; end if;
  if p_key is null or not (
    p_key ~ '^(notify|email)\.[a-z][a-z0-9.-]{0,60}$'
    or (p_key = 'practice.midpoint' and jsonb_typeof(p_value) = 'boolean')
  ) then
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

create or replace function public.set_notification_device(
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
    where not (
      (s.key ~ '^notify\.[a-z][a-z0-9.-]{0,60}$' and (
        jsonb_typeof(s.value) in ('boolean', 'number')
        or (s.key = 'notify.sound' and jsonb_typeof(s.value) = 'string' and (s.value #>> '{}') ~ '^[a-z][a-z-]{0,39}$')
      ))
      or (s.key = 'practice.midpoint' and jsonb_typeof(s.value) = 'boolean')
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
