-- A community's gatherings in the order the dashboard sets them, by dragging, as its contacts are
-- (20261111120000_community_contact_order). Every row starts at 0, so the readers' own order (by
-- repeat, day and time) stands until a community is reordered; nothing is backfilled, since each
-- row written would be logged as a content change. A reorder numbers them all from 1, and a
-- gathering added after takes the place after the last. A new column, so a shipped app build,
-- which never selects it, reads every row as before.

alter table public.community_meetups add column position integer not null default 0;
comment on column public.community_meetups.position is 'The order the community''s gatherings are shown in, set by dragging on the dashboard; 0 until a reorder, when the readers keep their own order.';

create function public.reorder_community_meetups(p_community text, p_meetups uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i integer;
begin
  if not public.can_keep_community(p_community) then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  for i in 1 .. coalesce(array_length(p_meetups, 1), 0) loop
    update public.community_meetups m set position = i
      where m.community_id = p_community and m.id = p_meetups[i]
        and m.position is distinct from i;
  end loop;
end;
$$;

-- A gathering added to a reordered community comes after the last, so a set order is never broken
-- by a newcomer at its head; in one never reordered it stays at 0 with the rest.
create function public.community_meetup_last() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.position = 0 then
    new.position := coalesce((
      select max(m.position) + 1 from public.community_meetups m
      where m.community_id = new.community_id and m.position > 0
    ), 0);
  end if;
  return new;
end;
$$;

create trigger community_meetups_last before insert on public.community_meetups
  for each row execute function public.community_meetup_last();

revoke all on function public.community_meetup_last() from public, anon, authenticated;

revoke all on function public.reorder_community_meetups(text, uuid[]) from public, anon;
grant execute on function public.reorder_community_meetups(text, uuid[]) to authenticated;
