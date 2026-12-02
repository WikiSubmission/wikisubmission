-- Announcements, the Updates stream: an admin writes a title, a body and, if it opens a page, the
-- page's path, and publishing sends it to every device with Updates on, within a minute. A
-- device that turns Updates on later takes only what was published in the last six hours. An
-- admin may withdraw one, which cancels what has not yet gone. Content, logged in content_changes
-- (who published it), copied by pnpm db sync; read by developers.

create table public.notification_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 60 and title !~ '[[:cntrl:]]'),
  body text not null check (length(btrim(body)) between 1 and 200 and body !~ '[[:cntrl:]]'),
  path text check (path ~ '^/[A-Za-z0-9/_.?=&%#-]*$' and length(path) <= 200),
  published_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
comment on table public.notification_announcements is 'Announcements sent as the Updates stream: a title, a body and the page it opens. Content, logged in content_changes; read by developers, published and withdrawn by admins.';
create index notification_announcements_published_at_idx on public.notification_announcements (published_at desc);
alter table public.notification_announcements enable row level security;
revoke all on public.notification_announcements from anon, authenticated;
create policy "Developers read announcements" on public.notification_announcements
  for select to authenticated using ((select public.has_role('developer')));
grant select on public.notification_announcements to authenticated;
grant all on public.notification_announcements to service_role;
grant select on public.notification_announcements to drift_reader;
create trigger notification_announcements_record_changes after insert or delete or update on public.notification_announcements
  for each row execute function public.record_content_change();
create trigger notification_announcements_refuse_truncate before truncate on public.notification_announcements
  for each statement execute function public.refuse_content_truncate();

/** An admin publishes an announcement; every device with Updates on takes it within a minute. */
create function public.publish_notification_announcement(title text, body text, path text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an announcement' using errcode = '42501';
  end if;
  insert into public.notification_announcements (title, body, path)
  values (btrim(title), btrim(body), nullif(btrim(path), ''))
  returning id into made;
  return made;
end;
$$;

/** An admin withdraws an announcement: what has not gone is cancelled, and no device takes it again. */
create function public.withdraw_notification_announcement(announcement uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin withdraws an announcement' using errcode = '42501';
  end if;
  update public.notification_announcements a set withdrawn_at = now()
  where a.id = announcement and a.withdrawn_at is null;
  if not found then raise exception 'no such announcement' using errcode = '22023'; end if;
  update public.notification_deliveries d set status = 'cancelled'
  where d.key = 'updates:' || announcement and d.status = 'pending';
end;
$$;

revoke all on function
  public.publish_notification_announcement(text, text, text),
  public.withdraw_notification_announcement(uuid)
from public, anon, authenticated;
grant execute on function
  public.publish_notification_announcement(text, text, text),
  public.withdraw_notification_announcement(uuid)
to authenticated, service_role;
