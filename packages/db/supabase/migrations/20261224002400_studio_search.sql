-- Search the contributor's visible rows before PostgREST counts and pages them.
-- Keep punctuation in titles and filenames literal, even in a partial match.
create function public.search_studio_assets(p_query text)
returns setof public.studio_assets language sql stable security invoker set search_path = '' as $$
  select a.* from public.studio_assets a
  where btrim(p_query) = '' or strpos(lower(concat_ws(chr(10),
    a.title, a.filename, a.description, a.credit, a.source, a.kind, a.origin,
    array_to_string(a.subjects || a.moods || a.themes || a.uses, chr(10))
  )), lower(btrim(p_query))) > 0
$$;

-- Keep the spelling already in use available while filing the next asset.
create function public.studio_tags()
returns table (category text, label text) language sql stable security invoker set search_path = '' as $$
  select t.category, min(term)
  from public.studio_assets a cross join lateral (
    values ('subjects', a.subjects), ('themes', a.themes), ('moods', a.moods), ('uses', a.uses)
  ) t(category, tags) cross join lateral unnest(t.tags) term
  where btrim(term) <> ''
  group by t.category, lower(term)
  order by count(*) desc, t.category, lower(term)
  limit 500
$$;
revoke execute on function public.search_studio_assets(text), public.studio_tags() from public, anon;
grant execute on function public.search_studio_assets(text), public.studio_tags() to authenticated;
