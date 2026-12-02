-- A section may stand off the Library's browsing surfaces (the Library page's rows, the bar's
-- choice, the app's Library) while its pages, its works and the search scopes stay as they are:
-- the Quran's shelf, which has its own reader, is the case. A setting on the shelf, edited with
-- the shelf's other facts, not a name the code knows.
alter table public.library_shelves add column listed boolean not null default true;
comment on column public.library_shelves.listed is
  'Whether the Library''s browsing surfaces show the shelf; its pages and works stay reachable.';

create or replace function public.save_library_shelf(p_data jsonb, p_id uuid default null, p_revision integer default null)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
as $$
declare result uuid := p_id;
begin
  if not public.has_role('contributor') then raise exception 'only a contributor may arrange shelves'; end if;
  if result is null then
    insert into public.library_shelves(parent_id, slug, title, description, sort, position, listed)
      values ((p_data->>'parent')::uuid, p_data->>'slug', p_data->>'title', coalesce(p_data->>'description', ''),
        coalesce(p_data->>'sort', 'title'),
        coalesce((p_data->>'position')::integer, (select coalesce(max(position) + 1, 0) from public.library_shelves
          where parent_id is not distinct from (p_data->>'parent')::uuid)),
        coalesce((p_data->>'listed')::boolean, true))
      returning id into result;
  else
    update public.library_shelves set title = coalesce(p_data->>'title', title),
      description = coalesce(p_data->>'description', description), sort = coalesce(p_data->>'sort', sort),
      position = coalesce((p_data->>'position')::integer, position),
      listed = coalesce((p_data->>'listed')::boolean, listed), revision = revision + 1
      where id = p_id and revision = p_revision;
    if not found then raise exception 'changed since this editor opened'; end if;
  end if;
  return result;
end $$;
