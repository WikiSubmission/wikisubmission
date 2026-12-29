-- The chat's search leaves out a document with no content hash again. The indexer clears a
-- document's hash as it begins to rewrite its passages and stamps it last, so no hash means the
-- passages are part old and part new. `20261214220000_ai_search_whole_documents.sql` taught both
-- searches to leave such a document out; `20261217230000_search_whole_work.sql` then wrote
-- search_ai_library out whole from the text before that, and the condition went with it.
-- search_library kept its own. The function is rewritten in place, as it was the first time, so
-- nothing else in it is restated here, and `check-search.sql` now holds both searches to it.

do $$
declare
  def text;
begin
  -- The vector extension loaded first, so the role that runs migrations may set its index's
  -- parameters (`hnsw.ef_search`) as the function does: unloaded, they are placeholders only a
  -- superuser may set.
  perform '[1]'::extensions.vector;
  def := pg_get_functiondef('public.search_ai_library(text, vector, integer, text[], boolean, uuid, text[])'::regprocedure);
  -- A database whose function already has the condition keeps it as it is.
  if position('d.content_hash <> ''''' in def) > 0 then
    return;
  end if;
  if position('    where d.enabled and e.enabled' in def) = 0 then
    raise exception 'search_ai_library does not say what this rewrites';
  end if;
  execute replace(def, '    where d.enabled and e.enabled',
    '    where d.enabled and e.enabled and d.content_hash <> ''''');
end;
$$;
