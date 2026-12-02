-- An announcement says one thing everywhere: its title and message are the notification and, when
-- it goes by email too, the email's subject and letter. The email's own subject and body go, and a
-- flag says whether it is emailed. The message may run to a letter's length; a notification shows
-- what the device has room for.

alter table public.notification_announcements
  drop constraint notification_announcements_email_whole,
  drop column email_subject,
  drop column email_body,
  add column by_email boolean not null default false,
  drop constraint notification_announcements_body_check,
  add constraint notification_announcements_body_check
    check (length(btrim(body)) between 1 and 1000);
comment on column public.notification_announcements.by_email is 'Whether it also goes by email, its title the subject and its message the letter, to the members its audience takes with the Announcements email on.';

drop function public.publish_notification_announcement(text, text, text, text, text, text, jsonb);

/**
 * An admin publishes an announcement to its audience: the notification within a minute to every
 * device it reaches with Announcements on and, by email, the same words to every member it reaches
 * with the Announcements email on.
 */
create function public.publish_notification_announcement(
  title text, body text, action_href text default null, action_label text default null,
  by_email boolean default false, audience jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an announcement' using errcode = '42501';
  end if;
  insert into public.notification_announcements (title, body, action_href, action_label, by_email, audience)
  values (btrim(title), btrim(body), nullif(btrim(action_href), ''), nullif(btrim(action_label), ''),
    coalesce(by_email, false), coalesce(audience, '{}'::jsonb))
  returning id into made;
  return made;
end;
$$;
revoke all on function public.publish_notification_announcement(text, text, text, text, boolean, jsonb)
  from public, anon, authenticated;
grant execute on function public.publish_notification_announcement(text, text, text, text, boolean, jsonb)
  to authenticated, service_role;
