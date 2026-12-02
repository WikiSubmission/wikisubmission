-- The ai service runs the writers (20261123210000_writers.sql): what it needs of the database.
--
-- The hourly step queues a writer's missing targets in one call, the live jobs' unique index
-- keeping a target to one job however many instances queue it. The claim takes only the writers
-- the service may run now: a writer past its daily dollars waits for the next UTC day, and a
-- writer turned off runs only what an admin asked for. A job left running by an instance that
-- stopped mid-job is failed by the next claim, so its target is free to queue again. A day of
-- Today is written in one transaction: its rounds, then the day naming them.

/** The service queues a writer's targets for the schedule, skipping any with a live job. Answers how many it queued. */
create function public.queue_writer_jobs(p_writer text, p_targets text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  insert into public.writer_jobs (writer, target, reason)
    select p_writer, t, 'schedule' from unnest(p_targets) as t
  on conflict (writer, target) where status in ('queued', 'running') do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

drop function public.claim_writer_job();

/**
 * The service claims the oldest job it may run, requests first: of a writer in `p_writers`, and a
 * scheduled one only of a writer also in `p_scheduled`. Marked running and started, so no other
 * claim takes it; none when there is nothing to run. A job running past `p_stale_minutes` was
 * left by an instance that stopped, and is failed first.
 */
create function public.claim_writer_job(p_writers text[], p_scheduled text[], p_stale_minutes integer default 30)
returns public.writer_jobs
language plpgsql security definer set search_path = '' as $$
declare
  job public.writer_jobs;
begin
  update public.writer_jobs set status = 'failed', finished_at = now(),
      detail = left('Interrupted: the service stopped while it ran.' || case when detail = '' then '' else ' ' || detail end, 8000)
    where status = 'running' and started_at < now() - make_interval(mins => greatest(p_stale_minutes, 1));
  select * into job from public.writer_jobs
    where status = 'queued' and writer = any (p_writers)
      and (reason = 'request' or writer = any (coalesce(p_scheduled, '{}')))
    order by (reason = 'request') desc, created_at
    for update skip locked limit 1;
  if job.id is null then return null; end if;
  update public.writer_jobs set status = 'running', started_at = now(), detail = '' where id = job.id returning * into job;
  return job;
end $$;

/**
 * The service writes a day of Today: its rounds (one kept a signature, as the SQL file keeps
 * them), then the day, upserted with the rounds' ids in the order given. A day a person edited is
 * kept unless `p_force`, which writes over it and clears `edited_at`. Answers 'written' or 'kept'.
 */
create function public.write_quran_day(p_day jsonb, p_rounds jsonb, p_model text, p_prompt_version text, p_force boolean default false)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  d date := (p_day->>'date')::date;
  edited timestamptz;
  ids uuid[];
begin
  perform set_config('ws.actor', 'ai writer today', true);
  select q.edited_at into edited from public.quran_days q where q.date = d for update;
  if edited is not null and not p_force then return 'kept'; end if;
  insert into public.challenge_rounds (kind, body, explanation, evidence, model)
    select x->>'kind', x->'body', coalesce(x->>'explanation', ''),
      array(select jsonb_array_elements_text(coalesce(x->'evidence', '[]'::jsonb))), p_model
    from jsonb_array_elements(coalesce(p_rounds, '[]'::jsonb)) as x
  on conflict do nothing;
  ids := array(
    select f.id from (
      select r.id, min(v.n) as n
      from jsonb_array_elements(coalesce(p_rounds, '[]'::jsonb)) with ordinality as v (x, n)
      join public.challenge_rounds r on r.kind = v.x->>'kind'
        and public.challenge_signature(r.kind, r.body) = public.challenge_signature(v.x->>'kind', v.x->'body')
      where r.removed_at is null
      group by r.id
    ) f order by f.n);
  insert into public.quran_days as q (date, kind, theme, cover_chapter, passage_from, passage_to, study,
      verse_id, heading, reminder, round_ids, model, prompt_version, written_at, edited_at)
    values (d, p_day->>'kind', p_day->>'theme', (p_day->>'cover_chapter')::smallint,
      p_day->>'passage_from', p_day->>'passage_to', p_day->'study', p_day->>'verse_id',
      p_day->>'heading', p_day->>'reminder', ids, p_model, p_prompt_version, now(), null)
  on conflict (date) do update set kind = excluded.kind, theme = excluded.theme,
    cover_chapter = excluded.cover_chapter, passage_from = excluded.passage_from,
    passage_to = excluded.passage_to, study = excluded.study, verse_id = excluded.verse_id,
    heading = excluded.heading, reminder = excluded.reminder, round_ids = excluded.round_ids,
    model = excluded.model, prompt_version = excluded.prompt_version, written_at = now(), edited_at = null;
  return 'written';
end $$;

revoke all on function public.queue_writer_jobs(text, text[]),
  public.claim_writer_job(text[], text[], integer),
  public.write_quran_day(jsonb, jsonb, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.queue_writer_jobs(text, text[]),
  public.claim_writer_job(text[], text[], integer),
  public.write_quran_day(jsonb, jsonb, text, text, boolean)
  to service_role;
