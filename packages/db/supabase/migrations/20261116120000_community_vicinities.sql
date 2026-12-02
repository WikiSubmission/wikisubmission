-- A vicinity: the wider place two or more communities share, named as people say it ("Greater
-- Toronto", "Greater Los Angeles"), so Toronto and Vaughan are met as one place with two
-- gatherings rather than as two cities a reader must choose between. The communities stay their
-- own rows, with their own organizers, places and contacts; a vicinity only says they are read
-- together. A community with no neighbor has none ('') and is listed as before.
--
-- Rows as the areas are (20261111202007): content, edited in production, so this makes the table
-- alone. Everything is a new table or a new column, which a shipped app build never selects
-- (docs/Features/communities.md, Staying compatible): it goes on listing the communities apart.

-- The id is the vicinity's address under /communities, and always holds a hyphen, which a
-- community's id never does, so the two never meet at one address.
create table public.community_vicinities (
  id text primary key check (id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)+$' and length(id) <= 40),
  title text not null check (length(btrim(title)) between 1 and 60),
  position integer not null default 0
);
comment on table public.community_vicinities is 'The wider places communities share (greater-toronto), each named as the pages say it, in position order. A community names one in communities.vicinity, or none. Content: edited in production, read by the site and the app.';
alter table public.community_vicinities enable row level security;
create policy "Everyone reads the vicinities" on public.community_vicinities for select to anon, authenticated using (true);
grant select on public.community_vicinities to anon, authenticated, drift_reader;
grant all on public.community_vicinities to service_role;
create trigger community_vicinities_record_changes after insert or delete or update on public.community_vicinities
  for each row execute function public.record_content_change();
create trigger community_vicinities_refuse_truncate before truncate on public.community_vicinities
  for each statement execute function public.refuse_content_truncate();

-- A vicinity in use stays, and keeps its id: its communities name it. Its title changes freely.
create function public.community_vicinity_kept() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.id = old.id then return new; end if;
  if exists (select 1 from public.communities c where c.vicinity = old.id) then
    raise exception 'the vicinity % still holds communities', old.id;
  end if;
  return case tg_op when 'DELETE' then old else new end;
end;
$$;
revoke all on function public.community_vicinity_kept() from public, anon, authenticated;
create trigger community_vicinities_kept before delete or update of id on public.community_vicinities
  for each row execute function public.community_vicinity_kept();

-- A community's vicinity is one of the rows, or none ('').
alter table public.communities add column vicinity text not null default '';
comment on column public.communities.vicinity is 'The wider place the community is read with (community_vicinities), or none.';
create index communities_vicinity on public.communities (vicinity) where vicinity <> '';
create function public.community_vicinity_known() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.vicinity <> '' and not exists (select 1 from public.community_vicinities v where v.id = new.vicinity) then
    raise exception 'no such vicinity: %', new.vicinity;
  end if;
  return new;
end;
$$;
revoke all on function public.community_vicinity_known() from public, anon, authenticated;
create trigger communities_vicinity_known before insert or update of vicinity on public.communities
  for each row execute function public.community_vicinity_known();

-- The save takes the vicinity as it takes the area. The function is rewritten from its own
-- definition, so every check it has gained since it was first written stays as it is.
do $$
declare
  def text := pg_get_functiondef('public.save_community(text, jsonb, boolean)'::regprocedure);
  keyed text := replace(def, $k$'area', 'image_url']$k$, $k$'area', 'image_url', 'vicinity']$k$);
  made text := replace(
    keyed,
    $s$    area = case when p_patch ? 'area' then coalesce(p_patch->>'area', '') else c.area end,$s$,
    $s$    area = case when p_patch ? 'area' then coalesce(p_patch->>'area', '') else c.area end,
    vicinity = case when p_patch ? 'vicinity' then coalesce(p_patch->>'vicinity', '') else c.vicinity end,$s$
  );
begin
  if keyed = def or made = keyed then
    raise exception 'save_community is not as this migration expects';
  end if;
  execute made;
end;
$$;
