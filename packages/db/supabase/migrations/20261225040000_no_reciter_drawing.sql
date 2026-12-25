-- A reciter's picture is built on the dashboard from parts kept in the code (docs/Features/quran-data.md),
-- and no image model draws one. So the way to ask for a drawing goes, with the job that drew it and
-- what the queue did for that job. The pictures drawn before stay in quran_reciter_pictures, to be
-- worn or removed.
drop function public.request_quran_reciter_picture(text, text);

-- The jobs of that kind go with it: none can run, and the kind is no longer one a job may have.
delete from public.music_jobs where kind = 'reciter';
alter table public.music_jobs drop constraint music_jobs_reciter_check;
alter table public.music_jobs drop column reciter;
alter table public.music_jobs drop constraint music_jobs_kind_check;
alter table public.music_jobs add constraint music_jobs_kind_check
  check (kind in ('read', 'score', 'take', 'cover', 'sound', 'sample', 'hear'));
comment on table public.quran_reciter_pictures is
  'Pictures the ai service once drew for a reciter, the one worn named by quran_reciters.picture_path. None is added now.';

-- Hands out a job for a track or a sound, as before a reciter's picture was one.
CREATE OR REPLACE FUNCTION public.claim_music_job(p_dollars numeric, p_width integer DEFAULT 2, p_stale_minutes integer DEFAULT 20)
 RETURNS music_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  state jsonb;
  job public.music_jobs;
begin
  perform pg_advisory_xact_lock(hashtext('claim_music_job'));
  update public.music_jobs set status = 'failed', finished_at = now(), detail = 'Interrupted: the service stopped while it ran.'
    where status = 'running' and started_at < now() - make_interval(mins => greatest(p_stale_minutes, 1));
  state := public.music_studio_state();
  select j.* into job from public.music_jobs j
    where j.status = 'queued' and coalesce(j.track_id, j.sound_id) is not null
      and (j.kind in ('take', 'sample', 'hear') or (state->>'dollars')::numeric + p_dollars <= (state->>'monthly_dollars')::numeric)
      and (j.kind not in ('score', 'take') or not exists (select 1 from public.music_jobs r
        where r.track_id = j.track_id and r.status = 'running' and r.kind in ('read', 'score')))
      and (j.kind not in ('sound', 'sample') or not exists (select 1 from public.music_jobs r
        where r.sound_id = j.sound_id and r.status = 'running' and r.kind in ('sound', 'hear')))
      and (j.kind not in ('take', 'sample')
        or (select count(*) from public.music_jobs r where r.status = 'running' and r.kind in ('take', 'sample')) < p_width)
    order by j.created_at, j.id for update of j skip locked limit 1;
  if job.id is null then return null; end if;
  update public.music_jobs set status = 'running', started_at = now(), detail = '',
      cost_usd = case when kind in ('take', 'sample', 'hear') then 0 else p_dollars end,
      -- As long as the studio's sampleOf makes one.
      seconds = case when kind = 'sample' then 30 when kind = 'take' then (select public.music_score_seconds(p.score)
        from public.music_pieces p where p.track_id = job.track_id) else 0 end
    where id = job.id returning * into job;
  if job.kind in ('score', 'take') then perform public.vary_music_piece(job.track_id); end if;
  return job;
end $function$;

