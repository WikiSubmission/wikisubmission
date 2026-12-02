-- Signing out keeps an iOS device as a muted guest. Signing in on it again took the device as it
-- was, muted, and nothing turned it back on, so the dashboard read every such phone as "Muted on
-- the device" however its switches stood. An account registering the device now unmutes it,
-- whether signing in or launching the app already signed in, so a phone muted today comes back
-- on its next launch: an account that registers its device wants it. Signing out still mutes
-- it. An admin's mute of an account's device holds until that app next registers; an admin
-- who means it for good removes the device.

create or replace function public.register_notification_endpoint(
  kind text, address text, label text,
  keys jsonb default null, environment text default null, app_version text default null,
  locale text default null, hour12 boolean default true,
  endpoint uuid default null, secret text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  device public.notification_endpoints;
  proven boolean := false;
  fresh text;
begin
  if kind = 'web' and address !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)/' then
    raise exception 'not a push service' using errcode = '22023';
  end if;
  if endpoint is not null then
    device := public.notification_endpoint_for(endpoint, secret);
    proven := device.id is not null and secret is not null;
  end if;
  if device.id is null then
    select * into device from public.notification_endpoints e
    where e.kind = register_notification_endpoint.kind and e.address = register_notification_endpoint.address;
  elsif device.address <> register_notification_endpoint.address then
    -- A rotated token: the new address may already stand as a device of its own.
    delete from public.notification_endpoints e
    where e.kind = register_notification_endpoint.kind and e.address = register_notification_endpoint.address and e.id <> device.id;
  end if;
  if not proven then fresh := encode(extensions.gen_random_bytes(24), 'base64'); end if;

  if device.id is null then
    insert into public.notification_endpoints
      (user_id, kind, address, keys, environment, label, app_version, locale, hour12, secret_hash)
    values (me, kind, address, keys, environment, btrim(label), app_version, locale,
      coalesce(hour12, true), public.notification_secret_hash(fresh))
    returning * into device;
    return jsonb_build_object('id', device.id, 'secret', fresh);
  end if;

  update public.notification_endpoints e set
    address = register_notification_endpoint.address,
    keys = register_notification_endpoint.keys,
    environment = register_notification_endpoint.environment,
    label = btrim(register_notification_endpoint.label),
    app_version = register_notification_endpoint.app_version,
    locale = register_notification_endpoint.locale,
    hour12 = coalesce(register_notification_endpoint.hour12, true),
    secret_hash = case when fresh is null then e.secret_hash else public.notification_secret_hash(fresh) end,
    seen_at = now(),
    disabled_at = null,
    disabled_reason = null,
    plan_hash = null,
    user_id = me,
    -- Signing out keeps the device as a muted guest; an account registering it (signing in, or
    -- launching the app already signed in) wants it, so it is unmuted.
    enabled = case
      when me is null and e.user_id is not null then false
      when me is not null then true
      else e.enabled end,
    settings = case when me is not null then '{}'::jsonb
      when e.user_id is not null then '{}'::jsonb else e.settings end,
    place_label = case when me is null and e.user_id is null then e.place_label end,
    latitude = case when me is null and e.user_id is null then e.latitude end,
    longitude = case when me is null and e.user_id is null then e.longitude end,
    time_zone = case when me is null and e.user_id is null then e.time_zone end
  where e.id = device.id;

  -- A guest device signing in: its choices become the account's when the account has none.
  if me is not null and device.user_id is null and device.settings <> '{}'::jsonb
    and not exists (select 1 from public.preferences p where p.user_id = me and p.key like 'notify.%') then
    insert into public.preferences (user_id, key, value)
    select me, s.key, s.value from jsonb_each(device.settings) s where s.key like 'notify.%'
    on conflict (user_id, key) do nothing;
  end if;
  return jsonb_build_object('id', device.id, 'secret', fresh);
end;
$$;
