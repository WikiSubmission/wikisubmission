-- Search ranks by what a passage says before where it is shelved, and a question is not a line.
--
-- A query held word for word led everything, and a question is often held word for word: "What
-- happens after death?" opened on a blog post that lists it among the questions it raises, above
-- Appendix 17, and "who is the messenger of the covenant" on a sermon that asks it in passing. A
-- line is what a reader remembers and types back; a question asks for an answer, whose words
-- are its own. So a query is read as a line only when it is not a question: three words or more,
-- two of them kept by the index, nothing excluded, and neither ending in a question mark nor
-- opening as one does ("what", "who", "is", "does"), unless the reader put it in quotation marks.
--
-- The reader's search multiplied relevance by the shelf's weight, which the overview reads too,
-- and the Quran's shelf is set to 3: with the contract's priority it counted four and a half
-- times, and a verse that held only "allowed" came before a newsletter on music. It now leans by
-- the weight's fourth root (3 counts 1.32, 0.5 counts 0.84), so curation still orders what is
-- about as close, and meaning decides the rest. The overview keeps the weight whole.
--
-- The words counted any word asked for alike and favored a long passage for holding one many
-- times: a transcript repeating "death" stood near Appendix 17. A passage's word rank is now for
-- its length, and holding only some of the words counts a tenth, not a quarter.

-- A function that sets an hnsw option needs the extension loaded first.
select '[0]'::extensions.vector;

-- The query as a line to find word for word, folded with its punctuation as spaces and set
-- between spaces, or null where it is not one.
create or replace function public.search_line(p_query text) returns text
language sql stable
set search_path = public, extensions
as $$
  with q as (select btrim(coalesce(p_query, '')) as raw),
  asked as (
    select q.raw ~ '^["“].*["”]$' as quoted,
      regexp_replace(q.raw, '^["“]|["”]$', '', 'g') as words
    from q
  )
  select ' ' || btrim(regexp_replace(public.search_fold(a.words), '[^[:alnum:]]+', ' ', 'g')) || ' '
  from asked a
  where coalesce(array_length(regexp_split_to_array(btrim(a.words), '\s+'), 1), 0) >= 3
    and numnode(phraseto_tsquery('english', a.words)) >= 3
    and websearch_to_tsquery('english', a.words)::text not like '%!%'
    and (a.quoted or not (
      a.words ~ '\?\s*$'
      or a.words ~* '^(who|whom|whose|what|which|when|where|why|how|is|are|was|were|do|does|did|can|could|should|would|will)\M'
    ));
$$;

comment on function public.search_line(text) is 'A query as a line to find word for word (folded, between spaces), or null for a question, a keyword search or one that excludes words.';

-- Only the searches read it, as their owner.
revoke all on function public.search_line(text) from public, anon, authenticated;
grant execute on function public.search_line(text) to service_role;

create or replace function public.search_library(
  p_query text, p_query_embedding extensions.vector default null, p_only_sources text[] default null,
  p_per_source integer default 3, p_places integer default 3, p_only_work uuid default null,
  p_only_sections text[] default null
) returns table (source_id text, source_kind text, document_key text, document_title text, document_url text,
    document_meta jsonb, score double precision, places jsonb, section_slug text, exact boolean)
