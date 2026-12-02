-- An import that finds a work changed at its source wrote the source's note over the work's
-- description, and the blog and newsletter imports bring no note (2026-10-24, 2026-10-26), so a post
-- edited at Quran Talk lost the line ai:write descriptions or an editor had written for it.
-- The import now sets the description only when the source brings one; otherwise the work's
-- own words stay. The placeholder lines the first imports wrote ("An article published by
-- Quran Talk.", "A monthly newsletter with articles by ...") are content, cleared on production
-- with pnpm db prod:run so the writer takes those works (submission-library.md, Imports).

CREATE OR REPLACE FUNCTION "public"."import_library_work"("p_source" "text", "p_key" "text", "p_data" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare w uuid; section uuid; shelf uuid; item jsonb; has_text boolean;
begin
  insert into public.library_shelves(slug, title, sort, position)
    values (p_data#>>'{shelf,section,slug}', p_data#>>'{shelf,section,title}',
      coalesce(p_data#>>'{shelf,section,sort}', 'title'), coalesce((p_data#>>'{shelf,section,position}')::integer, 0))
    on conflict (slug) do nothing;
  select id into section from public.library_shelves where slug = p_data#>>'{shelf,section,slug}';
  shelf := section;
  if p_data#>'{shelf,series}' is not null and p_data#>'{shelf,series}' <> 'null'::jsonb then
    insert into public.library_shelves(parent_id, slug, title, sort, position)
      values (section, p_data#>>'{shelf,series,slug}', p_data#>>'{shelf,series,title}',
        coalesce(p_data#>>'{shelf,series,sort}', 'title'), coalesce((p_data#>>'{shelf,series,position}')::integer, 0))
      on conflict (slug) do nothing;
    select id into shelf from public.library_shelves where slug = p_data#>>'{shelf,series,slug}';
  end if;

  select id into w from public.library_works where source_id = p_source and source_key = p_key for update;
  if w is not null and (select import_hash from public.library_works where id = w) is not distinct from p_data->>'import_hash' then
    return w;
  end if;
  has_text := jsonb_array_length(coalesce(p_data->'parts', '[]')) > 0 or p_data->'domain_ref' is not null;
  if w is null then
    insert into public.library_works(slug, shelf_id, source_id, source_key, title, format, ai_allowed)
      values (p_data->>'slug', shelf, p_source, p_key, p_data->>'title', p_data->>'format', has_text)
      returning id into w;
  else
    delete from public.library_text_parts where work_id = w;
    -- The links are the source's to replace; a kept file stays unless the import names it anew.
    delete from public.library_resources where work_id = w and storage_path is null;
  end if;
  update public.library_works set shelf_id = shelf, title = p_data->>'title',
    publisher = coalesce(p_data->>'publisher', ''),
    format = p_data->>'format',
    description = case when coalesce(p_data->>'description', '') <> '' then p_data->>'description' else description end,
    published_on = (p_data->>'published_on')::date, position = (p_data->>'position')::integer,
    authority = coalesce(p_data->>'authority', 'unresolved'),
    domain_ref = nullif(p_data->'domain_ref', 'null'::jsonb), meta = coalesce(p_data->'meta', '{}'),
    import_hash = p_data->>'import_hash', updated_at = now(),
    attention = case when coalesce((p_data#>>'{meta,missing_text_parts}')::integer, 0) > 0
      then (p_data#>>'{meta,missing_text_parts}') || ' source rows have no text. Check the original pages.' end
  where id = w;
  perform public.library_credit(w, p_data->>'author');
  for item in select value from jsonb_array_elements(coalesce(p_data->'parts', '[]')) loop
    insert into public.library_text_parts(work_id, position, body, location_kind, page, block, chapter, verse,
      start_seconds, end_seconds, speaker, meta)
      values (w, (item->>'position')::integer, item->>'body', item->>'location_kind', item->>'page',
        (item->>'block')::integer, (item->>'chapter')::integer, (item->>'verse')::integer,
        (item->>'start_seconds')::numeric, (item->>'end_seconds')::numeric, item->>'speaker', coalesce(item->'meta', '{}'));
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_data->'resources', '[]')) loop
    insert into public.library_resources(work_id, kind, label, url, storage_path, file_hash, media_type, size_bytes)
      values (w, item->>'kind', coalesce(item->>'label', ''), item->>'url', item->>'storage_path',
        item->>'file_hash', item->>'media_type', (item->>'size_bytes')::bigint)
      on conflict (work_id, storage_path) do update set kind = excluded.kind, label = excluded.label,
        file_hash = excluded.file_hash, media_type = excluded.media_type, size_bytes = excluded.size_bytes;
  end loop;
  return w;
end $$;
