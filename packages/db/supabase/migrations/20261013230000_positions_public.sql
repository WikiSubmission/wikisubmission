-- Readers explore the Library's topics on the Quran page (/quran/topics): every approved position
-- of a work readers may see, with the quotes the text still holds, under the topics it belongs
-- to. The policies open those rows to anyone, as a published work's own page is; proposed and
-- retired positions, and a quote the text no longer holds, stay staff's.
create policy "Readers see approved positions" on public.ai_positions for select to anon, authenticated
  using (state = 'approved' and public.library_work_visible(work_id));
create policy "Readers see valid evidence of approved positions" on public.ai_position_evidence for select to anon, authenticated
  using (state = 'valid' and exists (
    select 1 from public.ai_positions p
    where p.id = position_id and p.state = 'approved' and public.library_work_visible(p.work_id)));
create policy "Readers see approved positions' topics" on public.ai_position_topics for select to anon, authenticated
  using (exists (
    select 1 from public.ai_positions p
    where p.id = position_id and p.state = 'approved' and public.library_work_visible(p.work_id)));
grant select on public.ai_positions, public.ai_position_evidence, public.ai_position_topics to anon;

-- Every topic with how many positions readers may see under it and how many works are filed
-- there, one read for the index and the front page's row. Reads as its caller.
create or replace function public.library_topic_counts()
  returns table (topic_id uuid, slug text, title text, positions bigint, works bigint)
  language sql stable
  set search_path = ''
  as $$
  select t.id, t.slug, t.title,
    (select count(*) from public.ai_position_topics pt
      join public.ai_positions p on p.id = pt.position_id
      where pt.topic_id = t.id and p.state = 'approved' and public.library_work_visible(p.work_id)
        and exists (select 1 from public.ai_position_evidence e where e.position_id = p.id and e.state = 'valid')),
    (select count(*) from public.library_work_topics wt
      where wt.topic_id = t.id and public.library_work_visible(wt.work_id))
  from public.library_topics t;
$$;
revoke all on function public.library_topic_counts() from public;
grant execute on function public.library_topic_counts() to anon, authenticated, service_role;
