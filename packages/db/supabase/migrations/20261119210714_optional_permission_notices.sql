-- A manual permission change is recorded whether or not the person is notified.
drop function public.grant_contribution(uuid, text, text);
create function public.grant_contribution(
  p_profile uuid, p_concern text, p_scope text default '', p_notify boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_scope text := btrim(coalesce(p_scope, ''));
  opened uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin grants' using errcode = '42501';
  end if;
  if public.contribution_kinds(p_concern) is null then
    raise exception 'no such concern' using errcode = '23514';
  end if;
  if not public.contribution_scope_ok(p_concern, v_scope) then
    raise exception 'no such scope for this concern' using errcode = '23514';
  end if;
  if not public.contribution_holdable(p_profile, p_concern, v_scope) then
    raise exception 'grants are for contributors; developers and above edit everything' using errcode = '23514';
  end if;
  insert into public.contribution_grants (profile_id, concern, scope, granted_by)
    values (p_profile, p_concern, v_scope, (select auth.uid()))
  on conflict do nothing;
  if not found then return; end if;
  update public.contribution_requests r set status = 'approved', decided_by = (select auth.uid()), decided_at = now()
    where r.profile_id = p_profile and r.concern = p_concern and r.scope = v_scope and r.status = 'pending'
    returning r.id into opened;
  perform public.log_contribution(p_profile, p_concern, v_scope, 'granted', '', opened);
  if coalesce(p_notify, false) then
    perform public.message_account(p_profile, 'You can edit ' || public.contribution_title(p_concern, v_scope),
      'Granted.', public.contribution_path(p_concern, v_scope));
  end if;
end;
$$;

drop function public.revoke_contribution(uuid, text, text, text);
create function public.revoke_contribution(
  p_profile uuid, p_concern text, p_scope text default '', p_note text default '', p_notify boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_scope text := btrim(coalesce(p_scope, ''));
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if not public.has_role('developer') then
    raise exception 'only a developer or above takes a grant back' using errcode = '42501';
  end if;
  delete from public.contribution_grants g
    where g.profile_id = p_profile and g.concern = p_concern and g.scope = v_scope;
  if not found then raise exception 'no such grant' using errcode = 'P0002'; end if;
  perform public.log_contribution(p_profile, p_concern, v_scope, 'revoked', v_note);
  if coalesce(p_notify, false) then
    perform public.message_account(p_profile,
      'You no longer edit ' || public.contribution_title(p_concern, v_scope),
      case when v_note <> '' then v_note else 'Taken back.' end,
      '/dashboard/member/access');
  end if;
end;
$$;

revoke execute on function public.grant_contribution(uuid, text, text, boolean) from public, anon;
revoke execute on function public.revoke_contribution(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.grant_contribution(uuid, text, text, boolean) to authenticated;
grant execute on function public.revoke_contribution(uuid, text, text, text, boolean) to authenticated;
