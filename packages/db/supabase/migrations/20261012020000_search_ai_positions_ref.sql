-- The positions search also says what Quran document a work stands for (its domain reference),
-- so a position drawn from an appendix is cited as the appendix, as a passage of it is. Its
-- vector search asks for no more neighbors than the index gives by default, so it sets no
-- parameter a plain session may not.
drop function if exists public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid);
create or replace function public.search_ai_positions(
  query text,
  query_embedding extensions.vector default null,
  match_count integer default 6,
  only_sections text[] default null,
  include_private boolean default false,
  only_work uuid default null
) returns table (
  position_id uuid,
  statement text,
  voice text,
  work_id uuid,
  work_slug text,
  work_title text,
  work_format text,
  work_author text,
  section_slug text,
  work_ref jsonb,
  score double precision,
  evidence jsonb
)
  language sql stable security definer
  set search_path = 'public', 'extensions'
  as $$
  with words as (
    select websearch_to_tsquery('english', coalesce(query, '')) as q
  ),
  eligible as (
    select p.id, w.id as work_id, w.slug, w.title, w.format, w.domain_ref,
      coalesce(sp.slug, s.slug) as section,
      coalesce(s.ai_weight, sp.ai_weight, 1)::double precision as weight
    from public.ai_positions p
    join public.library_works w on w.id = p.work_id
    join public.library_shelves s on s.id = w.shelf_id
    left join public.library_shelves sp on sp.id = s.parent_id
    where p.state = 'approved'
      and w.status = 'published' and w.ai_allowed
      and (w.access = 'public' or (include_private and auth.role() = 'service_role'))
      and (s.ai_enabled and coalesce(sp.ai_enabled, true))
      and (only_sections is null or coalesce(sp.slug, s.slug) = any(only_sections))
      and (only_work is null or w.id = only_work)
      and exists (select 1 from public.ai_position_evidence e where e.position_id = p.id and e.state = 'valid')
  ),
  by_meaning as (
    select v.position_id as id, row_number() over (order by v.embedding <=> query_embedding) as rank
    from public.ai_position_vectors v
    where query_embedding is not null and v.position_id in (select id from eligible)
    order by v.embedding <=> query_embedding
    limit 40
  ),
  by_words as (
    select p.id, row_number() over (order by ts_rank_cd(p.search, w.q) desc) as rank
    from public.ai_positions p
    cross join words w
    where numnode(w.q) > 0 and p.search @@ w.q and p.id in (select id from eligible)
    order by ts_rank_cd(p.search, w.q) desc
    limit 40
  ),
  fused as (
    select coalesce(m.id, k.id) as id,
      coalesce(1.0 / (60 + m.rank), 0) + coalesce(1.0 / (60 + k.rank), 0) as rrf
    from by_meaning m
    full outer join by_words k on k.id = m.id
  )
  select p.id, p.statement, p.voice, e.work_id, e.slug, e.title, e.format,
    public.library_credit_line(e.work_id), e.section, e.domain_ref,
    (f.rrf * e.weight)::double precision as score,
    (select jsonb_agg(jsonb_build_object('quote', v.quote, 'location', v.location, 'part', v.part, 'voice', v.voice) order by v.part, v.id)
      from public.ai_position_evidence v where v.position_id = p.id and v.state = 'valid') as evidence
  from fused f
  join public.ai_positions p on p.id = f.id
  join eligible e on e.id = p.id
  order by score desc
  limit greatest(1, least(match_count, 30));
$$;
revoke all on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) from public;
grant execute on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) to service_role;
comment on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) is 'Approved positions with a valid quote, by meaning and words fused by rank, narrowed to the Library''s sections, weighted by shelf. The ai service''s alone.';
