-- The Accounts directory, a page at a time, with what a list needs to be read without opening
-- each account: when it was last seen anywhere (the latest of a sign in, a device, a question
-- to SubmissionAI, a page read, a search), its community by name, how many edit grants it holds
-- and how many of its devices take notifications. The directory finds a name or an email, keeps
-- to a role, narrows to the accounts with edit access, the ones a week old or less, or the ones
-- whose devices all stopped taking notifications, and orders by joining, by last seen or by
-- name. Each row carries how many accounts match in all. The web reads the profiles themselves
-- by these ids, so this returns no column a profile already has.
create function public.member_directory(
  p_query text default '', p_role text default null, p_show text default null,
  p_sort text default 'joined', p_offset integer default 0, p_limit integer default 50)
  returns table (id uuid, seen_at timestamptz, community text, grants integer,
    devices integer, devices_on integer, total bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  words text := btrim(coalesce(p_query, ''));
  -- What was typed is matched as written: its own wildcards are escaped.
  needle text := '%' || replace(replace(replace(words, '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not public.has_role('developer') then
    raise exception 'only a developer reads the accounts' using errcode = '42501';
  end if;
  return query
  with device as (
    select d.user_id, count(*)::integer as devices,
      (count(*) filter (where d.enabled and d.disabled_at is null))::integer as devices_on,
      max(d.seen_at) as at
    from public.notification_devices d where d.user_id is not null group by d.user_id
  ), ai as (
    select c.user_id, max(m.created_at) as at
    from public.ai_conversations c
    join public.ai_messages m on m.conversation_id = c.id and m.role = 'user' and not m.imported
    where c.user_id is not null group by c.user_id
  ), reading as (
    select r.user_id, max(r.last_at) as at from public.reading_history r group by r.user_id
  ), searching as (
    select s.user_id, max(s.searched_at) as at from public.search_history s group by s.user_id
  ), held as (
    select g.profile_id, count(*)::integer as grants
    from public.contribution_grants g group by g.profile_id
  ), listed as (
    select p.id, p.display_name, p.email, p.created_at,
      greatest(u.last_sign_in_at, device.at, ai.at, reading.at, searching.at) as seen_at,
      c.name as community, coalesce(held.grants, 0) as grants,
      coalesce(device.devices, 0) as devices, coalesce(device.devices_on, 0) as devices_on
    from public.profiles p
    left join auth.users u on u.id = p.id
    left join device on device.user_id = p.id
    left join ai on ai.user_id = p.id
    left join reading on reading.user_id = p.id
    left join searching on searching.user_id = p.id
    left join held on held.profile_id = p.id
    left join public.communities c on c.id = p.community_id
    where (p_role is null or p.role::text = p_role)
      and (words = '' or p.display_name ilike needle or p.email ilike needle)
      and case coalesce(p_show, '')
        when 'access' then coalesce(held.grants, 0) > 0
        when 'new' then p.created_at >= now() - interval '7 days'
        when 'unnotified' then coalesce(device.devices, 0) > 0 and coalesce(device.devices_on, 0) = 0
        else true
      end
  )
  select l.id, l.seen_at, l.community, l.grants, l.devices, l.devices_on, count(*) over ()
  from listed l
  order by
    case when p_sort = 'seen' then l.seen_at end desc nulls last,
    case when p_sort = 'name'
      then lower(coalesce(nullif(l.display_name, ''), l.email, '')) end asc,
    l.created_at desc, l.id desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;
revoke all on function public.member_directory(text, text, text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.member_directory(text, text, text, text, integer, integer)
  to authenticated, service_role;
