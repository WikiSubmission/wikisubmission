-- Notifications (docs/Features/notifications.md): the devices that take them, what the notify
-- worker plans and sends to each, and a record of its passes. All runtime data. A device writes
-- itself only through the functions here; a member reads their own devices without the address
-- or keys; deliveries and runs are the worker's alone.

create table public.notification_endpoints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('apns', 'fcm', 'web')),
  address text not null check (length(address) between 8 and 2048),
  keys jsonb,
  environment text check (environment in ('production', 'sandbox')),
  label text not null check (length(btrim(label)) between 1 and 60 and label !~ '[[:cntrl:]]'),
  app_version text check (length(app_version) <= 40),
  locale text check (length(locale) <= 35),
  hour12 boolean not null default true,
  secret_hash bytea not null,
  -- A guest's own choices and city, until the device is linked to an account.
  settings jsonb not null default '{}'::jsonb check (pg_column_size(settings) <= 4096),
  place_label text check (length(place_label) <= 160),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  time_zone text check (length(time_zone) <= 100),
  -- The device's own mute, apart from the account's streams.
  enabled boolean not null default true,
  -- What the worker last planned from, so an unchanged device is not planned again.
  plan_hash text,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  disabled_at timestamptz,
  disabled_reason text,
  unique (kind, address),
  check (kind <> 'web' or (keys ? 'p256dh' and keys ? 'auth')),
  check (kind <> 'apns' or environment is not null),
  check ((latitude is null) = (longitude is null) and (latitude is null) = (time_zone is null))
);
comment on table public.notification_endpoints is 'A phone or browser that takes notifications: its push address, its owner (null for a guest), and a guest''s own choices and city. Runtime data, written only through the notification functions.';
create index notification_endpoints_user on public.notification_endpoints (user_id);

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references public.notification_endpoints(id) on delete cascade,
  stream text not null,
  key text not null,
  due_at timestamptz not null,
  expires_at timestamptz not null,
  payload jsonb,
  test boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'missed', 'failed', 'cancelled')),
  attempts integer not null default 0,
  next_attempt_at timestamptz,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (endpoint_id, key)
);
comment on table public.notification_deliveries is 'One notification for one device: planned by the notify worker from the streams, or a test asked for, then sent, missed, failed or cancelled. Runtime data, the worker''s alone.';
create index notification_deliveries_due on public.notification_deliveries (status, due_at);

create table public.notification_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  ok boolean not null,
  planned integer not null default 0,
  sent integer not null default 0,
  retried integer not null default 0,
  missed integer not null default 0,
  failed integer not null default 0,
  disabled integer not null default 0,
  error text
);
comment on table public.notification_runs is 'A pass of the notify worker that planned or sent something, or failed: the Developer dashboard reads them.';
create index notification_runs_started on public.notification_runs (started_at desc);

alter table public.notification_endpoints enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.notification_runs enable row level security;
-- The schema's defaults grant every new table to the browser's roles; these grant only a column list.
revoke all on public.notification_endpoints, public.notification_deliveries, public.notification_runs
  from anon, authenticated;
create policy "Members read their own devices" on public.notification_endpoints
  for select to authenticated using (user_id = (select auth.uid()));
grant select (id, kind, label, environment, app_version, enabled, created_at, seen_at, disabled_at, disabled_reason)
  on public.notification_endpoints to authenticated;
grant all on public.notification_endpoints, public.notification_deliveries, public.notification_runs to service_role;

-- The secret a device keeps, as stored.
create function public.notification_secret_hash(secret text) returns bytea
language sql immutable set search_path = '' as $$
  select extensions.digest(convert_to(secret, 'UTF8'), 'sha256')
$$;
revoke all on function public.notification_secret_hash(text) from public, anon, authenticated;

-- The device a caller may act on: their own, or a guest's by the secret it keeps.
create function public.notification_endpoint_for(endpoint uuid, secret text) returns public.notification_endpoints
language sql stable security definer set search_path = '' as $$
  select e.* from public.notification_endpoints e
  where e.id = endpoint
    and ((auth.uid() is not null and e.user_id = auth.uid())
      or (secret is not null and e.secret_hash = public.notification_secret_hash(secret)))
$$;
revoke all on function public.notification_endpoint_for(uuid, text) from public, anon, authenticated;

/*
 * A device says where it is and what it is: on first launch, on its token changing, on the
 * system's permission or its locale changing, and on signing in or out. The address is the device:
 * whoever presents it holds the device. The id and secret let a device that knows them change its
 * address (a rotated token). Signed in, the device is the account's: a guest's choices move to an
 * account that has none, and its city is dropped for the account's. Signed out, an account's device
 * stays as a muted guest. Returns the id, and a new secret whenever the caller did not prove one.
 */
