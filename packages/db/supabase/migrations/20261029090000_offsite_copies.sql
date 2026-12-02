-- The copy to R2 records itself, as the dump does (the October 29 audit). /health/jobs saw the
-- dump's age alone, so an offsite task that stopped running left the monitor green while the copies
-- in R2 aged and the dumps on the server were deleted after three days. `ws-offsite`
-- (deployment/coolify/scheduled/offsite.sh) stamps the dump it found in R2 at its size through
-- `record_offsite_copy`, with the service key, and `job_health()` gains `offsite`: the newest copy's
-- time, nothing else.
alter table public.backup_runs add column copied_at timestamptz;
comment on column public.backup_runs.copied_at is 'When ws-offsite found this dump in R2 at its size.';

create or replace function public.record_offsite_copy(p_name text, p_bytes bigint) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  update public.backup_runs set copied_at = now() where name = p_name and bytes = p_bytes;
  if not found then
    raise exception 'no dump % of % bytes is recorded', p_name, p_bytes;
  end if;
end $$;
revoke all on function public.record_offsite_copy(text, bigint) from public, anon, authenticated;
grant execute on function public.record_offsite_copy(text, bigint) to service_role;

create or replace function public.job_health() returns jsonb
  language sql stable security definer set search_path = '' as $$
  with notify_ok as (
    select r.started_at from public.notification_runs r
    where r.ok order by r.started_at desc limit 1
  )
  select jsonb_build_object(
    'now', now(),
    'notify', jsonb_build_object(
      'seen_at', (select w.seen_at from public.notification_worker w where w.id = 'notify'),
      'failed_in_a_row', (select count(*) from public.notification_runs r
        where not r.ok and r.started_at > coalesce((select started_at from notify_ok), '-infinity')),
      'last_failed_at', (select r.finished_at from public.notification_runs r
        where not r.ok order by r.started_at desc limit 1)),
    'index', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok,
        'documents_only', not r.ok and r.documents_failed > 0
          and r.documents_failed = jsonb_array_length(r.detail))
      from public.ai_runs r
      where r.finished_at is not null and coalesce(r.error, '') not like 'interrupted:%'
      order by r.finished_at desc limit 1),
    'suggest', (select jsonb_build_object('finished_at', r.finished_at, 'ok', r.ok)
      from public.quran_suggestion_runs r
      order by r.finished_at desc limit 1),
    'backup', (select jsonb_build_object('finished_at', b.finished_at, 'bytes', b.bytes)
      from public.backup_runs b
      order by b.finished_at desc limit 1),
    'offsite', jsonb_build_object('copied_at', (select max(b.copied_at) from public.backup_runs b)))
$$;
