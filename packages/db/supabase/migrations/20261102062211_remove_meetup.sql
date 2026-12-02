-- A community's meetup taken away, by whoever keeps the community's area (`can_keep_community`),
-- as `save_meetup` gives and changes it: once saved, a meetup had no way back to none.
create function public.remove_meetup(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_community text;
begin
  select m.community_id into v_community from public.community_meetups m where m.id = p_id;
  if v_community is null then raise exception 'no such meetup'; end if;
  if not public.can_keep_community(v_community) then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  delete from public.community_meetups where id = p_id;
end;
$$;

revoke execute on function public.remove_meetup(uuid) from public, anon;
grant execute on function public.remove_meetup(uuid) to authenticated;
