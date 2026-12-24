-- A request to edit tells every developer, and one withdrawn no longer counted against the three
-- that may stand open, so an account could ask and withdraw in turn without end, with a push and
-- a mail to each developer every time. The requests an account makes in a day are now counted as
-- well, withdrawn and decided ones with them: twice what may stand open. A note rewritten on an
-- open request makes no new one, so it is never counted out. Both counts are taken under a lock
-- of the account's own, so requests sent at once cannot each slip past them.

create or replace function public.request_contribution(p_concern text, p_scope text default '', p_note text default '')
  returns uuid
language plpgsql security definer set search_path = '' as $function$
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
  if not public.has_role('contributor') then
    perform pg_advisory_xact_lock(hashtext('request_contribution:' || me::text));
    if (
      select count(*) from public.contribution_requests r
      where r.profile_id = me and r.status = 'pending'
        and not (r.concern = p_concern and r.scope = v_scope)
    ) >= public.contribution_open_limit() then
      raise exception 'too many open requests' using errcode = '23514';
    end if;
    if not exists (
      select 1 from public.contribution_requests r
      where r.profile_id = me and r.concern = p_concern and r.scope = v_scope
        and r.status = 'pending'
    ) and (
      select count(*) from public.contribution_requests r
      where r.profile_id = me and r.created_at > now() - interval '1 day'
    ) >= 2 * public.contribution_open_limit() then
      raise exception 'too many requests today' using errcode = '23514';
    end if;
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
