-- An announcement's call to action and its audience. The action is one label and one link for
-- every channel: the email's button, and a notification's tap (with the label as its button where
-- a browser shows one). The link is a page on the site or any https address. The audience narrows
-- who takes it: everyone, members or guests; members at or above a role; iPhones or browsers; and
-- the regions their city is in. An empty audience is everyone, as before.

alter table public.notification_announcements rename column path to action_href;
alter table public.notification_announcements rename column email_action to action_label;
alter table public.notification_announcements
  drop constraint notification_announcements_path_check,
  drop constraint notification_announcements_email_whole,
  add constraint notification_announcements_action_href_check
    check (action_href ~ '^(/[A-Za-z0-9/_.?=&%#-]*|https://[^\s"<>]+)$' and length(action_href) <= 300),
  add constraint notification_announcements_email_whole
    check ((email_subject is null) = (email_body is null)),
  add constraint notification_announcements_action_whole
    check (action_label is null or action_href is not null),
  add column audience jsonb not null default '{}'::jsonb
    check (jsonb_typeof(audience) = 'object' and pg_column_size(audience) <= 1024);
comment on column public.notification_announcements.action_href is 'Where the call to action leads: a page on the site, or an https address. A notification''s tap opens it.';
comment on column public.notification_announcements.action_label is 'The call to action''s words: the email''s button, and a notification''s button where a browser shows one.';
comment on column public.notification_announcements.audience is 'Who takes it: {who: everyone, members or guests; role, the least a member holds; platforms, ios or web; regions, by the city''s time zone}. Empty is everyone.';

drop function public.publish_notification_announcement(text, text, text, text, text, text);

/**
 * An admin publishes an announcement to its audience: the notification within a minute to every
 * device it reaches with Announcements on, and, with an email, the email to every member it reaches
 * with the Announcements email on.
 */
create function public.publish_notification_announcement(
  title text, body text, action_href text default null, action_label text default null,
  email_subject text default null, email_body text default null, audience jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin publishes an announcement' using errcode = '42501';
  end if;
  insert into public.notification_announcements
    (title, body, action_href, action_label, email_subject, email_body, audience)
  values (btrim(title), btrim(body), nullif(btrim(action_href), ''), nullif(btrim(action_label), ''),
    nullif(btrim(email_subject), ''), nullif(btrim(email_body), ''), coalesce(audience, '{}'::jsonb))
  returning id into made;
  return made;
end;
$$;
revoke all on function public.publish_notification_announcement(text, text, text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.publish_notification_announcement(text, text, text, text, text, text, jsonb)
  to authenticated, service_role;

/** The region a time zone's city is in, by its area: the composer's and the worker's one rule. */
create function public.time_zone_region(zone text) returns text
language sql immutable set search_path = '' as $$
  select case split_part(zone, '/', 1)
    when 'America' then 'americas'
    when 'Europe' then 'europe'
    when 'Atlantic' then 'europe'
    when 'Africa' then 'africa'
    when 'Asia' then 'asia'
    when 'Indian' then 'asia'
    when 'Australia' then 'oceania'
    when 'Pacific' then 'oceania'
  end
$$;

/**
 * For the composer: how many devices and inboxes an audience reaches, before each person's own
 * switches, which the worker applies as it plans. Developers and above may ask.
 */
create function public.announcement_reach(audience jsonb) returns table (devices integer, emails integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  who text := coalesce(audience->>'who', 'everyone');
  least_role public.app_role := nullif(audience->>'role', '')::public.app_role;
  platforms text[] := array(select jsonb_array_elements_text(coalesce(audience->'platforms', '[]'::jsonb)));
  regions text[] := array(select jsonb_array_elements_text(coalesce(audience->'regions', '[]'::jsonb)));
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads an audience' using errcode = '42501';
  end if;
  return query
  with reached as (
    select e.id from public.notification_endpoints e
    left join public.profiles p on p.id = e.user_id
    left join public.practice_places pl on pl.user_id = e.user_id
    where e.enabled and e.disabled_at is null
      and (who = 'everyone' or (who = 'members') = (e.user_id is not null))
      and (least_role is null or (p.role is not null and p.role >= least_role))
      and (cardinality(platforms) = 0 or (case e.kind when 'apns' then 'ios' else e.kind end) = any (platforms))
      and (cardinality(regions) = 0
        or public.time_zone_region(coalesce(pl.time_zone, e.time_zone)) = any (regions))
  ), mailed as (
    select p.id from public.profiles p
    join public.preferences pr on pr.user_id = p.id and pr.key = 'email.updates' and pr.value = 'true'::jsonb
    left join public.practice_places pl on pl.user_id = p.id
    where p.email is not null and who <> 'guests'
      and (least_role is null or p.role >= least_role)
      and (cardinality(regions) = 0 or public.time_zone_region(pl.time_zone) = any (regions))
  )
  select (select count(*)::integer from reached), (select count(*)::integer from mailed);
end;
$$;
revoke all on function public.announcement_reach(jsonb) from public, anon, authenticated;
grant execute on function public.announcement_reach(jsonb) to authenticated, service_role;
revoke all on function public.time_zone_region(text) from public, anon, authenticated;