language sql stable security definer
set search_path = public, extensions
set "hnsw.ef_search" = '100'
set "hnsw.iterative_scan" = 'strict_order'
as $$
  with asked as (
    select websearch_to_tsquery('english', left(coalesce(p_query, ''), 200)) as q,
      phraseto_tsquery('english', left(coalesce(p_query, ''), 200)) as phrase,
      public.search_line(left(coalesce(p_query, ''), 200)) as line
  ),
  params as (
    select
      greatest(1, least(p_per_source, 50)) as each_source,
      greatest(1, least(p_places, 5)) as each_document,
      -- Enough candidates for the documents asked for, since several passages make one document.
      greatest(40, least(p_per_source, 50) * 4) as pool,
      a.q as q_all,
      -- Any of the words the reader wants: the query without what it excludes (querytree drops a
      -- negated branch, and answers T when nothing indexable is left), its ands turned to ors.
      case when querytree(a.q) not in ('', 'T')
        then replace(querytree(a.q), ' & ', ' | ')::tsquery end as q_any,
      -- What the reader excludes ("-anger", "-"two words""), any of which rules a passage out.
      n.q_not,
      -- The query word for word, when it reads as a line (search_line).
      case when a.line is not null then a.phrase end as q_phrase,
      a.line
    from asked a
    cross join lateral (
      select string_agg(m[1], ' | ')::tsquery as q_not
      from regexp_matches(a.q::text, '!\s*(''(?:[^'']|'''')+''|\([^)]*\))', 'g') as m
    ) n
  ),
  -- Where each document sits in the Library: its work's section (the shelf's parent, or the
  -- shelf itself), which is what a scope narrows to; whether its shelf and section are in
  -- answers; and how much its shelf counts (its own weight, else its section's, else even).
  in_section as materialized (
    select d.id as document_id, coalesce(p.slug, s.slug) as section,
      (s.ai_enabled and coalesce(p.ai_enabled, true)) as answers,
      coalesce(s.ai_weight, p.ai_weight, 1)::double precision as weight
    from public.ai_documents d
    join public.library_works w on w.id = d.library_work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves p on p.id = s.parent_id
  ),
  eligible as (
    select s.id, s.kind
    from public.ai_sources s
    where s.enabled
      and (p_only_sources is null or s.id = any(p_only_sources))
  ),
  -- Each source finds its own candidates, the nearest by meaning, the best by words and those
  -- holding the query word for word, so every set under Everything has its own. They are then
  -- scored on what they are, not on where they stood among their own source's: a rank says
  -- nothing across sources, and made the best few of a few hundred appendix passages the equals
  -- of the best few of six thousand verses.
  candidates as materialized (
    select e.id as source_id, e.kind, c.id as passage_id
    from eligible e
    cross join params x
    cross join lateral (
      (
        select p.id
        from public.ai_passages p
        where p.source_id = e.id and p_query_embedding is not null and p.embedding is not null
          and (x.q_not is null or not p.search @@ x.q_not)
          and p.document_id in (select document_id from in_section where answers and (p_only_sections is null or section = any(p_only_sections)))
          and public.library_document_allowed(p.document_id, false, p_only_work)
        order by p.embedding <=> p_query_embedding
        limit x.pool
      )
      union
      (
        select p.id
        from public.ai_passages p
        where p.source_id = e.id and x.q_any is not null and p.search @@ x.q_any
          and (x.q_not is null or not p.search @@ x.q_not)
          and p.document_id in (select document_id from in_section where answers and (p_only_sections is null or section = any(p_only_sections)))
          and public.library_document_allowed(p.document_id, false, p_only_work)
        order by (p.search @@ x.q_all) desc, ts_rank_cd(p.search, x.q_any) desc
        limit x.pool
      )
      union
      (
        select p.id
        from public.ai_passages p
        where p.source_id = e.id and x.q_phrase is not null and p.search @@ x.q_phrase
          and p.document_id in (select document_id from in_section where answers and (p_only_sections is null or section = any(p_only_sections)))
          and public.library_document_allowed(p.document_id, false, p_only_work)
        order by ts_rank_cd(p.search, x.q_phrase) desc
        limit x.pool
      )
    ) c
  ),
  -- A passage's relevance: how near it is in meaning (cosine similarity, the same measure in every
  -- source), then how strongly it holds the words (ts_rank_cd for its length, scaled to 0 to 1): a
  -- quarter of it and a little more where it holds every word asked for, a tenth where it holds
  -- only some. Then the fourth root of its shelf's weight, and its own quality. Apart from it,
  -- whether its own text holds the query word for word.
  scored as (
    select c.source_id, c.kind, p.id, p.document_id, p.position, p.locator, p.body, p.meta,
      (
        (
          case when p_query_embedding is not null and p.embedding is not null
            then 1 - (p.embedding <=> p_query_embedding) else 0 end
          + case
            when x.q_any is null then 0
            when p.search @@ x.q_all then 0.25 * ts_rank_cd(p.search, x.q_all, 1 | 32) + 0.05
            else 0.1 * ts_rank_cd(p.search, x.q_any, 1 | 32)
          end
        ) * power(i.weight, 0.25) * p.quality
      )::double precision as score,
      coalesce(
        x.q_phrase is not null and p.search @@ x.q_phrase
          and strpos(' ' || regexp_replace(public.search_fold(p.body), '[^[:alnum:]]+', ' ', 'g') || ' ', x.line) > 0,
        false
      ) as exact,
      case when c.kind = 'quran' then 'p' || p.id else 'd' || p.document_id end as hit
    from candidates c
    cross join params x
    join public.ai_passages p on p.id = c.passage_id
    join public.ai_documents d on d.id = p.document_id and d.enabled
    join in_section i on i.document_id = d.id
  ),
  -- A document's places, the one holding the query word for word first.
  ranked_places as (
    select s.*, row_number() over (partition by s.hit order by s.exact desc, s.score desc) as in_hit
    from scored s
  ),
  -- A document is as good as its best place, and a little better for a second.
  hits as (
    select r.source_id, r.kind, r.hit, (array_agg(r.document_id))[1] as document_id,
      max(r.score) + 0.1 * coalesce(max(r.score) filter (where r.in_hit = 2), 0) as score,
      bool_or(r.exact) as exact
    from ranked_places r
    group by r.source_id, r.kind, r.hit
  ),
  top as (
    select h.*, row_number() over (partition by h.source_id order by h.exact desc, h.score desc) as in_source
    from hits h
  )
  select t.source_id, t.kind, d.key, d.title, d.url, d.meta, t.score,
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'locator', r.locator, 'meta', r.meta, 'text', w.text,
          -- Where the window starts in the passage, in characters (0 when it is not found), so a
          -- link can land on the block that holds it.
          'at', greatest(0, strpos(r.body, left(g.plain, 40)) - 1)
        )
        order by r.position
      )
      from ranked_places r
      -- The words the reader wants are marked, never one they excluded. A verse is the whole verse
      -- (its footnote is a passage of its own). Any other passage is a window around its match,
      -- around the query itself where it holds it word for word, or with no words to match (a
      -- query of exclusions or of common words alone), its opening words: about sixty, so a client
      -- can end it on a whole sentence.
      cross join lateral (
        select case
          when r.kind = 'quran' and coalesce(r.meta ->> 'footnote', '') <> 'true' then
            case when x.q_any is null then r.body
            else ts_headline(
              'english', r.body, x.q_any,
              'StartSel=' || chr(10214) || ', StopSel=' || chr(10215) || ', HighlightAll=true'
            ) end
          when x.q_any is null then substring(r.body from '^\S+(?:\s+\S+){0,59}')
          else ts_headline(
            'english', r.body, case when r.exact then x.q_phrase else x.q_any end,
            'StartSel=' || chr(10214) || ', StopSel=' || chr(10215)
              || ', MaxWords=60, MinWords=30, ShortWord=2, MaxFragments=1'
          )
        end as h
      ) f
      cross join lateral (
        select translate(f.h, chr(10214) || chr(10215), '') as plain
      ) g
      -- A verse's passage is its text, then "Footnote:" and the note, which has another author. A
      -- window that starts in the note, past where the passage says so, says so itself.
      cross join lateral (
        select case when r.kind = 'quran'
          and strpos(r.body, ' Footnote: ') > 0
          and strpos(r.body, left(g.plain, 40)) - 1 > strpos(r.body, ' Footnote: ')
          then 'Footnote: ' else '' end as label
      ) n
      -- A window cut from inside the passage says so at the edge it was cut.
      cross join lateral (
        select
          n.label
          || case when left(r.body, 24) <> left(g.plain, 24) then '... ' else '' end
          || f.h
          || case when right(r.body, 24) <> right(g.plain, 24) then ' ...' else '' end as text
      ) w
      where r.hit = t.hit and r.in_hit <= x.each_document
    ) as places,
    (select i.section from in_section i where i.document_id = d.id) as section_slug,
    t.exact
  from top t
  join public.ai_documents d on d.id = t.document_id
  cross join params x
  where t.in_source <= x.each_source
  order by t.exact desc, t.score desc;
$$;

comment on function public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[]) is 'The reader''s search: each source''s best documents, those holding a line asked for word for word first, then by relevance, narrowed to the Library''s sections, leaning lightly by shelf.';

-- A function is born executable by PUBLIC whatever the schema's defaults say.
revoke all on function public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[])
  from public, anon, authenticated;
grant execute on function public.search_library(text, extensions.vector, text[], integer, integer, uuid, text[])
  to service_role;

-- The assistant's search reads a line as the reader's search does.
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
  where in_document <= 2
  order by score desc
  limit greatest(1, least(p_match_count, 50));
$$;
