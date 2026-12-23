-- A topic's Works says what each work has to do with the topic, not its title alone. Each work
-- filed under it comes with `about`, its line on the topic: the first sentence of its description
-- that names the topic, else the statement it makes on the topic, else its description's first
-- sentence; and with the day it was published. The works most about the topic lead (its name in
-- their title, then in their description, then how many statements they make on it), where they
-- stood by title. `about` and `published_on` are added beside what a shipped app reads.

CREATE OR REPLACE FUNCTION public.library_topic(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with t as (
    select id, slug, title, kind, plainto_tsquery('english', title) as named
    from public.library_topics where slug = p_slug
  ),
  said as materialized (
    select p.id, p.statement, p.work_id,
      ts_rank(to_tsvector('english', p.statement), t.named) as bears,
      (select jsonb_agg(jsonb_build_object('quote', e.quote, 'location', e.location, 'part', e.part)
          order by e.part, e.id)
        from public.ai_position_evidence e
        where e.position_id = p.id and e.state = 'valid') as quotes
    from public.ai_positions p
    join public.ai_position_topics pt on pt.position_id = p.id
    join t on t.id = pt.topic_id
    where p.state = 'approved'
  ),
  -- The topic's own works alone, filed under it or speaking of it: a credit line is a read a work.
  seen as materialized (
    select w.id, w.slug, w.title, w.format, w.description, w.published_on,
      coalesce(public.library_credit_line(w.id), '') as author,
      coalesce(array_position(array['book', 'document', 'recording', 'newsletter'], w.format), 5) as rank
    from public.library_works w
    where w.status = 'published' and w.access = 'public'
      and w.id in (
        select wt.work_id from public.library_work_topics wt join t on t.id = wt.topic_id
        union
        select s.work_id from said s where s.quotes is not null
      )
  ),
  -- What each work says on the topic, the statement nearest its name first.
  told as (
    select s.work_id, count(*) as statements,
      (array_agg(s.statement order by s.bears desc, length(s.statement), s.statement))[1] as statement
    from said s
    where s.quotes is not null
    group by s.work_id
  ),
  filed as (
    select w.id, w.slug, w.title, w.format, w.author, w.published_on,
      case when words.held @@ t.named then ts_rank(words.held, t.named) else 0 end as bears,
      coalesce(told.statements, 0) as statements,
      coalesce(lines.naming, told.statement, lines.opening, '') as about
    from t
    join public.library_work_topics wt on wt.topic_id = t.id
    join seen w on w.id = wt.work_id
    left join told on told.work_id = w.id
    cross join lateral (
      select setweight(to_tsvector('english', w.title), 'A')
        || setweight(to_tsvector('english', w.description), 'B') as held
    ) words
    -- Its description by sentence. A period after a title ("Dr.") or an initial ends none.
    cross join lateral (
      select (array_agg(d.line order by d.n) filter (where to_tsvector('english', d.line) @@ t.named))[1] as naming,
        (array_agg(d.line order by d.n))[1] as opening
      from regexp_split_to_table(w.description,
        '(?<=[.?!]["”’)]?)(?<!\m(Dr|Mr|Mrs|Ms|St|vs|[A-Z])[.])\s+(?=["“A-Z0-9])') with ordinality as d(line, n)
    ) lines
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
      where o.kind = t.kind and o.name = t.title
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
          'format', w.format, 'author', w.author, 'published_on', w.published_on, 'about', w.about)
        order by w.bears desc, w.statements desc, w.title)
      from filed w
    ), '[]'::jsonb)
  )
  from t;
$function$;
