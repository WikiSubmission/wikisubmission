-- A position ranks by its work's authority as well as its shelf: one drawn from Dr. Khalifa's
-- own work or from scripture counts whole, one from another writer's or an unresolved work (the
-- newsletter, whose issues mix writers) at half. The comparison of 2026-10-12 found answers
-- reaching for the newsletter's statements where his own existed, since the newsletter's shelf
-- outweighs his recordings' and its positions outnumber his three to one.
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
    -- Any of the question's words: a statement is short, so asking for all of them finds none.
    select to_tsquery('english', coalesce(nullif(array_to_string(tsvector_to_array(to_tsvector('english', coalesce(query, ''))), ' | '), ''), '')) as q
  ),
  eligible as (
    select p.id, w.id as work_id, w.slug, w.title, w.format, w.domain_ref,
      coalesce(sp.slug, s.slug) as section,
      -- His own work and scripture stand whole; another writer's, or one unresolved (the
      -- newsletter, a mix of writers), at half, so his own words lead where both speak.
      (coalesce(s.ai_weight, sp.ai_weight, 1) * case when w.authority in ('primary', 'scripture') then 1 else 0.5 end)::double precision as weight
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
comment on function public.search_ai_positions(text, extensions.vector, integer, text[], boolean, uuid) is 'Approved positions with a valid quote, by meaning and words fused by rank, narrowed to the Library''s sections, weighted by shelf and by the work''s authority. The ai service''s alone.';
