-- An announcement is built of its channels, each written for itself: the push notification, the
-- email, or both (the October 29 composer). The October 13 decision had one text say everything;
-- now the email may say more, under its own subject and heading, with a button of its own. The
-- composer starts the email as a copy of the notification, so one that is not edited says the same.
--
-- `title`, `body` and the action stay the notification's; an announcement sent by email alone
-- keeps the email's subject and message there too, so the list names it. The email's own fields
-- are set when it goes by email; an older one, sent before them, reads the notification's.

alter table public.notification_announcements
  add column by_push boolean not null default true,
  add column email_subject text,
  add column email_title text,
  add column email_body text,
  add column email_action_href text,
  add column email_action_label text,
  add constraint notification_announcements_a_channel check (by_push or by_email),
  add constraint notification_announcements_email_subject_check
    check (email_subject is null or (length(btrim(email_subject)) between 1 and 80 and email_subject !~ '[[:cntrl:]]')),
  add constraint notification_announcements_email_title_check
    check (email_title is null or (length(btrim(email_title)) between 1 and 80 and email_title !~ '[[:cntrl:]]')),
  add constraint notification_announcements_email_body_check
    check (email_body is null or length(btrim(email_body)) between 1 and 3000),
  add constraint notification_announcements_email_whole
    check ((email_subject is null) = (email_body is null)),
  add constraint notification_announcements_email_action_href_check
    check (email_action_href is null or (email_action_href ~ '^(/[A-Za-z0-9/_.?=&%#-]*|https://[^\s"<>]+)$' and length(email_action_href) <= 300)),
  add constraint notification_announcements_email_action_label_check
    check (email_action_label is null or (email_action_href is not null
      and length(btrim(email_action_label)) between 1 and 30 and email_action_label !~ '[[:cntrl:]]'));
comment on column public.notification_announcements.by_push is 'Whether it goes as a notification to the devices its audience takes; off for an announcement sent by email alone.';
comment on column public.notification_announcements.email_subject is 'The email''s subject, when it goes by email; null for one sent before the email had its own words, which takes the title.';
comment on column public.notification_announcements.email_title is 'The heading inside the email, where it says more than the subject; null for none.';
comment on column public.notification_announcements.email_body is 'The email''s letter, a blank line a paragraph; set with its subject.';

drop function public.publish_notification_announcement(text, text, text, text, boolean, jsonb);

/**
 * An admin publishes an announcement to its audience by its channels: the notification within a
 * minute to every device it reaches with Announcements on, and the email to every member it reaches
 * with the Announcements email on, each in its own words. Sent by email alone, the title and body
 * are the email's subject and message.
 */
create function public.publish_notification_announcement(
  p_title text, p_body text, p_action_href text default null, p_action_label text default null,
  p_by_email boolean default false, p_audience jsonb default '{}'::jsonb, p_by_push boolean default true,
  p_email_subject text default null, p_email_title text default null, p_email_body text default null,
  p_email_action_href text default null, p_email_action_label text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an announcement' using errcode = '42501';
  end if;
  insert into public.notification_announcements
    (title, body, action_href, action_label, by_email, audience, by_push, email_subject, email_title,
      email_body, email_action_href, email_action_label)
  values (btrim(p_title), btrim(p_body), nullif(btrim(p_action_href), ''), nullif(btrim(p_action_label), ''),
    coalesce(p_by_email, false), coalesce(p_audience, '{}'::jsonb), coalesce(p_by_push, true),
    nullif(btrim(p_email_subject), ''), nullif(btrim(p_email_title), ''), nullif(btrim(p_email_body), ''),
    nullif(btrim(p_email_action_href), ''), nullif(btrim(p_email_action_label), ''))
  returning id into made;
  return made;
end;
$$;
revoke all on function public.publish_notification_announcement(text, text, text, text, boolean, jsonb,
  boolean, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.publish_notification_announcement(text, text, text, text, boolean, jsonb,
  boolean, text, text, text, text, text) to authenticated, service_role;
