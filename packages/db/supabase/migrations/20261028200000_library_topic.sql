-- A topic's page in one read, the site's and the app's alike, so the two never shape it apart: the
-- topic and its kind; the entry an admin approved; a theme's or a figure's account as kept; the
-- passages it opens with; the statements its works make on it, each with its valid quotes and the
-- work it is drawn from (its credit line as the catalog gives it); and the works filed under it.
-- A reader's rules hold whoever asks, staff included, as the counts apply them
-- (`library_topic_counts`): approved statements with a valid quote, from published public works.
-- Null for a slug that names no topic.

create function public.library_topic(p_slug text)
  returns jsonb
  language sql stable security definer
  set search_path = ''
as $$
  with t as (
    select id, slug, title, kind from public.library_topics where slug = p_slug
  ),
  seen as (
    select w.id, w.slug, w.title, w.format, coalesce(public.library_credit_line(w.id), '') as author,
      coalesce(array_position(array['book', 'document', 'recording', 'newsletter'], w.format), 5) as rank
    from public.library_works w
    where w.status = 'published' and w.access = 'public'
  ),
  said as (
    select p.id, p.statement, p.work_id,
      (select jsonb_agg(jsonb_build_object('quote', e.quote, 'location', e.location, 'part', e.part)
          order by e.part, e.id)
        from public.ai_position_evidence e
        where e.position_id = p.id and e.state = 'valid') as quotes
    from public.ai_positions p
    join public.ai_position_topics pt on pt.position_id = p.id
    join t on t.id = pt.topic_id
    where p.state = 'approved'
  )
  select jsonb_build_object(
    'id', t.id,
    'slug', t.slug,
    'title', t.title,
    'kind', t.kind,
    'entry', (
      select jsonb_build_object('entry', e.entry, 'model', e.model, 'positions', e.positions)
      from public.ai_topic_entries e
      where e.topic_id = t.id and e.state = 'approved'
    ),
    'account', (
      select jsonb_build_object('text', o.text, 'sources', o.sources)
      from public.quran_overviews o
      where t.kind in ('theme', 'figure') and o.kind = t.kind and o.name = t.title
    ),
    'passages', coalesce((
      select jsonb_agg(p.ref order by p.position)
      from public.library_topic_passages p
      where p.topic_id = t.id
    ), '[]'::jsonb),
    'statements', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', s.id,
          'statement', s.statement,
          'quotes', s.quotes,
          'work', jsonb_build_object('id', w.id, 'slug', w.slug, 'title', w.title,
            'format', w.format, 'author', w.author))
        order by w.rank, w.title, w.id, s.statement)
      from said s
      join seen w on w.id = s.work_id
      where s.quotes is not null
    ), '[]'::jsonb),
    'works', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'slug', w.slug, 'title', w.title,
          'format', w.format, 'author', w.author)
        order by w.title)
      from public.library_work_topics wt
      join seen w on w.id = wt.work_id
      where wt.topic_id = t.id
    ), '[]'::jsonb)
  )
  from t;
$$;

revoke all on function public.library_topic(text) from public;
grant execute on function public.library_topic(text) to anon, authenticated, service_role;