create function public.register_notification_endpoint(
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
    -- Signing out keeps the device as a muted guest; another account takes it as it was.
    enabled = case when me is null and e.user_id is not null then false else e.enabled end,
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
comment on function public.register_notification_endpoint(text, text, text, jsonb, text, text, text, boolean, uuid, text) is 'A device registers or reports its state, signed in or as a guest; returns its id and, unless it proved its secret, a new one.';

/*
 * A device's own state: muted or not, and for a guest its choices and city. The account's choices
 * and city are its preferences and practice_places.
 */
create function public.set_notification_endpoint(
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
    where s.key !~ '^notify\.[a-z.]{1,40}$' or jsonb_typeof(s.value) not in ('boolean', 'number')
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
comment on function public.set_notification_endpoint(uuid, text, boolean, jsonb, jsonb, boolean) is 'Mutes or unmutes a device, and keeps a guest device''s own choices and city.';

create function public.remove_notification_endpoint(endpoint uuid, secret text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  device public.notification_endpoints := public.notification_endpoint_for(endpoint, secret);
begin
  if device.id is null then raise exception 'no such device' using errcode = '42501'; end if;
  delete from public.notification_endpoints where id = device.id;
end;
$$;
comment on function public.remove_notification_endpoint(uuid, text) is 'Forgets a device: its owner''s, or a guest''s by its secret.';

/*
 * A test of a stream, sent now to one of the caller's own devices: the worker, which looks for
 * what is due every few seconds, builds it as it would next arrive and sends it, under a key of
 * its own so it never stands in for the real one.
 * A few an hour per person and one a minute per device.
 */
create function public.send_test_notification(endpoint uuid, stream text, secret text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  device public.notification_endpoints := public.notification_endpoint_for(endpoint, secret);
  made uuid;
begin
  if device.id is null then raise exception 'no such device' using errcode = '42501'; end if;
  if stream !~ '^[a-z.]{1,40}$' then raise exception 'no such stream' using errcode = '22023'; end if;
  if exists (
    select 1 from public.notification_deliveries d
    where d.endpoint_id = device.id and d.test and d.created_at > now() - interval '1 minute'
  ) then
    raise exception 'one test a minute' using errcode = '54000';
  end if;
  if (
    select count(*) from public.notification_deliveries d
    join public.notification_endpoints e on e.id = d.endpoint_id
    where d.test and d.created_at > now() - interval '1 hour'
      and (e.id = device.id or (device.user_id is not null and e.user_id = device.user_id))
  ) >= 6 then
    raise exception 'six tests an hour' using errcode = '54000';
  end if;
  insert into public.notification_deliveries (endpoint_id, stream, key, due_at, expires_at, test)
  values (device.id, stream, 'test:' || stream || ':' || gen_random_uuid(), now(), now() + interval '10 minutes', true)
  returning id into made;
  return made;
end;
$$;
comment on function public.send_test_notification(uuid, text, text) is 'Asks the worker to send one stream now to the caller''s own device, as it would next arrive. Limited.';

-- The worker's own: plan a device's deliveries, claim what is due, and say how a send went.

/*
 * One device's plan up to `until`: each planned delivery made or moved (never one already sent),
 * and every pending delivery of the device in that span that the plan no longer has, cancelled.
 */
create function public.plan_notification_deliveries(
  endpoint uuid, hash text, until timestamptz, planned jsonb
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  insert into public.notification_deliveries (endpoint_id, stream, key, due_at, expires_at, payload)
  select endpoint, p->>'stream', p->>'key', (p->>'due_at')::timestamptz, (p->>'expires_at')::timestamptz, p->'payload'
  from jsonb_array_elements(planned) p
  on conflict (endpoint_id, key) do update set
    due_at = excluded.due_at, expires_at = excluded.expires_at, payload = excluded.payload
  where public.notification_deliveries.status = 'pending';
  get diagnostics n = row_count;
  update public.notification_deliveries d set status = 'cancelled'
  where d.endpoint_id = endpoint and d.status = 'pending' and not d.test and d.due_at <= until
    and d.key not in (select p->>'key' from jsonb_array_elements(planned) p);
  update public.notification_endpoints set plan_hash = hash where id = endpoint;
  return n;
end;
$$;

/** Up to `size` deliveries that are due, each claimed once however many workers ask. */
create function public.claim_notification_deliveries(size integer) returns setof public.notification_deliveries
language sql security definer set search_path = '' as $$
  update public.notification_deliveries d set status = 'sending', attempts = d.attempts + 1
  where d.id in (
    select x.id from public.notification_deliveries x
    where x.status = 'pending' and x.due_at <= now() and coalesce(x.next_attempt_at, x.due_at) <= now()
    order by x.due_at
    limit size
    for update skip locked
  )
  returning d.*
$$;

/** How a send went: sent, back to pending at `retry_at`, missed, failed, or cancelled. */
create function public.finish_notification_delivery(
  delivery uuid, outcome text, error text default null, retry_at timestamptz default null,
  payload jsonb default null
) returns void
language sql security definer set search_path = '' as $$
  update public.notification_deliveries d set
    status = case when outcome = 'retry' then 'pending' else outcome end,
    next_attempt_at = retry_at,
    last_error = error,
    payload = coalesce(finish_notification_delivery.payload, d.payload),
    sent_at = case when outcome = 'sent' then now() else d.sent_at end
  where d.id = delivery
$$;

revoke all on function
  public.register_notification_endpoint(text, text, text, jsonb, text, text, text, boolean, uuid, text),
  public.set_notification_endpoint(uuid, text, boolean, jsonb, jsonb, boolean),
  public.remove_notification_endpoint(uuid, text),
  public.send_test_notification(uuid, text, text),
  public.plan_notification_deliveries(uuid, text, timestamptz, jsonb),
  public.claim_notification_deliveries(integer),
  public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb)
from public, anon, authenticated;
grant execute on function
  public.register_notification_endpoint(text, text, text, jsonb, text, text, text, boolean, uuid, text),
  public.set_notification_endpoint(uuid, text, boolean, jsonb, jsonb, boolean),
  public.remove_notification_endpoint(uuid, text),
  public.send_test_notification(uuid, text, text)
to anon, authenticated, service_role;
grant execute on function
  public.plan_notification_deliveries(uuid, text, timestamptz, jsonb),
  public.claim_notification_deliveries(integer),
  public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb)
to service_role;
