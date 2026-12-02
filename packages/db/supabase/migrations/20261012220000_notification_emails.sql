-- Announcements by email, through Amazon SES: the notify worker emails each new announcement that
-- has an email to every member with the Updates email switch on (the preference
-- `email.updates`), once. A row a member and announcement says how it went, so a restarted worker
-- sends no one the same email twice. Each email carries an unsubscribe link whose token only this row knows, by its hash: the
-- link turns the switch off with no sign-in, through unsubscribe_email. Runtime data, written by
-- the worker; developers read it.

-- An announcement's email: its own subject, a longer body in paragraphs, and the label of the
-- button to the page it opens. Without a subject and body it goes by notification alone.
alter table public.notification_announcements
  add column email_subject text
    check (length(btrim(email_subject)) between 1 and 80 and email_subject !~ '[[:cntrl:]]'),
  add column email_body text check (length(btrim(email_body)) between 1 and 3000),
  add column email_action text
    check (length(btrim(email_action)) between 1 and 30 and email_action !~ '[[:cntrl:]]'),
  add constraint notification_announcements_email_whole
    check ((email_subject is null) = (email_body is null) and (email_action is null or email_body is not null));

drop function public.publish_notification_announcement(text, text, text);

/**
 * An admin publishes an announcement: every device with Updates on takes the notification within
 * a minute, and, with an email subject and body, every member with the Updates email on takes
 * the email.
 */
create function public.publish_notification_announcement(
  title text, body text, path text default null,
  email_subject text default null, email_body text default null, email_action text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an announcement' using errcode = '42501';
  end if;
  insert into public.notification_announcements (title, body, path, email_subject, email_body, email_action)
  values (btrim(title), btrim(body), nullif(btrim(path), ''), nullif(btrim(email_subject), ''),
    nullif(btrim(email_body), ''), nullif(btrim(email_action), ''))
  returning id into made;
  return made;
end;
$$;
revoke all on function public.publish_notification_announcement(text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.publish_notification_announcement(text, text, text, text, text, text)
  to authenticated, service_role;

create table public.notification_emails (
  announcement_id uuid not null references public.notification_announcements (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('sending', 'sent', 'failed')),
  error text,
  unsubscribe_hash bytea not null unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (announcement_id, user_id)
);
comment on table public.notification_emails is 'One announcement emailed to one member, and how it went; its unsubscribe token''s hash. Written by the notify worker; developers read it.';
create index notification_emails_user_id_idx on public.notification_emails (user_id);
alter table public.notification_emails enable row level security;
revoke all on public.notification_emails from anon, authenticated;
create policy "Developers read the emails sent" on public.notification_emails
  for select to authenticated using ((select public.has_role('developer')));
grant select (announcement_id, user_id, status, error, created_at, sent_at)
  on public.notification_emails to authenticated;
grant all on public.notification_emails to service_role;

/**
 * The link in an email: whoever holds its token turns that member's Updates email off. Answers
 * whether a token matched; a used or unknown token changes nothing. Safe to repeat.
 */
create function public.unsubscribe_email(token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  member uuid;
begin
  if token is null or length(token) < 32 or length(token) > 128 then return false; end if;
  select e.user_id into member from public.notification_emails e
  where e.unsubscribe_hash = public.notification_secret_hash(token);
  if member is null then return false; end if;
  insert into public.preferences (user_id, key, value) values (member, 'email.updates', 'false'::jsonb)
  on conflict on constraint preferences_pkey do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;
comment on function public.unsubscribe_email(text) is 'Turns off the Updates email for the member an email''s unsubscribe token names. No sign-in.';
revoke all on function public.unsubscribe_email(text) from public, anon, authenticated;
grant execute on function public.unsubscribe_email(text) to anon, authenticated, service_role;
