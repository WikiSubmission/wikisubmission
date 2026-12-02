-- A community's place among its neighbors, set by dragging in the dashboard. Every id given must
-- be one the reader may keep; the order is saved as each one's position, 1 up.

create function public.reorder_communities(p_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i integer;
begin
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    if not public.can_keep_community(p_ids[i]) then
      raise exception 'not yours to change' using errcode = '42501';
    end if;
  end loop;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    update public.communities c set position = i
      where c.id = p_ids[i] and c.position is distinct from i;
  end loop;
end;
$$;

revoke all on function public.reorder_communities(text[]) from public, anon;
grant execute on function public.reorder_communities(text[]) to authenticated;
