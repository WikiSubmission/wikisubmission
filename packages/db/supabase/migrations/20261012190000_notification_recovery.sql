-- Notifications, made to recover (docs/Audits/2026-10-12-project-audit.md, findings 2 to 4):
-- a paused stream returns when it is resumed, a claim that was never finished is claimed again,
-- a finish that finds nothing to finish says so, and guest devices are admitted within bounds.

-- 1. Resuming a stream or a device restores what pausing cancelled. A sent, missed or failed
-- delivery stays final; a cancelled one that the plan has again goes back to pending.
create or replace function public.plan_notification_deliveries(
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
    due_at = excluded.due_at, expires_at = excluded.expires_at, payload = excluded.payload,
    status = 'pending', attempts = case when public.notification_deliveries.status = 'cancelled' then 0 else public.notification_deliveries.attempts end,
    next_attempt_at = case when public.notification_deliveries.status = 'cancelled' then null else public.notification_deliveries.next_attempt_at end
  where public.notification_deliveries.status in ('pending', 'cancelled');
  get diagnostics n = row_count;
  update public.notification_deliveries d set status = 'cancelled'
  where d.endpoint_id = endpoint and d.status = 'pending' and not d.test and d.due_at <= until
    and d.key not in (select p->>'key' from jsonb_array_elements(planned) p);
  update public.notification_endpoints set plan_hash = hash where id = endpoint;
  return n;
end;
$$;

-- 2. A claim carries the time it was made. One left 'sending' for ten minutes (a worker that
-- stopped, a read that failed) is claimed again. A delivery whose provider outcome was never
-- recorded can therefore be sent twice; the claim is at least once, never lost.
alter table public.notification_deliveries add column claimed_at timestamptz;

create or replace function public.claim_notification_deliveries(size integer) returns setof public.notification_deliveries
language sql security definer set search_path = '' as $$
  update public.notification_deliveries d set status = 'sending', attempts = d.attempts + 1, claimed_at = now()
  where d.id in (
    select x.id from public.notification_deliveries x
    where (x.status = 'pending' and x.due_at <= now() and coalesce(x.next_attempt_at, x.due_at) <= now())
      or (x.status = 'sending' and x.claimed_at < now() - interval '10 minutes')
    order by x.due_at
    limit size
    for update skip locked
  )
  returning d.*
$$;

-- A finish applies only to a delivery still being sent, and answers whether it did.
drop function public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb);
create function public.finish_notification_delivery(
  delivery uuid, outcome text, error text default null, retry_at timestamptz default null,
  payload jsonb default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.notification_deliveries d set
    status = case when outcome = 'retry' then 'pending' else outcome end,
    next_attempt_at = retry_at,
    last_error = error,
    payload = coalesce(finish_notification_delivery.payload, d.payload),
    sent_at = case when outcome = 'sent' then now() else d.sent_at end,
    claimed_at = null
  where d.id = delivery and d.status = 'sending';
  get diagnostics n = row_count;
  return n = 1;
end;
$$;
revoke all on function public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.finish_notification_delivery(uuid, text, text, timestamptz, jsonb)
  to service_role;

-- 3. Guests. The web key material must be the size a push subscription's is, and new guest
-- devices are admitted a few hundred an hour in all, which a direct call cannot get around.
alter table public.notification_endpoints add constraint notification_endpoints_web_keys check (
  kind <> 'web' or (
    jsonb_typeof(keys->'p256dh') = 'string' and length(keys->>'p256dh') between 60 and 140
    and jsonb_typeof(keys->'auth') = 'string' and length(keys->>'auth') between 16 and 40
  )
) not valid;

create function public.notification_guest_admission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then
    perform pg_advisory_xact_lock(hashtext('notification_guest_admission'));
    if (select count(*) from public.notification_endpoints e
        where e.user_id is null and e.created_at > now() - interval '1 hour') >= 300 then
      raise exception 'too many new devices, try again later' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.notification_guest_admission() from public, anon, authenticated;
create trigger notification_endpoints_guest_admission before insert on public.notification_endpoints
  for each row execute function public.notification_guest_admission();

-- 4. The limits on a test are counted under a lock, so two at once cannot both pass.
create or replace function public.send_test_notification(endpoint uuid, stream text, secret text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  device public.notification_endpoints := public.notification_endpoint_for(endpoint, secret);
  made uuid;
begin
  if device.id is null then raise exception 'no such device' using errcode = '42501'; end if;
  if stream !~ '^[a-z.]{1,40}$' then raise exception 'no such stream' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('notification_test:' || coalesce(device.user_id::text, device.id::text)));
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
