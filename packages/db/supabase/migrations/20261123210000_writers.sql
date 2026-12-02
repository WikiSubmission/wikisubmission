-- Writers: what SubmissionAI writes on a schedule, managed from the dashboard rather than in
-- batches from a laptop. The days of Today are the first writer; others (the shelves, the
-- overviews) can join the same way.
--
-- A writer keeps a window ahead filled (writer_settings.ahead: days, for Today) and spends at
-- most its daily_dollars a day, by UTC. Its instructions are ai_prompts rows over the code's
-- defaults, edited where the other prompts are. Every piece of work is a job (writer_jobs): the
-- ai service queues the window's missing targets each hour, an admin queues one by hand to write
-- a target again with an optional note for that one alone, and the service claims queued jobs a
-- minute at a time, writing straight to the tables. A scheduled job never writes over what a
-- person edited; a job an admin asked for does.

create table public.writer_settings (
  writer text primary key check (writer ~ '^[a-z][a-z0-9-]*$'),
  enabled boolean not null default true,
  ahead integer not null default 7 check (ahead between 0 and 60),
  daily_dollars numeric(6, 2) not null default 3 check (daily_dollars between 0 and 100),
  updated_at timestamptz not null default now()
);
comment on table public.writer_settings is 'How each writer runs: on or off, how far ahead it keeps written, and what it may spend a day. Configuration, logged in content_changes; edited by admins on the dashboard. A writer without a row runs on the defaults.';
alter table public.writer_settings enable row level security;
revoke all on public.writer_settings from anon, authenticated;
create policy "Admins read the writers' settings" on public.writer_settings
  for select to authenticated using ((select public.has_role('admin')));
grant select on public.writer_settings to authenticated;
grant all on public.writer_settings to service_role;
grant select on public.writer_settings to drift_reader;
create trigger writer_settings_record_changes after insert or delete or update on public.writer_settings
  for each row execute function public.record_content_change();
create trigger writer_settings_refuse_truncate before truncate on public.writer_settings
  for each statement execute function public.refuse_content_truncate();

create table public.writer_jobs (
  id uuid primary key default public.uuid7(),
  writer text not null check (writer ~ '^[a-z][a-z0-9-]*$'),
  target text not null check (length(target) between 1 and 80),
  reason text not null check (reason in ('schedule', 'request')),
  note text not null default '' check (length(note) <= 2000),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  requested_by uuid references auth.users (id) on delete set null,
  cost_usd numeric(10, 4) not null default 0 check (cost_usd >= 0),
  detail text not null default '' check (length(detail) <= 8000),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
comment on table public.writer_jobs is 'Each piece of work a writer does: a target (for Today, a date) queued by the schedule or by an admin with an optional note, claimed by the ai service, and what came of it: its cost and what was written or dropped. Runtime.';
comment on column public.writer_jobs.note is 'An admin''s instruction for this job alone, added to the writer''s prompt.';
-- One job a target at a time, so a second request waits on the first rather than racing it.
create unique index writer_jobs_live on public.writer_jobs (writer, target) where status in ('queued', 'running');
create index writer_jobs_recent on public.writer_jobs (writer, created_at desc);
create index writer_jobs_queued on public.writer_jobs (created_at) where status = 'queued';
create index writer_jobs_requested_by on public.writer_jobs (requested_by);
alter table public.writer_jobs enable row level security;
revoke all on public.writer_jobs from anon, authenticated;
grant all on public.writer_jobs to service_role;

/** A writer's settings and its recent jobs, newest first, for the dashboard. Admin only. */
create function public.writer_overview(p_writer text, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may read the writers' using errcode = '42501'; end if;
  return jsonb_build_object(
    'settings', coalesce((select to_jsonb(s) - 'writer' from public.writer_settings s where s.writer = p_writer),
      jsonb_build_object('enabled', true, 'ahead', 7, 'daily_dollars', 3)),
    'spent_today', coalesce((select sum(j.cost_usd) from public.writer_jobs j
      where j.writer = p_writer and j.started_at >= (now() at time zone 'utc')::date), 0),
    'jobs', coalesce((select jsonb_agg(to_jsonb(j) - 'writer' order by j.created_at desc)
      from (select * from public.writer_jobs where writer = p_writer order by created_at desc
        limit greatest(1, least(coalesce(p_limit, 50), 200))) j), '[]'::jsonb));
end $$;

/**
 * An admin asks a writer to write a target again, with an optional note for that job alone.
 * Answers the job; a target already queued or running keeps its job, its note replaced while it
 * is still queued.
 */
create function public.request_writer_job(p_writer text, p_target text, p_note text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  job uuid;
begin
  if not public.has_role('admin') then raise exception 'only an admin may ask a writer' using errcode = '42501'; end if;
  if p_writer <> 'today' then raise exception 'no such writer' using errcode = '22023'; end if;
  if p_target !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'a date, YYYY-MM-DD' using errcode = '22023'; end if;
  update public.writer_jobs set note = btrim(coalesce(p_note, '')), reason = 'request', requested_by = auth.uid()
    where writer = p_writer and target = p_target and status = 'queued'
    returning id into job;
  if job is not null then return job; end if;
  select id into job from public.writer_jobs where writer = p_writer and target = p_target and status = 'running';
  if job is not null then return job; end if;
  insert into public.writer_jobs (writer, target, reason, note, requested_by)
    values (p_writer, p_target, 'request', btrim(coalesce(p_note, '')), auth.uid())
    returning id into job;
  return job;
end $$;

/** An admin cancels a job still queued. */
create function public.cancel_writer_job(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may cancel a writer''s job' using errcode = '42501'; end if;
  update public.writer_jobs set status = 'cancelled', finished_at = now() where id = p_id and status = 'queued';
end $$;

/** An admin sets how a writer runs. */
create function public.save_writer_settings(p_writer text, p_enabled boolean, p_ahead integer, p_daily_dollars numeric)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then raise exception 'only an admin may set a writer' using errcode = '42501'; end if;
  if p_writer <> 'today' then raise exception 'no such writer' using errcode = '22023'; end if;
  insert into public.writer_settings as s (writer, enabled, ahead, daily_dollars, updated_at)
    values (p_writer, p_enabled, p_ahead, p_daily_dollars, now())
  on conflict (writer) do update set enabled = excluded.enabled, ahead = excluded.ahead,
    daily_dollars = excluded.daily_dollars, updated_at = now();
end $$;

/**
 * The ai service claims the oldest queued job, or none: marked running and started, so no other
 * claim takes it. Service only.
 */
create function public.claim_writer_job() returns public.writer_jobs
language plpgsql security definer set search_path = '' as $$
declare
  job public.writer_jobs;
begin
  select * into job from public.writer_jobs where status = 'queued'
    order by (reason = 'request') desc, created_at
    for update skip locked limit 1;
  if job.id is null then return null; end if;
  update public.writer_jobs set status = 'running', started_at = now() where id = job.id returning * into job;
  return job;
end $$;

revoke all on function public.writer_overview(text, integer), public.request_writer_job(text, text, text),
  public.cancel_writer_job(uuid), public.save_writer_settings(text, boolean, integer, numeric),
  public.claim_writer_job()
  from public, anon, authenticated;
grant execute on function public.writer_overview(text, integer), public.request_writer_job(text, text, text),
  public.cancel_writer_job(uuid), public.save_writer_settings(text, boolean, integer, numeric)
  to authenticated, service_role;
grant execute on function public.claim_writer_job() to service_role;
