-- An area's or a kind's id is held while it is in use, as the row itself is: the guards of
-- 20261111202007 fired on delete alone, so an id changed under the communities, grants or
-- meetups that name it would have left them pointing at nothing. A title changes freely; an id
-- in use does not.
create or replace function public.community_area_kept() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.id = old.id then return new; end if;
  if exists (select 1 from public.communities c where c.area = old.id) then
    raise exception 'the area % still holds communities', old.id;
  end if;
  if exists (select 1 from public.contribution_grants g where g.concern = 'communities' and g.scope = old.id) then
    raise exception 'the area % is still granted', old.id;
  end if;
  return case tg_op when 'DELETE' then old else new end;
end;
$$;
drop trigger community_areas_kept on public.community_areas;
create trigger community_areas_kept before delete or update of id on public.community_areas
  for each row execute function public.community_area_kept();

create or replace function public.community_meetup_kind_kept() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.id = old.id then return new; end if;
  if exists (select 1 from public.community_meetups m where m.kind = old.id) then
    raise exception 'the kind % still has meetups', old.id;
  end if;
  return case tg_op when 'DELETE' then old else new end;
end;
$$;
drop trigger community_meetup_kinds_kept on public.community_meetup_kinds;
create trigger community_meetup_kinds_kept before delete or update of id on public.community_meetup_kinds
  for each row execute function public.community_meetup_kind_kept();
