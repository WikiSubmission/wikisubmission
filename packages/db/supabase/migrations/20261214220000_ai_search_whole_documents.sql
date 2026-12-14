-- A search answers from a document only once its passages are whole. The indexer rewrites a
-- document's passages in batches and stamps its content hash last, and a run that failed halfway
-- left the document searchable with old passages beside new ones, its old hash still on it, so a
-- later run could even skip it as finished. The indexer now clears the hash as a rewrite begins
-- (`writeDocument`); a document with no hash is being written, or was left unfinished, and both
-- searches leave it out until a run finishes it.

do $$
declare
  def text;
begin
  -- The vector extension loaded first, so the role that runs migrations may set its index's
  -- parameters (`hnsw.ef_search`) as search_ai_library does: unloaded, they are placeholders only
  -- a superuser may set.
  perform '[1]'::extensions.vector;
  def := pg_get_functiondef('public.search_ai_library(text, vector, integer, text[], boolean, uuid, text[])'::regprocedure);
  if position('    where d.enabled and e.enabled' in def) = 0 then
    raise exception 'search_ai_library does not say what this rewrites';
  end if;
  execute replace(def, '    where d.enabled and e.enabled',
    '    where d.enabled and e.enabled and d.content_hash <> ''''');

  def := pg_get_functiondef('public.search_library(text, vector, text[], integer, integer, uuid, text[], boolean)'::regprocedure);
  if position('    left join public.library_shelves p on p.id = s.parent_id
  ),
  eligible as (' in def) = 0 then
    raise exception 'search_library does not say what this rewrites';
  end if;
  execute replace(def, '    left join public.library_shelves p on p.id = s.parent_id
  ),
  eligible as (', '    left join public.library_shelves p on p.id = s.parent_id
    where d.content_hash <> ''''
  ),
  eligible as (');
end;
$$;
