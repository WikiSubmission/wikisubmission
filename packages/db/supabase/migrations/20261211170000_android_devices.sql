-- The Android app takes notifications through Firebase Cloud Messaging: a device of kind `fcm`,
-- its address the registration token the app is given. It registers, is planned and is muted as
-- an iPhone is; it has no environment, and an app version narrows iPhones alone. An announcement
-- for every device reaches it; one for iPhones or browsers alone does not, as the contract's
-- inAudience reads an Android device's platform as `android`.

alter table public.notification_devices drop constraint notification_devices_kind_check;
alter table public.notification_devices add constraint notification_devices_kind_check
  check (kind in ('apns', 'fcm', 'web'));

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
      and (cardinality(platforms) = 0 or (case d.kind when 'apns' then 'ios' when 'fcm' then 'android' else d.kind end) = any (platforms))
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
