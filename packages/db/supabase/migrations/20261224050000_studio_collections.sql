-- A collection, stored as an album, belongs to a category, so each category keeps its own and two
-- may use one name. What it holds may still be of any medium. The default is only for any made
-- before this, and goes at once: a new one always names its category.
alter table public.studio_albums
  add column shelf text not null default 'community',
  add constraint studio_albums_shelf_check check
    (shelf in ('footage','photo','graphic','music','sound','template','community','archives'));
alter table public.studio_albums alter column shelf drop default;
drop index public.studio_albums_title;
create unique index studio_albums_title on public.studio_albums (shelf, lower(title));

-- A collection by its category and its name, made when the category has none of that name.
drop function public.studio_album(text);
create function public.studio_album(p_shelf text, p_title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  found_id uuid;
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  insert into public.studio_albums (shelf, title) values (p_shelf, btrim(p_title))
    on conflict (shelf, lower(title)) do nothing returning id into found_id;
  if found_id is null then
    select id into strict found_id from public.studio_albums
      where shelf = p_shelf and lower(title) = lower(btrim(p_title));
  end if;
  return found_id;
end $$;

-- An empty collection is removed; one that holds anything, put away or not, is kept.
create function public.remove_studio_album(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_contribute('studio') then raise insufficient_privilege; end if;
  if exists (select from public.studio_assets where album = p_id) then
    raise exception 'It still holds files' using errcode = '23503';
  end if;
  delete from public.studio_albums where id = p_id;
end $$;

do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('studio_album','remove_studio_album')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
