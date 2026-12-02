-- A notification's sound (docs/Features/notifications.md): one of the app's own, kept as
-- `notify.sound`, an account's in its preferences and a guest's in its device's settings. A guest's
-- settings took only switches and numbers; this one is a sound's id, so a string is let in for it
-- alone. The worker checks the id against the contract's sounds.

create or replace function public.set_notification_endpoint(
  endpoint uuid, secret text default null, enabled boolean default null,
  settings jsonb default null, place jsonb default null, forget_place boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  device public.notification_endpoints := public.notification_endpoint_for(endpoint, secret);
begin
  if device.id is null then raise exception 'no such device' using errcode = '42501'; end if;
  if (settings is not null or place is not null or forget_place) and device.user_id is not null then
    raise exception 'an account''s choices are its preferences' using errcode = '22023';
  end if;
  if settings is not null and (jsonb_typeof(settings) <> 'object' or exists (
    select 1 from jsonb_each(settings) s
    where s.key !~ '^notify\.[a-z.]{1,40}$'
      or not (
        jsonb_typeof(s.value) in ('boolean', 'number')
        or (s.key = 'notify.sound' and jsonb_typeof(s.value) = 'string' and (s.value #>> '{}') ~ '^[a-z][a-z-]{0,39}$')
      )
  )) then
    raise exception 'not a notification setting' using errcode = '22023';
  end if;
  if place is not null and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = place->>'timeZone') then
    raise exception 'no such time zone' using errcode = '22023';
  end if;
  update public.notification_endpoints e set
    enabled = coalesce(set_notification_endpoint.enabled, e.enabled),
    settings = coalesce(set_notification_endpoint.settings, e.settings),
    place_label = case when forget_place then null when place is not null then btrim(place->>'label') else e.place_label end,
    latitude = case when forget_place then null when place is not null then (place->>'latitude')::double precision else e.latitude end,
    longitude = case when forget_place then null when place is not null then (place->>'longitude')::double precision else e.longitude end,
    time_zone = case when forget_place then null when place is not null then place->>'timeZone' else e.time_zone end,
    seen_at = now()
  where e.id = device.id;
end;
$$;
comment on function public.set_notification_endpoint(uuid, text, boolean, jsonb, jsonb, boolean) is 'Mutes or unmutes a device, and keeps a guest device''s own choices, its sound and its city.';
