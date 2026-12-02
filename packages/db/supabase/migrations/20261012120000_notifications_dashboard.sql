-- Notifications on the Developer dashboard: developers read the devices (never an address, a key
-- or a city), the deliveries and the worker's passes; the worker says it is alive; an admin turns
-- a device off or forgets it; and the titles the worker writes are content, edited by an admin
-- over the code's defaults.

-- Developers read every device, delivery and pass. A member still reads only their own devices.
create policy "Developers read devices" on public.notification_endpoints
  for select to authenticated using ((select public.has_role('developer')));
create policy "Developers read deliveries" on public.notification_deliveries
  for select to authenticated using ((select public.has_role('developer')));
create policy "Developers read notification passes" on public.notification_runs
  for select to authenticated using ((select public.has_role('developer')));
grant select (user_id, locale) on public.notification_endpoints to authenticated;
grant select (id, endpoint_id, stream, key, due_at, expires_at, payload, test, status, attempts,
  next_attempt_at, last_error, sent_at, created_at)
  on public.notification_deliveries to authenticated;
grant select on public.notification_runs to authenticated;

-- The worker's own row, written each minute, so a quiet worker is told from a stopped one.
create table public.notification_worker (
  id text primary key default 'notify' check (id = 'notify'),
  started_at timestamptz not null,
  seen_at timestamptz not null default now(),
  senders text[] not null default '{}',
  dry_run boolean not null default false
);
comment on table public.notification_worker is 'The notify worker as it last said: when it started, when it was last seen, which platforms it can send to, and whether it only logs. Runtime data, the worker''s alone.';
alter table public.notification_worker enable row level security;
revoke all on public.notification_worker from anon, authenticated;
create policy "Developers read the notify worker" on public.notification_worker
  for select to authenticated using ((select public.has_role('developer')));
grant select on public.notification_worker to authenticated;
grant all on public.notification_worker to service_role;

-- A title over the code's default, by stream. Content: a row missing leaves the default in force.
create table public.notification_templates (
  stream text primary key check (stream ~ '^[a-z]+(\.[a-z]+)?$'),
  title text not null check (length(btrim(title)) between 1 and 80 and title !~ '[[:cntrl:]]'),
  updated_at timestamptz not null default now()
);
comment on table public.notification_templates is 'The title a stream''s notifications carry, over the default the code ships; a row missing leaves the default in force. Content; read by developers, edited by admins through save_notification_template.';
alter table public.notification_templates enable row level security;
revoke all on public.notification_templates from anon, authenticated;
create policy "Developers read notification templates" on public.notification_templates
  for select to authenticated using ((select public.has_role('developer')));
grant select on public.notification_templates to authenticated;
grant all on public.notification_templates to service_role;
grant select on public.notification_templates to drift_reader;
create trigger notification_templates_record_changes after insert or delete or update on public.notification_templates
  for each row execute function public.record_content_change();
create trigger notification_templates_refuse_truncate before truncate on public.notification_templates
  for each statement execute function public.refuse_content_truncate();
create trigger notification_templates_touch before update on public.notification_templates
  for each row execute function public.touch_updated_at();

/** An admin sets a stream's title, or with none returns it to the code's default. */
create function public.save_notification_template(stream text, title text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin edits a notification' using errcode = '42501';
  end if;
  if nullif(btrim(title), '') is null then
    delete from public.notification_templates t where t.stream = save_notification_template.stream;
    return;
  end if;
  insert into public.notification_templates as t (stream, title)
  values (save_notification_template.stream, btrim(title))
  on conflict on constraint notification_templates_pkey do update set title = excluded.title
  where t.title is distinct from excluded.title;
end;
$$;

/** An admin turns any device off or on; off, what was waiting for it is cancelled. */
create function public.set_notification_device(endpoint uuid, enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin manages a device' using errcode = '42501';
  end if;
  update public.notification_endpoints e set enabled = set_notification_device.enabled,
    plan_hash = null
  where e.id = endpoint;
  if not found then raise exception 'no such device' using errcode = '42501'; end if;
  if not set_notification_device.enabled then
    update public.notification_deliveries d set status = 'cancelled'
    where d.endpoint_id = endpoint and d.status = 'pending';
  end if;
end;
$$;

/** An admin forgets any device, and what was planned for it. It comes back if it registers again. */
create function public.remove_notification_device(endpoint uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin manages a device' using errcode = '42501';
  end if;
  delete from public.notification_endpoints e where e.id = endpoint;
  if not found then raise exception 'no such device' using errcode = '42501'; end if;
end;
$$;

revoke all on function
  public.save_notification_template(text, text),
  public.set_notification_device(uuid, boolean),
  public.remove_notification_device(uuid)
from public, anon, authenticated;
grant execute on function
  public.save_notification_template(text, text),
  public.set_notification_device(uuid, boolean),
  public.remove_notification_device(uuid)
to authenticated, service_role;
