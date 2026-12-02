-- The claim's order is total. Jobs queued in one call share a created_at, since one transaction
-- stamps them all with its own time, so the oldest of them was whichever the database read first:
-- the schedule could write the last day of its window before the first. Among jobs of one age
-- the claim now takes the earliest target (for the Daily reading, the earliest date), then the
-- earliest key.

/**
 * The service claims the oldest job it may run, requests first: of a writer in `p_bounds`, which
 * maps each writer it may run to the most one of its jobs may cost, and a scheduled one only of a
 * writer also in `p_scheduled`. Jobs of one age (one queueing call) go in the order of their
 * targets. A job is claimed only where its bound fits its writer's daily dollars beside what the
 * writer's jobs begun this UTC day have spent or hold, and the bound is held on the job
 * (`reserved_usd`) until it finishes. One claim runs at a time, so two instances never both count
 * the same dollars. A job running past `p_stale_minutes` was left by an instance that stopped: it
 * is failed first, and what it held released.
 */
create or replace function public.claim_writer_job(p_bounds jsonb, p_scheduled text[], p_stale_minutes integer default 30)
returns public.writer_jobs
language plpgsql security definer set search_path = '' as $$
declare
  job public.writer_jobs;
  day_start constant timestamptz := date_trunc('day', now(), 'UTC');
begin
  if p_bounds is null or jsonb_typeof(p_bounds) <> 'object'
    or exists (select 1 from jsonb_each(p_bounds) b where jsonb_typeof(b.value) <> 'number' or (b.value #>> '{}')::numeric < 0) then
    raise exception 'each writer''s bound is a number of dollars' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('claim_writer_job'));
  update public.writer_jobs set status = 'failed', finished_at = now(), reserved_usd = 0,
      detail = left('Interrupted: the service stopped while it ran.' || case when detail = '' then '' else ' ' || detail end, 8000)
    where status = 'running' and started_at < now() - make_interval(mins => greatest(p_stale_minutes, 1));
  select j.* into job from public.writer_jobs j
    where j.status = 'queued' and p_bounds ? j.writer
      and (j.reason = 'request' or j.writer = any (coalesce(p_scheduled, '{}')))
      and (select coalesce(sum(s.cost_usd + s.reserved_usd), 0) from public.writer_jobs s
          where s.writer = j.writer and s.started_at >= day_start)
        + (p_bounds->>j.writer)::numeric
        <= coalesce((select w.daily_dollars from public.writer_settings w where w.writer = j.writer), 3)
    order by (j.reason = 'request') desc, j.created_at, j.target, j.id
    for update skip locked limit 1;
  if job.id is null then return null; end if;
  update public.writer_jobs set status = 'running', started_at = now(), detail = '',
      reserved_usd = (p_bounds->>job.writer)::numeric
    where id = job.id returning * into job;
  return job;
end $$;
