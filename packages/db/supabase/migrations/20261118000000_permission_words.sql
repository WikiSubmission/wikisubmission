-- Edit access is called Permissions wherever a person reads it (docs/Features/dashboard.md,
-- Permissions). Two things here say so. The notice a developer gets of a new request is titled
-- Permission request, where it was Edit request; the function is otherwise as it was. And the
-- Accounts directory says in words what each account can edit, so a member who manages one
-- community and a contributor are told apart without opening either: Everything for a developer
-- and above, else what their permissions cover by name, with a member who holds a community
-- marked as its manager and found by a narrowing of their own. The stored names (contribution
-- grants, requests and events) keep theirs.
CREATE OR REPLACE FUNCTION public.request_contribution(p_concern text, p_scope text DEFAULT ''::text, p_note text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := (select auth.uid());
  v_scope text := btrim(coalesce(p_scope, ''));
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  out_id uuid;
  made boolean;
  title text;
  decider uuid;
begin
  if me is null then
    raise exception 'sign in to ask' using errcode = '42501';
  end if;
  if public.contribution_kinds(p_concern) is null then
    raise exception 'no such concern' using errcode = '23514';
  end if;
  if not public.contribution_scope_ok(p_concern, v_scope) then
    raise exception 'no such scope for this concern' using errcode = '23514';
  end if;
  if public.can_contribute(p_concern, v_scope) then
    raise exception 'you may already edit this' using errcode = '23514';
  end if;
  if not public.contribution_holdable(me, p_concern, v_scope) then
    raise exception 'not open to members' using errcode = '42501';
  end if;
  if not public.has_role('contributor') and (
    select count(*) from public.contribution_requests r
    where r.profile_id = me and r.status = 'pending'
      and not (r.concern = p_concern and r.scope = v_scope)
  ) >= public.contribution_open_limit() then
    raise exception 'too many open requests' using errcode = '23514';
  end if;
  insert into public.contribution_requests (profile_id, concern, scope, note)
    values (me, p_concern, v_scope, v_note)
  on conflict (profile_id, concern, scope) where status = 'pending'
    do update set note = excluded.note
  returning id, (xmax = 0) into out_id, made;
  perform public.log_contribution(me, p_concern, v_scope, case when made then 'asked' else 'renoted' end,
    v_note, out_id);
  if made then
    title := public.contribution_title(p_concern, v_scope);
    for decider in
      select p.id from public.profiles p
      where public.role_rank(p.role) >= public.role_rank('developer')
    loop
      perform public.message_account(decider, 'Permission request',
        'A request to edit ' || title || ' is waiting.', '/dashboard/organization/requests');
    end loop;
  end if;
  return out_id;
end;
$function$;

drop function public.member_directory(text, text, text, text, integer, integer);
create function public.member_directory(
  p_query text default '', p_role text default null, p_show text default null,
  p_sort text default 'joined', p_offset integer default 0, p_limit integer default 50)
  returns table (id uuid, seen_at timestamptz, community text, edits text, manager boolean,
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
    select g.profile_id,
      string_agg(public.contribution_title(g.concern, g.scope), '; ' order by g.concern, g.scope) as edits,
      bool_or(g.scope like 'community:%') as community
    from public.contribution_grants g group by g.profile_id
  ), listed as (
    select p.id, p.display_name, p.email, p.created_at,
      greatest(u.last_sign_in_at, device.at, ai.at, reading.at, searching.at) as seen_at,
      c.name as community,
      case when p.role >= 'developer' then 'Everything' else held.edits end as edits,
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
  select l.id, l.seen_at, l.community, l.edits, l.manager, l.devices, l.devices_on, count(*) over ()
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
