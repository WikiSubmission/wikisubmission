-- search_ai_library, faster and with each passage's preface (docs/Audits/2026-10-19-ai-speed-cost-
-- audit.md, findings 4 and 11).
--
-- The preface: each passage comes with its Library work's preface, so the service no longer reads
-- library_works for the prefaces after every search, a second hop in turn on each of an answer's
-- searches.
--
-- The speed: measured with EXPLAIN ANALYZE on a local copy of the index (39,707 passages in 2,358
-- documents), the meaning half never used the vector index. The sections' check became a join that
-- led the plan, so every passage was measured and sorted, and library_document_allowed ran once a
-- passage, 39,786 times for one question; a search by meaning took about 600 ms, and one with a
-- common word a second. Now which documents may answer is decided once, and the meaning half walks
-- the vector index skipping the rest: about 16 ms. Where little is allowed (a work, a small
-- section), that little is measured whole instead. The top ten were the same for every query tried.
--
-- The arguments stay and the answer gains a column, so the service deployed before this keeps
-- working: it reads the columns it knows. The drop and the create are one transaction, so no call
-- finds the function missing.

/* A function that sets an hnsw option needs the extension loaded first. */
select '[0]'::extensions.vector;

drop function public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[]);

create function public.search_ai_library(
  p_query text, p_query_embedding extensions.vector default null, p_match_count integer default 8,
  p_only_sources text[] default null, p_include_private boolean default false, p_only_work uuid default null,
  p_only_sections text[] default null
) returns table (passage_id uuid, source_id text, source_kind text, source_public boolean, document_key text,
    document_title text, document_url text, document_meta jsonb, locator text, body text, meta jsonb,
    score double precision, section_slug text, preface text)
language sql stable security definer
set search_path = public, extensions
set "hnsw.ef_search" = '100'
set "hnsw.iterative_scan" = 'strict_order'
as $$
  -- Every document a passage may come from, decided once: its source on and asked for, its work
  -- published, allowed for AI and readable by this caller, its shelf and section in answers and
  -- asked for. Each passage had asked library_document_allowed and the sections apart. The
  -- searches ask instead whether a passage's document is among the rest (`refused`): the planner
  -- reads that as a filter few passages fail, which is what keeps the meaning half on the vector
  -- index, walked in order, rather than measuring every passage and sorting them.
  with allowed as materialized (
    select d.id, d.key, d.title, d.url, d.meta, d.passage_count, e.id as source_id, e.kind as source_kind,
      w.access = 'public' as public, nullif(w.ai_preface, '') as preface,
      coalesce(p.slug, s.slug) as section,
      coalesce(s.ai_weight, p.ai_weight, 1)::double precision as weight
    from public.ai_documents d
    join public.ai_sources e on e.id = d.source_id
    join public.library_works w on w.id = d.library_work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves p on p.id = s.parent_id
    where d.enabled and e.enabled
      and (p_only_sources is null or e.id = any(p_only_sources))
      and w.status = 'published' and w.ai_allowed
      and (w.access = 'public' or (p_include_private and auth.role() = 'service_role'))
      and (p_only_work is null or w.id = p_only_work)
      and s.ai_enabled and coalesce(p.ai_enabled, true)
      and (p_only_sections is null or coalesce(p.slug, s.slug) = any(p_only_sections))
  ),
  refused as materialized (
    select d.id from public.ai_documents d where not exists (select 1 from allowed a where a.id = d.id)
  ),
  words as (
    select websearch_to_tsquery('english', coalesce(p_query, '')) as q
  ),
  -- The nearest passages by meaning. Across most of the library, by walking the vector index in
  -- order and skipping what is refused. Where little is allowed (a work, a small section), its
  -- passages are measured whole instead: quicker than walking the index past everything else for
  -- them, and never short.
  nearest as (
    (select p.id, p.embedding <=> p_query_embedding as distance
      from public.ai_passages p
      where p_query_embedding is not null and p.embedding is not null
        and (select coalesce(sum(passage_count), 0) from allowed) > 5000 -- about an eighth of the library
        and p.document_id <> all(array(select id from refused))
      order by p.embedding <=> p_query_embedding
      limit 60)
    union all
    (select p.id, p.embedding <=> p_query_embedding
      from public.ai_passages p
      where p_query_embedding is not null and p.embedding is not null
        and (select coalesce(sum(passage_count), 0) from allowed) <= 5000
        and p.document_id = any(array(select id from allowed))
      order by 2
      limit 60)
  ),
  by_meaning as (
    select id, row_number() over (order by distance) as rank from nearest
  ),
  by_words as (
    select p.id, row_number() over (order by ts_rank_cd(p.search, w.q) desc) as rank
    from public.ai_passages p
    cross join words w
    where numnode(w.q) > 0 and p.search @@ w.q
      and p.document_id <> all(array(select id from refused))
    order by ts_rank_cd(p.search, w.q) desc
    limit 60
  ),
  fused as (
    select coalesce(m.id, k.id) as id,
      coalesce(1.0 / (60 + m.rank), 0) + coalesce(1.0 / (60 + k.rank), 0) as rrf
    from by_meaning m
    full outer join by_words k on k.id = m.id
  ),
  -- The fused passages first, then their documents: at most 120 rows to look up.
  chosen as materialized (
    select p.id, p.document_id, p.locator, p.body, p.meta, p.quality, f.rrf
    from fused f
    join public.ai_passages p on p.id = f.id
  ),
  ranked as (
    select c.id as passage_id, a.source_id, a.source_kind, a.public as source_public,
      a.key as document_key, a.title as document_title, a.url as document_url,
      a.meta as document_meta, c.locator, c.body, c.meta,
      (c.rrf * a.weight * c.quality)::double precision as score,
      row_number() over (partition by a.id order by c.rrf * c.quality desc) as in_document,
      a.section as section_slug, a.preface
    from chosen c
    join allowed a on a.id = c.document_id
  )
  select passage_id, source_id, source_kind, source_public, document_key, document_title, document_url,
    document_meta, locator, body, meta, score, section_slug, preface
  from ranked
  where in_document <= 2
  order by score desc
  limit greatest(1, least(p_match_count, 50));
$$;
comment on function public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[]) is 'Hybrid search over the AI library: meaning and words fused by rank, narrowed to the Library''s sections, weighted by shelf, each passage with its work''s preface.';

revoke all on function public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[])
  from public, anon, authenticated;
grant execute on function public.search_ai_library(text, extensions.vector, integer, text[], boolean, uuid, text[])
  to service_role;
