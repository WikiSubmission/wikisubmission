-- A changed source's import replaced a work's kind and its date with whatever it sent. The kind is
-- an editor's to correct once the work exists (the import named every newsletter issue a document
-- for a week), so it is set when the work is added and kept after. A date an editor gave a work
-- whose source names none (a recording, a book) is kept unless the source now names one. Nothing
-- else in the function changes.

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
    description = case when coalesce(p_data->>'description', '') <> '' then p_data->>'description' else description end,
    published_on = coalesce((p_data->>'published_on')::date, published_on), position = (p_data->>'position')::integer,
    authority = coalesce(p_data->>'authority', 'unresolved'),
    domain_ref = nullif(p_data->'domain_ref', 'null'::jsonb), meta = coalesce(p_data->'meta', '{}'),
    import_hash = p_data->>'import_hash', updated_at = now(),
    attention = case when coalesce((p_data#>>'{meta,missing_text_parts}')::integer, 0) > 0
      then (p_data#>>'{meta,missing_text_parts}') || ' source rows have no text. Check the original pages.' end
  where id = w;
  perform public.library_credit(w, p_data->>'author');
  -- One statement for every part, so the statement triggers on the parts (the evidence recheck)
  -- run once for the work rather than once a part.
  insert into public.library_text_parts(work_id, position, body, location_kind, page, block, chapter, verse,
    start_seconds, end_seconds, speaker, meta)
    select w, (part->>'position')::integer, part->>'body', part->>'location_kind', part->>'page',
      (part->>'block')::integer, (part->>'chapter')::integer, (part->>'verse')::integer,
      (part->>'start_seconds')::numeric, (part->>'end_seconds')::numeric, part->>'speaker',
      coalesce(part->'meta', '{}')
    from jsonb_array_elements(coalesce(p_data->'parts', '[]')) as parts(part);
  for item in select value from jsonb_array_elements(coalesce(p_data->'resources', '[]')) loop
    insert into public.library_resources(work_id, kind, label, url, storage_path, file_hash, media_type, size_bytes)
      values (w, item->>'kind', coalesce(item->>'label', ''), item->>'url', item->>'storage_path',
        item->>'file_hash', item->>'media_type', (item->>'size_bytes')::bigint)
      on conflict (work_id, storage_path) do update set kind = excluded.kind, label = excluded.label,
        file_hash = excluded.file_hash, media_type = excluded.media_type, size_bytes = excluded.size_bytes;
  end loop;
  return w;
end $$;
