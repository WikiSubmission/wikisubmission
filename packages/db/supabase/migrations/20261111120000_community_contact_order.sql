-- A community's contacts in the order the dashboard sets them, by dragging. The link has carried a
-- position since the baseline, every one 0, so the readers' tie order (by the contact's id, the
-- order they were added in) is the order shown now; no position is backfilled, since each row
-- written would be logged as a change of the community's. A reorder numbers them all from 1, and a
-- contact linked after takes the place after the last.

create function public.reorder_community_contacts(p_community text, p_contacts uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i integer;
begin
  if not public.can_keep_community(p_community) then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  for i in 1 .. coalesce(array_length(p_contacts, 1), 0) loop
    update public.community_contacts cc set position = i
      where cc.community_id = p_community and cc.contact_id = p_contacts[i]
        and cc.position is distinct from i;
  end loop;
end;
$$;

-- A contact linked (`link_contact`, or made through `save_contact`) comes after the last, so a set
-- order is never broken by a newcomer at its head.
create function public.community_contact_last() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.position = 0 then
    new.position := coalesce((
      select max(cc.position) + 1 from public.community_contacts cc
      where cc.community_id = new.community_id
    ), 0);
  end if;
  return new;
end;
$$;

create trigger community_contacts_last before insert on public.community_contacts
  for each row execute function public.community_contact_last();

revoke all on function public.community_contact_last() from public, anon, authenticated;

revoke all on function public.reorder_community_contacts(text, uuid[]) from public, anon;
grant execute on function public.reorder_community_contacts(text, uuid[]) to authenticated;
