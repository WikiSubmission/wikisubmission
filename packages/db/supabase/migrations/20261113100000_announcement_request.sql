-- An announcement is published once however often its publish is sent. The composer makes an id
-- as it opens and sends it with the publish; a second press, or a retry after an answer that never
-- arrived, carries the same id and gets the announcement the first one made, not a second send.

alter table public.notification_announcements add column request_id uuid unique;
comment on column public.notification_announcements.request_id is 'The composer''s own id for this publish, so the same publish sent twice makes one announcement; null for one made without it.';

drop function public.publish_notification_announcement(text, text, text, text, boolean, jsonb,
  boolean, text, text, text, text, text);

/**
 * An admin publishes an announcement to its audience by its channels: the notification within a
 * minute to every device it reaches with Announcements on, and the email to every member it reaches
 * with the Announcements email on, each in its own words. Sent by email alone, the title and body
 * are the email's subject and message. With p_request, a publish already made under that id is
 * answered with its announcement and nothing more is written.
 */
create function public.publish_notification_announcement(
  p_title text, p_body text, p_action_href text default null, p_action_label text default null,
  p_by_email boolean default false, p_audience jsonb default '{}'::jsonb, p_by_push boolean default true,
  p_email_subject text default null, p_email_title text default null, p_email_body text default null,
  p_email_action_href text default null, p_email_action_label text default null,
  p_request uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an announcement' using errcode = '42501';
  end if;
  if p_request is not null then
    select id into made from public.notification_announcements where request_id = p_request;
    if made is not null then
      return made;
    end if;
  end if;
  insert into public.notification_announcements
    (title, body, action_href, action_label, by_email, audience, by_push, email_subject, email_title,
      email_body, email_action_href, email_action_label, request_id)
  values (btrim(p_title), btrim(p_body), nullif(btrim(p_action_href), ''), nullif(btrim(p_action_label), ''),
    coalesce(p_by_email, false), coalesce(p_audience, '{}'::jsonb), coalesce(p_by_push, true),
    nullif(btrim(p_email_subject), ''), nullif(btrim(p_email_title), ''), nullif(btrim(p_email_body), ''),
    nullif(btrim(p_email_action_href), ''), nullif(btrim(p_email_action_label), ''), p_request)
  -- Two sends of one publish at the same moment: the second waits for the first, then writes nothing.
  on conflict (request_id) do nothing
  returning id into made;
  if made is null then
    select id into made from public.notification_announcements where request_id = p_request;
  end if;
  return made;
end;
$$;
revoke all on function public.publish_notification_announcement(text, text, text, text, boolean, jsonb,
  boolean, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.publish_notification_announcement(text, text, text, text, boolean, jsonb,
  boolean, text, text, text, text, text, uuid) to authenticated, service_role;
