-- Collection cards show the opening files in the same order as the collection itself.
create or replace function public.studio_fold(p_states text[], p_shelf text default null, p_query text default '',
  p_about text default '')
returns table (album uuid, pieces bigint, firsts uuid[], newest timestamptz)
language sql stable security invoker set search_path = '' as $$
  select a.album, count(*),
    (array_agg(a.id order by a.style,
      case when al.sort_by = 'custom' then a.place end nulls last,
      case when al.sort_by = 'name' then a.title end,
      case when al.sort_by = 'newest' then a.created_at end desc,
      a.created_at, a.id))[1:4],
    max(a.created_at)
  from public.studio_files(p_states, p_shelf, p_query, p_about) f
  join public.studio_assets a on a.id = f.id
  join public.studio_albums al on al.id = a.album
  group by a.album
$$;
