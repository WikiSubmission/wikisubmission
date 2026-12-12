-- One log of what was sent, by push and by email together. An email now keeps the words it was
-- sent with, as a delivery keeps its payload, so the log can say what a day's verse said even
-- after the day was edited. Activity reads every send of the last month as one row a
-- notification: a push's key is the email's (a prayer's stream and day), or the announcement's
-- or message's id stands for it, and the day's verse is `day.verse:<date>` either way. The
-- composer's people count Android phones beside iPhones and browsers.

alter table public.notification_emails
  add column subject text,
  add column title text,
  add column body text;

comment on column public.notification_emails.subject is 'The subject the email went with; null for one sent before it was kept.';
comment on column public.notification_emails.title is 'The heading the email went with; null for one sent before it was kept.';
comment on column public.notification_emails.body is 'The words the email went with; null for one sent before it was kept.';

-- A developer reads what an email said and which message it was for, as they read the rest of
-- the row; the unsubscribe token's hash stays the worker's.
grant select (message_id, subject, title, body) on public.notification_emails to authenticated;

/**
 * Every send of the last month, one row a recipient: a push to a device, its channel the device's
 * platform, or an email to a person. `grp` is the notification it belongs to, shared by its pushes
 * and emails. Read by Activity's log and a person's history; a developer's alone.
 */
create function public.notification_sends()
returns table (
  grp text, id uuid, channel text, stream text, test boolean, due timestamptz,
  sent_at timestamptz, status text, error text, device uuid, label text, owner uuid,
  title text, body text
)
language sql stable security invoker set search_path = '' as $$
  select case when d.test then 'test:' || d.id::text else d.key end,
    d.id,
    case v.kind when 'apns' then 'ios' when 'fcm' then 'android' else 'web' end,
    d.stream, d.test, d.due_at, d.sent_at, d.status, d.last_error, d.device_id, v.label,
    v.user_id, d.payload->>'title', d.payload->>'body'
  from public.notification_deliveries d
  join public.notification_devices v on v.id = d.device_id
  where (select public.has_role('developer'))
  union all
  select case
      when e.key is not null then e.key
      when e.announcement_id is not null then 'announcements:' || e.announcement_id::text
      when e.message_id is not null then m.stream || ':' || e.message_id::text
      else 'day.verse:' || e.day::text
    end,
    e.id, 'email',
    case
      when e.key is not null then split_part(e.key, ':', 1)
      when e.announcement_id is not null then 'announcements'
      when e.message_id is not null then m.stream
      else 'day.verse'
    end,
    false, coalesce(e.sent_at, e.created_at), e.sent_at, e.status, e.error, null, null,
    e.user_id,
    coalesce(e.title, a.email_title, a.title, m.title),
    coalesce(e.body, a.email_body, a.body, m.body)
  from public.notification_emails e
  left join public.notification_announcements a on a.id = e.announcement_id
  left join public.notification_messages m on m.id = e.message_id
  where (select public.has_role('developer'))
    and coalesce(e.sent_at, e.created_at) > now() - interval '31 days';
$$;

revoke all on function public.notification_sends() from public, anon, authenticated;
grant execute on function public.notification_sends() to authenticated, service_role;

-- The log, one row a notification however many devices and inboxes it went to, narrowed to one
-- status or one channel. The columns the dashboard read before stay as they were (`devices`
-- counts every recipient now), so the page deployed before this one still reads it.
drop function public.notification_activity(text, integer);

create function public.notification_activity(
  p_status text default null, p_limit integer default 100, p_channel text default null
)
returns table (
  key text, stream text, test boolean, due timestamptz, last_due timestamptz, late double precision,
  title text, body text, devices integer, people integer, guests integer, counts jsonb,
  errors jsonb, sample jsonb, channels jsonb
)
language sql stable security invoker set search_path = '' as $$
  with sends as (
    select s.* from public.notification_sends() s
    where (p_status is null or s.status = p_status)
      and (p_channel is null or s.channel = p_channel)
  ), grouped as (
    select s.grp, min(s.stream) as stream, bool_or(s.test) as test, min(s.due) as due,
      max(s.due) as last_due,
      max(greatest(0, extract(epoch from s.sent_at - s.due)))
        filter (where s.status = 'sent' and s.channel <> 'email') as late,
      count(*)::integer as recipients,
      count(distinct s.owner)::integer as people,
      (count(*) filter (where s.owner is null))::integer as guests
    from sends s
    group by s.grp
    order by max(s.due) desc, s.grp
    limit least(greatest(coalesce(p_limit, 100), 1), 500)
  )
  select g.grp, g.stream, g.test, g.due, g.last_due, g.late::double precision, w.title, w.body,
    g.recipients, g.people, g.guests,
    (select jsonb_object_agg(c.status, c.n) from (
      select s.status, count(*) as n from sends s where s.grp = g.grp group by s.status) c),
    coalesce((select jsonb_object_agg(c.error, c.n) from (
      select s.error, count(*) as n from sends s
      where s.grp = g.grp and s.error is not null group by s.error) c), '{}'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'channel', x.channel, 'device', x.device, 'label', x.label, 'owner', x.owner,
        'status', x.status, 'error', x.error) order by x.due, x.id)
      from (select s.* from sends s where s.grp = g.grp order by s.due, s.id limit 25) x),
      '[]'::jsonb),
    (select jsonb_object_agg(c.channel, c.n) from (
      select s.channel, count(*) as n from sends s where s.grp = g.grp group by s.channel) c)
  from grouped g
  -- What it said, from its latest push, else its latest email; a send with neither says nothing.
  left join lateral (
    select s.title, s.body from sends s
    where s.grp = g.grp and s.title is not null
    order by s.channel = 'email', s.due desc, s.id
    limit 1
  ) w on true
  order by g.last_due desc, g.grp;
