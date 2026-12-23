-- Who sings a track is said as it is asked for: a woman, a man or both. Left empty, the score
-- settles it. Once there is a score, its own `voice` says who sings.

alter table public.music_pieces add column voice text check (voice in ('female', 'male', 'both'));
comment on column public.music_pieces.voice is 'Who a person asked to sing it; null leaves it to the score, whose own voice stands once it is written.';

drop function public.start_music_track(text, text, text, uuid, uuid, text, text, boolean, boolean, text, integer);

/**
 * A track asked for in a line: the track, unpublished and the team's own, and how it is made. What
 * the person chose or the line plainly says (its title, a sound, verses, sung or not and by whom, the
 * words, its length) is kept; the rest is left for the line to be read, after which its score is
 * asked for, and waits to be read.
 */
create function public.start_music_track(p_said text, p_title text, p_slug text, p_artist uuid, p_sound uuid default null,
  p_from text default null, p_to text default null, p_sung boolean default null,
  p_named boolean default false, p_words text default '', p_seconds integer default null, p_voice text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  track uuid;
begin
  track := public.save_music_track(null, jsonb_build_object('title', p_title, 'slug', p_slug,
    'artists', jsonb_build_array(p_artist), 'rights', 'original'));
  insert into public.music_pieces (track_id, said, titled, sound_id, passage_from, passage_to, sung, words, seconds, voice, created_by)
    values (track, btrim(p_said), case when p_named then null else btrim(p_title) end, p_sound, p_from, coalesce(p_to, p_from),
      p_sung, btrim(p_words), p_seconds, p_voice, auth.uid());
  insert into public.music_jobs (track_id, kind, requested_by) values (track, 'read', auth.uid());
  return track;
end $$;

/**
 * How a track is made, changed: its sound, whose sample is given again where the sound changes,
 * verses, whether it is sung, by whom and what, length, score, or chosen take.
 */
create or replace function public.save_music_piece(p_track uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  next_sound uuid;
begin
  perform public.music_patch_check(p_patch, array['sound_id', 'passage_from', 'passage_to', 'sung', 'voice', 'words', 'seconds', 'score', 'take_id']);
  select case when p_patch ? 'sound_id' then (p_patch->>'sound_id')::uuid else sound_id end into next_sound
    from public.music_pieces where track_id = p_track for update;
  if not found then raise exception 'the studio did not make this track'; end if;
  if p_patch ? 'take_id' and not exists (select 1 from public.music_takes
    where id = (p_patch->>'take_id')::uuid and track_id = p_track) then
    raise exception 'no such take';
  end if;
  update public.music_pieces set
    sample_id = case when next_sound is distinct from sound_id then null else sample_id end,
    sound_id = next_sound,
    passage_from = case when p_patch ? 'passage_from' then nullif(p_patch->>'passage_from', '') else passage_from end,
    passage_to = case when p_patch ? 'passage_to' then nullif(p_patch->>'passage_to', '') else passage_to end,
    sung = coalesce((p_patch->>'sung')::boolean, sung),
    voice = case when p_patch ? 'voice' then p_patch->>'voice' else voice end,
    words = coalesce(btrim(p_patch->>'words'), words),
    seconds = case when p_patch ? 'seconds' then (p_patch->>'seconds')::integer else seconds end,
    score = case when p_patch ? 'score' then p_patch->'score' else score end,
    take_id = coalesce((p_patch->>'take_id')::uuid, take_id)
  where track_id = p_track;
end $$;

revoke all on function public.start_music_track(text, text, text, uuid, uuid, text, text, boolean, boolean, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.start_music_track(text, text, text, uuid, uuid, text, text, boolean, boolean, text, integer, text)
  to authenticated, service_role;
