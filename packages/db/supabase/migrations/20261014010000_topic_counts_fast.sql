-- The topic counts as one grouped read rather than two correlated subqueries a topic, each
-- checking visibility a row at a time through the policies: on CI's runner the first form timed
-- out while the build prerendered the Quran pages. It bypasses the policies as a definer and
-- filters on the same rules the policies state, so it shows nothing a reader could not read.
create or replace function public.library_topic_counts()
  returns table (topic_id uuid, slug text, title text, positions bigint, works bigint)
  language sql stable security definer
  set search_path = ''
  as $$
  with seen as (
    select id from public.library_works where status = 'published' and access = 'public'
  ),
  held as (
    select pt.topic_id, count(*) as n
    from public.ai_position_topics pt
    join public.ai_positions p on p.id = pt.position_id and p.state = 'approved'
    join seen w on w.id = p.work_id
    where exists (select 1 from public.ai_position_evidence e where e.position_id = p.id and e.state = 'valid')
    group by pt.topic_id
  ),
  filed as (
    select wt.topic_id, count(*) as n
    from public.library_work_topics wt
    join seen w on w.id = wt.work_id
    group by wt.topic_id
  )
  select t.id, t.slug, t.title, coalesce(h.n, 0), coalesce(f.n, 0)
  from public.library_topics t
  left join held h on h.topic_id = t.id
  left join filed f on f.topic_id = t.id;
$$;
revoke all on function public.library_topic_counts() from public;
grant execute on function public.library_topic_counts() to anon, authenticated, service_role;
