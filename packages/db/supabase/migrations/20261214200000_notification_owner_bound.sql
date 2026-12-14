-- A queued notification is its device's owner's at the time it was planned, and no one else's.
-- The worker planned from the device as it read it, wrote the plan a moment later, and sent each
-- delivery from the device as it read it then: a sign-out, another account signing in on the
-- phone, or a plan read before either could carry the last owner's messages to the next. Each
-- delivery now names the ownership it was planned for (the device's `owned_since`, stamped at
-- every change of hands); a plan for an ownership that has passed is refused, a change of hands
-- cancels what was waiting and plans the device again, and the worker checks once more as it sends.

alter table public.notification_deliveries add column owned_since timestamptz;
comment on column public.notification_deliveries.owned_since is 'The device''s owned_since its plan was made for: once the device changes hands, the delivery is not sent. Null for a test and for a delivery planned before the column.';

drop function public.plan_notification_deliveries(uuid, text, timestamptz, jsonb);
create function public.plan_notification_deliveries(p_device uuid, p_hash text, p_until timestamptz,
  p_planned jsonb, p_owned_since timestamptz default null)
  returns integer
  language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  -- A plan read from the device before it changed hands is the last owner's: nothing of it is
  -- written, and the hash stays unset, so the next pass plans the device as it is now.
  if p_owned_since is not null and not exists (
    select 1 from public.notification_devices d where d.id = p_device and d.owned_since = p_owned_since
  ) then
    return 0;
  end if;
  insert into public.notification_deliveries (device_id, stream, key, due_at, expires_at, payload, owned_since)
  select p_device, p->>'stream', p->>'key', (p->>'due_at')::timestamptz, (p->>'expires_at')::timestamptz,
    p->'payload', p_owned_since
  from jsonb_array_elements(p_planned) p
  on conflict (device_id, key) do update set
    due_at = excluded.due_at, expires_at = excluded.expires_at, payload = excluded.payload,
    owned_since = excluded.owned_since,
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
revoke all on function public.plan_notification_deliveries(uuid, text, timestamptz, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.plan_notification_deliveries(uuid, text, timestamptz, jsonb, timestamptz) to service_role;

-- A device that changes hands keeps nothing planned for its last owner: what waits is cancelled
-- and its plan forgotten, so the next pass plans it for the new owner, or the guest.
create function public.notification_device_changed_hands() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.owned_since is distinct from old.owned_since then
    new.plan_hash := null;
    update public.notification_deliveries d set status = 'cancelled'
    where d.device_id = new.id and d.status = 'pending' and not d.test;
  end if;
  return new;
end;
$$;
revoke all on function public.notification_device_changed_hands() from public, anon, authenticated;
create trigger notification_devices_changed_hands before update of owned_since on public.notification_devices
  for each row execute function public.notification_device_changed_hands();
