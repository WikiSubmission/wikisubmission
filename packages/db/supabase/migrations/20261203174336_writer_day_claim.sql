-- A writer's job saves its day only while it still holds the claim. A job that runs past the
-- stale limit is failed by the next claim and its date queued again, so a newer job may be
-- writing the same day; the old job's late save would land over it. write_quran_day now takes the
-- job and refuses unless that job is still running for the date, checked under the job row's lock
-- in the same transaction as the write, so a claim cannot fail the job between the check and the
-- write.
--
-- The job is a new argument with a default of null, which writes as before: the service deployed
-- when this lands calls without it until its own deploy, and the service role that alone may call
-- the function can write quran_days directly anyway, so the null path opens nothing.

drop function public.write_quran_day(jsonb, text, text, boolean);

/**
 * The service writes a day of the Daily reading with its cards, upserted in one call. A day a
 * person edited is kept unless `p_force`, which writes over it and clears `edited_at`. With
 * `p_job`, the day is written only while that job of the Today writer is still running for this
 * date: a job failed as left running, or one for another date, is refused (55000). Answers
 * 'written' or 'kept'.
 */
create function public.write_quran_day(p_day jsonb, p_model text, p_prompt_version text,
  p_force boolean default false, p_job uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  d date := (p_day->>'date')::date;
  edited timestamptz;
begin
  if not public.day_cards_ok(p_day->'cards') then
    raise exception 'a day is written with six to ten good cards' using errcode = '23514';
  end if;
  if p_job is not null then
    -- The row lock holds off a claim's stale update until this write commits.
    perform 1 from public.writer_jobs j
      where j.id = p_job and j.writer = 'today' and j.target = d::text and j.status = 'running'
      for update;
    if not found then
      raise exception 'the job no longer holds the day %', d using errcode = '55000';
    end if;
  end if;
  perform set_config('ws.actor', 'ai writer today', true);
  select q.edited_at into edited from public.quran_days q where q.date = d for update;
  if edited is not null and not p_force then return 'kept'; end if;
  insert into public.quran_days as q (date, kind, theme, cover_chapter, passage_from, passage_to, study, cards,
      verse_id, heading, reminder, model, prompt_version, written_at, edited_at)
    values (d, p_day->>'kind', p_day->>'theme', (p_day->>'cover_chapter')::smallint,
      p_day->>'passage_from', p_day->>'passage_to', p_day->'study', p_day->'cards', p_day->>'verse_id',
      p_day->>'heading', p_day->>'reminder', p_model, p_prompt_version, now(), null)
  on conflict (date) do update set kind = excluded.kind, theme = excluded.theme,
    cover_chapter = excluded.cover_chapter, passage_from = excluded.passage_from,
    passage_to = excluded.passage_to, study = excluded.study, cards = excluded.cards,
    verse_id = excluded.verse_id, heading = excluded.heading, reminder = excluded.reminder,
    model = excluded.model, prompt_version = excluded.prompt_version, written_at = now(), edited_at = null;
  return 'written';
end $$;

revoke all on function public.write_quran_day(jsonb, text, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.write_quran_day(jsonb, text, text, boolean, uuid) to service_role;
