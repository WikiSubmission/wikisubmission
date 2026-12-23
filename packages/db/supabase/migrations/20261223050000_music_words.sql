-- The words a person gave a track stayed as first given when a draft was changed in words, so the next
-- draft was held to lyrics already replaced. They now go by the score as it is written.

/** What a score sings, a blank line between its sections; empty where that is longer than a track may be given. */
create function public.music_score_words(s jsonb) returns text language sql immutable set search_path = '' as $$
  select case when char_length(w) > 4000 then '' else w end from (
    select coalesce(string_agg(part, E'\n\n' order by at), '') w from (
      select e.at, (select string_agg(l.line, E'\n' order by l.at) from jsonb_array_elements_text(e.section->'words') with ordinality l(line, at)) part
      from jsonb_array_elements(s->'sections') with ordinality e(section, at)
    ) parts where part is not null
  ) whole
$$;
revoke all on function public.music_score_words(jsonb) from public, anon, authenticated;
grant execute on function public.music_score_words(jsonb) to service_role;

/**
 * A job ended, with what it used and what it made (`p_made`), in one transaction. As before, but a
 * score brings the words its piece is held to.
 */
create or replace function public.finish_music_job(p_id uuid, p_status text, p_detail text, p_seconds numeric default 0, p_cost numeric default 0, p_made jsonb default null)
returns boolean language plpgsql security definer set search_path = '' as $$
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
end $$;

-- Drafts and takes there are now, where no other lyrics wait to be sung.
update public.music_pieces p set words = public.music_score_words(p.score)
  from public.music_tracks t
  where t.id = p.track_id and p.words <> '' and p.score is not null and (t.lyrics = '' or t.published)
    and not exists (select 1 from public.music_jobs j where j.track_id = p.track_id and j.kind = 'score' and j.status in ('queued', 'running'));
