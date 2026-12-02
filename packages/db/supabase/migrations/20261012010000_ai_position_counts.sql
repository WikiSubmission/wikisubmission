-- How many positions each topic holds in each state, for the Positions tool's board: one read
-- however many positions there are. Reads as its caller, so the Library's policies apply.
create or replace function public.ai_position_counts(p_query text default null)
  returns table (topic_id uuid, state text, positions bigint)
  language sql stable
  set search_path = ''
  as $$
  select t.topic_id, p.state, count(*)
  from public.ai_positions p
  left join public.ai_position_topics t on t.position_id = p.id
  where p_query is null or btrim(p_query) = '' or p.search @@ websearch_to_tsquery('english', p_query)
  group by 1, 2;
$$;
revoke all on function public.ai_position_counts(text) from public;
grant execute on function public.ai_position_counts(text) to service_role, authenticated;