-- Keeps what a job made, for a track or a sound.
CREATE OR REPLACE FUNCTION public.finish_music_job(p_id uuid, p_status text, p_detail text, p_seconds numeric DEFAULT 0, p_cost numeric DEFAULT 0, p_made jsonb DEFAULT NULL::jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  job public.music_jobs;
  live boolean;
begin
  if p_status not in ('done', 'failed') then raise exception 'a job finishes done or failed'; end if;
  select * into job from public.music_jobs where id = p_id for update;
  if job.id is null then return false; end if;
  update public.music_jobs set seconds = greatest(coalesce(p_seconds, 0), 0), cost_usd = greatest(coalesce(p_cost, 0), 0) where id = p_id;
  if job.status <> 'running' then return false; end if;
  update public.music_jobs set status = p_status, detail = left(coalesce(p_detail, ''), 4000), finished_at = now() where id = p_id;
  if p_status = 'failed' or p_made is null then return true; end if;
  -- Removed while it ran: what it used is counted, and what it made has nowhere to go.
  if coalesce(job.track_id, job.sound_id) is null then return false; end if;
  select published into live from public.music_tracks where id = job.track_id;
  case job.kind
  when 'read' then
    update public.music_tracks t set title = p_made->>'title', slug = public.music_free_slug('music_tracks', p_made->>'slug')
      from public.music_pieces p where p.track_id = t.id and t.id = job.track_id and t.title = p.titled and not t.published;
    update public.music_pieces set titled = null,
      brief = p_made->>'brief', sung = coalesce(sung, (p_made->>'sung')::boolean),
      passage_from = coalesce(passage_from, p_made->>'from'), passage_to = coalesce(passage_to, p_made->>'to')
      where track_id = job.track_id;
    insert into public.music_jobs (track_id, kind, note, requested_by) values (job.track_id, 'score', job.note, job.requested_by);
  when 'score' then
    -- Asked for a voice, or for none, a score settles whether the piece is sung.
    -- Words a person gave go by what it sings, or those of an earlier draft would be sung again.
    update public.music_pieces set score = p_made, sung = public.music_score_sung(p_made),
      words = case when words = '' then '' else public.music_score_words(p_made) end where track_id = job.track_id;
    -- Words a person changed were in the score this one was written from; it brings its own.
    update public.music_tracks set lyrics = '' where id = job.track_id and not published;
  when 'sound' then
    update public.music_sounds set
      description = p_made->>'description',
      wanted = array(select jsonb_array_elements_text(p_made->'wanted')),
      refused = array(select jsonb_array_elements_text(p_made->'refused')),
      tempo_low = (p_made->>'tempo_low')::integer, tempo_high = (p_made->>'tempo_high')::integer,
      look = p_made->>'look'
    where id = job.sound_id;
    insert into public.music_jobs (sound_id, kind, note, requested_by)
      select job.sound_id, 'sample', job.note, job.requested_by from generate_series(1, job.takes);
  when 'sample', 'hear' then
    -- What a person brings is what the sound should be, so it is kept without being asked about.
    insert into public.music_samples (id, sound_id, added, kept, note, styles, plan, model, song_id, audio_path, seconds, peaks)
      values ((p_made->>'id')::uuid, job.sound_id, job.kind = 'hear', job.kind = 'hear',
        job.note, array(select jsonb_array_elements_text(p_made->'styles')), p_made->'plan', p_made->>'model', p_made->>'song_id',
        p_made->>'audio_path', (p_made->>'seconds')::numeric,
        array(select x::smallint from jsonb_array_elements_text(coalesce(p_made->'peaks', '[]')) x));
    if job.kind = 'hear' then
      insert into public.music_jobs (sound_id, kind, takes, requested_by) values (job.sound_id, 'sound', 2, job.requested_by)
        on conflict (sound_id) where kind = 'sound' and status = 'queued' do nothing;
    end if;
  when 'cover' then
    insert into public.music_covers (track_id, note, subject, model, path)
      values (job.track_id, job.note, p_made->>'subject', p_made->>'model', p_made->>'path');
    if not live then update public.music_tracks set cover_path = p_made->>'path' where id = job.track_id; end if;
  else
    insert into public.music_takes (id, track_id, from_take, note, plan, score, model, song_id, audio_path, seconds, peaks)
      values ((p_made->>'id')::uuid, job.track_id, job.take_id, job.note, p_made->'plan', p_made->'score',
        p_made->>'model', p_made->>'song_id', p_made->>'audio_path', (p_made->>'seconds')::numeric,
        array(select x::smallint from jsonb_array_elements_text(coalesce(p_made->'peaks', '[]')) x));
    if not live then update public.music_pieces set take_id = (p_made->>'id')::uuid,
      sung = public.music_score_sung(p_made->'score') where track_id = job.track_id; end if;
  end case;
  return true;
end $function$;
