-- The composer chooses people from a table rather than a search box: a page of members at a time,
-- found by name or email and narrowed to a role, each with what an announcement can reach of them
-- (their iPhones and browsers that take announcements, whether they turned announcements off, and
-- whether the announcement email is on). It takes the place of find_announcement_people, which
-- offered a dozen names for a field.
--
-- A device takes an announcement only while its owner (or, signed out, the device itself) has not
-- turned notifications or Announcements off (notifySettings: notify.all, notify.announcements).
-- The composer's count and the table say so, where the count had taken every device, so naming
-- someone who turned them off no longer looks as if it reaches them. The worker already held to it.

/** Whether a device takes announcements by its owner's switches, or a guest's own. */
create function public.takes_announcements(p_user uuid, p_settings jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_user is null then
      coalesce(p_settings->'notify.all', 'true'::jsonb) <> 'false'::jsonb
      and coalesce(p_settings->'notify.announcements', 'true'::jsonb) <> 'false'::jsonb
    else not exists (
      select 1 from public.preferences pr
      where pr.user_id = p_user and pr.value = 'false'::jsonb
        and pr.key in ('notify.all', 'notify.announcements'))
  end
$$;
revoke all on function public.takes_announcements(uuid, jsonb) from public, anon, authenticated;

create or replace function public.announcement_reach(p_audience jsonb)
returns table(devices integer, emails integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  who text := coalesce(p_audience->>'who', 'everyone');
  least_role public.app_role := nullif(p_audience->>'role', '')::public.app_role;
  people uuid[] := array(select jsonb_array_elements_text(coalesce(p_audience->'people', '[]'::jsonb))::uuid);
  platforms text[] := array(select jsonb_array_elements_text(coalesce(p_audience->'platforms', '[]'::jsonb)));
  regions text[] := array(select jsonb_array_elements_text(coalesce(p_audience->'regions', '[]'::jsonb)));
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads an audience' using errcode = '42501';
  end if;
  return query
  with reached as (
    select d.id from public.notification_devices d
    left join public.profiles p on p.id = d.user_id
    left join public.practice_places pl on pl.user_id = d.user_id
    where d.enabled and d.disabled_at is null
      and public.takes_announcements(d.user_id, d.settings)
      and (cardinality(people) = 0 or d.user_id = any (people))
      and (who = 'everyone' or (who = 'members') = (d.user_id is not null))
      and (least_role is null or (p.role is not null and p.role >= least_role))
      and (cardinality(platforms) = 0 or (case d.kind when 'apns' then 'ios' else d.kind end) = any (platforms))
      and (cardinality(regions) = 0
        or public.time_zone_region(coalesce(pl.time_zone, d.time_zone)) = any (regions))
  ), mailed as (
    select p.id from public.profiles p
    left join public.practice_places pl on pl.user_id = p.id
    where p.email is not null and who <> 'guests'
      and (cardinality(people) = 0 or p.id = any (people))
      and not exists (
        select 1 from public.preferences pr
        where pr.user_id = p.id and pr.value = 'false'::jsonb
          and pr.key in ('email.announcements', 'notify.all')
      )
      and (least_role is null or p.role >= least_role)
      and (cardinality(regions) = 0 or public.time_zone_region(pl.time_zone) = any (regions))
  )
  select (select count(*)::integer from reached), (select count(*)::integer from mailed);
end;
$$;

drop function if exists public.find_announcement_people(text);

create function public.announcement_people(
  p_query text default '', p_role public.app_role default null, p_offset integer default 0,
  p_limit integer default 50
)
returns table(id uuid, name text, email text, role public.app_role, ios integer, web integer,
  muted boolean, emailed boolean, total bigint)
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
    count(*) over ()
  from found f
  order by f.display_name nulls last, f.email
  offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 100);
end;
$$;
revoke all on function public.announcement_people(text, public.app_role, integer, integer)
  from public, anon, authenticated;
grant execute on function public.announcement_people(text, public.app_role, integer, integer)
  to authenticated;
