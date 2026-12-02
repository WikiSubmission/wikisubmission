-- An announcement may narrow its iPhones to versions of the app, as a notice may: "before 4.6" is
-- a `max` of 4.5 (`audience.versions`, both ends kept, read as notice_reaches reads them). The
-- worker applies it from the contract's inAudience; the composer's count does here, and the
-- composer names the versions the app's devices run now, so a range is written against them.
-- Browsers and inboxes have no version: versions narrow the app alone.

create or replace function public.announcement_reach(p_audience jsonb)
returns table(devices integer, emails integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  who text := coalesce(p_audience->>'who', 'everyone');
  least_role public.app_role := nullif(p_audience->>'role', '')::public.app_role;
  people uuid[] := array(select jsonb_array_elements_text(coalesce(p_audience->'people', '[]'::jsonb))::uuid);
  platforms text[] := array(select jsonb_array_elements_text(coalesce(p_audience->'platforms', '[]'::jsonb)));
  regions text[] := array(select jsonb_array_elements_text(coalesce(p_audience->'regions', '[]'::jsonb)));
  least_version integer[] := public.version_parts(p_audience->'versions'->>'min');
  most_version integer[] := public.version_parts(p_audience->'versions'->>'max', 999999);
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
      and (d.kind <> 'apns' or (least_version is null and most_version is null) or (
        public.version_parts(d.app_version) is not null
        and (least_version is null or public.version_parts(d.app_version) >= least_version)
        and (most_version is null or public.version_parts(d.app_version) <= most_version)))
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

/**
 * The versions of the app that iPhones taking announcements run now, newest first, each with how
 * many: what an announcement's versions are written against. A version is the numbers the device
 * reported ("4.5 (2998)" is 4.5); a device that reported none is not counted.
 */
create function public.announcement_app_versions()
returns table(version text, devices integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads the app''s versions' using errcode = '42501';
  end if;
  return query
  select v.version, count(*)::integer
  from public.notification_devices d
  cross join lateral (
    select substring(d.app_version from '^\s*(\d{1,6}(?:\.\d{1,6}){0,2})') as version
  ) v
  where d.kind = 'apns' and d.enabled and d.disabled_at is null and v.version is not null
    and public.takes_announcements(d.user_id, d.settings)
  group by v.version
  order by public.version_parts(v.version) desc;
end;
$$;
revoke all on function public.announcement_app_versions() from public, anon, authenticated;
grant execute on function public.announcement_app_versions() to authenticated;
