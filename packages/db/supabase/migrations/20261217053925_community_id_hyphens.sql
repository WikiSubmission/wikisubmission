-- A community's id may be its name in full, its words joined by hyphens (upstate-new-york), where
-- it was the initials alone (uny). Only a vicinity's id held a hyphen before, which is how the two
-- were told apart at the one address they share, /communities/<id>; now they are told apart by
-- which of them holds the id, so no id may be both a community's and a vicinity's. A vicinity's
-- still always holds one, since a shipped build of the app knows it by that. The online groups
-- take the same shape, their ids being minted by the same formula.
alter table public.communities drop constraint communities_id_check;
alter table public.communities add constraint communities_id_check
  check (id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and length(id) <= 32 and id not in ('online', 'sitemap', 'areas'));
alter table public.online_communities drop constraint online_communities_id_check;
alter table public.online_communities add constraint online_communities_id_check
  check (id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and length(id) <= 32);

create or replace function public.community_ids_distinct() returns trigger
language plpgsql set search_path = '' as $$
declare
  a text;
  self text := case when tg_op = 'UPDATE' then old.id end;
begin
  foreach a in array new.aliases loop
    if a is null or a !~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' or length(a) > 32
      or a = any (array['online', 'sitemap', 'areas']) then
      raise exception 'not an id a community may have: %', coalesce(a, 'null') using errcode = '23514';
    end if;
  end loop;
  if cardinality(new.aliases) > 12 then
    raise exception 'at most twelve other ids' using errcode = '23514';
  end if;
  if new.id = any (new.aliases)
    or cardinality(new.aliases) <> (select count(distinct x) from unnest(new.aliases) x) then
    raise exception 'an id is held once' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.communities c
    where c.id is distinct from self
      and (c.id = any (new.aliases) or new.id = any (c.aliases) or c.aliases && new.aliases)
  ) or exists (
    select 1 from public.community_vicinities v where v.id = new.id or v.id = any (new.aliases)
  ) then
    raise exception 'that id is taken' using errcode = '23505';
  end if;
  return new;
end;
$$;

-- The same from the vicinity's side: a new one takes no id a community answers to.
create function public.community_vicinity_id_free() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.communities c where c.id = new.id or new.id = any (c.aliases)) then
    raise exception 'that id is taken' using errcode = '23505';
  end if;
  return new;
end;
$$;

revoke all on function public.community_vicinity_id_free() from public, anon, authenticated;

create trigger community_vicinities_id_free before insert or update of id on public.community_vicinities
  for each row execute function public.community_vicinity_id_free();