$$;

comment on function public.notification_activity(text, integer, text) is 'The last month''s notifications, by push and email, one row each with its recipients counted by status and channel and its first 25 named. A developer''s.';

revoke all on function public.notification_activity(text, integer, text) from public, anon, authenticated;
grant execute on function public.notification_activity(text, integer, text) to authenticated, service_role;

-- The composer's people, now with their Android phones beside their iPhones and browsers.
drop function public.announcement_people(text, public.app_role, integer, integer);

create function public.announcement_people(
  p_query text default '', p_role public.app_role default null, p_offset integer default 0,
  p_limit integer default 50
)
returns table(id uuid, name text, email text, role public.app_role, ios integer, web integer,
  muted boolean, emailed boolean, total bigint, android integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  q text := btrim(coalesce(p_query, ''));
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads people for an announcement' using errcode = '42501';
  end if;
  return query
  with found as (
    select p.id, p.display_name, p.email, p.role from public.profiles p
    where (q = '' or p.display_name ilike '%' || q || '%' or p.email ilike '%' || q || '%')
      and (p_role is null or p.role = p_role)
  )
  select f.id, coalesce(nullif(f.display_name, ''), f.email, 'Unnamed'), f.email, f.role,
    (select count(*)::integer from public.notification_devices d
      where d.user_id = f.id and d.kind = 'apns' and d.enabled and d.disabled_at is null
        and public.takes_announcements(d.user_id, d.settings)),
    (select count(*)::integer from public.notification_devices d
      where d.user_id = f.id and d.kind = 'web' and d.enabled and d.disabled_at is null
        and public.takes_announcements(d.user_id, d.settings)),
    not public.takes_announcements(f.id, null),
    f.email is not null and not exists (
      select 1 from public.preferences pr
      where pr.user_id = f.id and pr.value = 'false'::jsonb
        and pr.key in ('email.announcements', 'notify.all')),
    count(*) over (),
    (select count(*)::integer from public.notification_devices d
      where d.user_id = f.id and d.kind = 'fcm' and d.enabled and d.disabled_at is null
        and public.takes_announcements(d.user_id, d.settings))
  from found f
  order by f.display_name nulls last, f.email
  offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 100);
end;
$$;

revoke all on function public.announcement_people(text, public.app_role, integer, integer)
  from public, anon, authenticated;
grant execute on function public.announcement_people(text, public.app_role, integer, integer)
  to authenticated;
