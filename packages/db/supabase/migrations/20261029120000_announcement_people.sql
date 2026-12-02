-- An announcement can name the people it goes to: `audience.people`, account ids an admin chose by
-- name in the composer, and the other choices (members or guests, the least role, the platforms,
-- the regions) narrow them as filters, as they narrow everyone (contract/audience.ts, inAudience).
-- The audience grows to hold the names: 200 ids at most, which readAudience enforces. The
-- composer's estimate counts by the same rule, and the composer finds people by name or email.

alter table public.notification_announcements
  drop constraint notification_announcements_audience_check,
  add constraint notification_announcements_audience_check
    check (jsonb_typeof(audience) = 'object' and pg_column_size(audience) <= 16384);
comment on column public.notification_announcements.audience is 'Who takes it: {people, account ids chosen by name, none is everyone; and as filters, who: everyone, members or guests; role, the least a member holds; platforms, ios or web; regions, by the city''s time zone}. Empty is everyone.';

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

/**
 * The people the composer offers for a few letters of their name or email: a dozen at most, the
 * closest first, each with what tells two of one name apart (the email, the role) and whether a
 * device of theirs takes notifications at all. For whoever may read an audience.
 */
create function public.find_announcement_people(p_query text)
returns table(id uuid, name text, email text, role public.app_role, devices integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  q text := btrim(coalesce(p_query, ''));
begin
  if not public.has_role('developer') then
    raise exception 'only a developer finds people for an announcement' using errcode = '42501';
  end if;
  if length(q) < 2 then return; end if;
  return query
  select p.id, coalesce(nullif(p.display_name, ''), p.email, 'Unnamed') as name, p.email, p.role,
    (select count(*)::integer from public.notification_devices d
      where d.user_id = p.id and d.enabled and d.disabled_at is null) as devices
  from public.profiles p
  where p.display_name ilike '%' || q || '%' or p.email ilike '%' || q || '%'
  order by (p.display_name ilike q || '%' or p.email ilike q || '%') desc, p.display_name nulls last
  limit 12;
end;
$$;
revoke all on function public.find_announcement_people(text) from public, anon, authenticated;
grant execute on function public.find_announcement_people(text) to authenticated;
