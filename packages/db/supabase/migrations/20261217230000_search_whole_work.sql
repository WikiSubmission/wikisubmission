-- A search within one work answers with as many of its passages as were asked for. A document gave
-- two at most, which keeps one sermon from filling an answer drawn from the whole library; asked of
-- a single work it left a chat about a book with two passages of it, whatever it searched for.

-- A function that sets an hnsw option needs the extension loaded first.
select '[0]'::extensions.vector;

create or replace function public.search_ai_library(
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
    select websearch_to_tsquery('english', coalesce(p_query, '')) as q,
      -- The query word for word, when it reads as a line, as the reader's search reads it.
      case when public.search_line(p_query) is not null
        then phraseto_tsquery('english', coalesce(p_query, '')) end as phrase,
      public.search_line(p_query) as line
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
  -- The few passages whose own text holds the query word for word.
  by_phrase as (
    select p.id
    from public.ai_passages p
    cross join words w
    where w.phrase is not null and p.search @@ w.phrase
      and strpos(' ' || regexp_replace(public.search_fold(p.body), '[^[:alnum:]]+', ' ', 'g') || ' ', w.line) > 0
      and p.document_id <> all(array(select id from refused))
    order by ts_rank_cd(p.search, w.phrase) desc
    limit 4
  ),
  -- Each list's rank turned into a score and summed; a passage holding the query word for word
  -- gains a whole point, more than any fusion of ranks can give, so it leads.
  fused as (
    select id, sum(part) as rrf
    from (
      select id, 1.0 / (60 + rank) as part from by_meaning
      union all
      select id, 1.0 / (60 + rank) from by_words
      union all
      select id, 1.0 from by_phrase
    ) parts
    group by id
  ),
  -- The fused passages first, then their documents: at most 124 rows to look up.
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
  where in_document <= 2 or p_only_work is not null
  order by score desc
  limit greatest(1, least(p_match_count, 50));
$$;
