-- A member's app versions in the accounts list fall back to what their devices reported, for
-- builds that predate writing the version to the account (Android before build 524). The
-- account's own report still wins, platform by platform. The account's sheet already falls back
-- in the page, with the build number, so `member_snapshot` is left as it is.
create or replace function public.member_directory(
  p_query text default '', p_role text default null, p_show text default null,
  p_sort text default 'joined', p_offset integer default 0, p_limit integer default 50)
  returns table (id uuid, seen_at timestamptz, community text, edits text, grants jsonb, manager boolean,
    devices integer, devices_on integer, app jsonb, total bigint)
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
      max(d.seen_at) as at,
      -- Each platform's version as its latest device reported it, the build left off ("1.0 (462)").
      (array_agg(split_part(d.app_version, ' (', 1) order by d.seen_at desc nulls last)
        filter (where d.kind = 'apns' and nullif(btrim(d.app_version), '') is not null))[1] as ios,
      (array_agg(split_part(d.app_version, ' (', 1) order by d.seen_at desc nulls last)
        filter (where d.kind = 'fcm' and nullif(btrim(d.app_version), '') is not null))[1] as android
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
    select g.profile_id,
      string_agg(public.contribution_title(g.concern, g.scope), '; ' order by g.concern, g.scope) as edits,
      jsonb_agg(jsonb_build_object('title', public.contribution_title(g.concern, g.scope),
        'manages', g.concern = 'communities' and g.scope like 'community:%')
        order by g.concern, g.scope) as grants,
      bool_or(g.scope like 'community:%') as community
    from public.contribution_grants g group by g.profile_id
  ), listed as (
    select p.id, p.display_name, p.email, p.created_at,
      greatest(u.last_sign_in_at, device.at, ai.at, reading.at, searching.at) as seen_at,
      c.name as community,
      case when p.role >= 'developer' then 'Everything' else held.edits end as edits,
      held.grants,
      jsonb_strip_nulls(jsonb_build_object('ios', left(device.ios, 40), 'android', left(device.android, 40)))
        || public.app_versions_of(u.raw_user_meta_data) as app,
      p.role = 'member' and coalesce(held.community, false) as manager,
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
        when 'access' then held.edits is not null
        when 'managers' then p.role = 'member' and coalesce(held.community, false)
        when 'new' then p.created_at >= now() - interval '7 days'
        when 'unnotified' then coalesce(device.devices, 0) > 0 and coalesce(device.devices_on, 0) = 0
        else true
      end
  )
  select l.id, l.seen_at, l.community, l.edits, l.grants, l.manager, l.devices, l.devices_on, l.app, count(*) over ()
  from listed l
  order by
    case when p_sort = 'seen' then l.seen_at end desc nulls last,
    case when p_sort = 'seen-asc' then l.seen_at end asc nulls last,
    case when p_sort = 'name' then lower(coalesce(nullif(l.display_name, ''), l.email, '')) end asc,
    case when p_sort = 'name-desc' then lower(coalesce(nullif(l.display_name, ''), l.email, '')) end desc,
    case when p_sort = 'joined-asc' then l.created_at end asc,
    l.created_at desc, l.id desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke all on function public.member_directory(text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.member_directory(text, text, text, text, integer, integer) to authenticated;
