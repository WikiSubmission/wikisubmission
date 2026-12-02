-- A shelf is visible (the Library's pages and the fronts that lead to it, the home page and the
-- app's Explore), reduced (the Library's own pages alone, not offered on those fronts) or not
-- visible (off every browsing surface, its pages and works still reachable by link). `listed`
-- becomes it in place, listed as visible and the rest as hidden, so no row is written apart from
-- the change of the column; then `listed` returns, worked out from it, since builds already in
-- people's hands read it: a reduced shelf stays listed for them, so it never drops out of their
-- Library.
alter table public.library_shelves alter column listed drop default;
alter table public.library_shelves
  alter column listed type text using (case when listed then 'visible' else 'hidden' end);
alter table public.library_shelves rename column listed to visibility;
alter table public.library_shelves alter column visibility set default 'visible';
alter table public.library_shelves
  add constraint library_shelves_visibility_check check (visibility in ('visible', 'reduced', 'hidden'));
comment on column public.library_shelves.visibility is
  'visible: the Library and its fronts (home, Explore); reduced: the Library''s own pages alone; hidden: no browsing surface, its pages and works still reachable.';

alter table public.library_shelves
  add column listed boolean generated always as (visibility <> 'hidden') stored;
comment on column public.library_shelves.listed is
  'Whether the Library''s pages show the shelf, from `visibility`; kept for builds that read it.';

create or replace function public.save_library_shelf(p_data jsonb, p_id uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid := p_id;
begin
  if not public.can_contribute('library') then raise exception 'only a contributor may arrange shelves'; end if;
  if result is null then
    insert into public.library_shelves(parent_id, slug, title, description, sort, position, visibility)
      values ((p_data->>'parent')::uuid, p_data->>'slug', p_data->>'title', coalesce(p_data->>'description', ''),
        coalesce(p_data->>'sort', 'title'),
        coalesce((p_data->>'position')::integer, (select coalesce(max(position) + 1, 0) from public.library_shelves
          where parent_id is not distinct from (p_data->>'parent')::uuid)),
        coalesce(p_data->>'visibility', 'visible'))
      returning id into result;
  else
    update public.library_shelves set title = coalesce(p_data->>'title', title),
      description = coalesce(p_data->>'description', description), sort = coalesce(p_data->>'sort', sort),
      position = coalesce((p_data->>'position')::integer, position),
      visibility = coalesce(p_data->>'visibility', visibility), revision = revision + 1
      where id = p_id and revision = p_revision;
    if not found then raise exception 'changed since this editor opened'; end if;
  end if;
  return result;
end $$;
