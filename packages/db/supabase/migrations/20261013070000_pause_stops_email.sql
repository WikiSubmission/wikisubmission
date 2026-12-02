-- Pause all notifications stops email too, all but the account's own: the composer's reach counts
-- no inbox of a member who paused, as the worker sends none.

create or replace function public.announcement_reach(audience jsonb) returns table (devices integer, emails integer)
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
    left join public.practice_places pl on pl.user_id = p.id
    where p.email is not null and who <> 'guests'
      and not exists (
        select 1 from public.preferences pr
        where pr.user_id = p.id and pr.value = 'false'::jsonb
          and pr.key in ('email.updates', 'notify.all')
      )
      and (least_role is null or p.role >= least_role)
      and (cardinality(regions) = 0 or public.time_zone_region(pl.time_zone) = any (regions))
  )
  select (select count(*)::integer from reached), (select count(*)::integer from mailed);
end;
$$;
