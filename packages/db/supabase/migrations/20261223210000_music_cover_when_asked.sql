-- The first recording drew a cover nobody had asked for, most of them for tracks let go, and a second
-- press while a take was being recorded paid for another. A cover is now drawn only when asked for, and
-- a track records one request at a time.

create or replace function public.request_music_job(p_track uuid, p_kind text, p_note text default '', p_count integer default 1,
  p_take uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  piece public.music_pieces;
  note constant text := btrim(coalesce(p_note, ''));
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if p_count is null or p_count not between 1 and 4 then raise exception 'one to four at a time'; end if;
  if p_kind = 'cover' then
    if not exists (select 1 from public.music_tracks where id = p_track) then raise exception 'no such track'; end if;
    insert into public.music_jobs (track_id, kind, note, requested_by) values (p_track, 'cover', note, auth.uid());
    return;
  end if;
  select * into piece from public.music_pieces where track_id = p_track for update;
  if piece.track_id is null then raise exception 'the studio did not make this track'; end if;
  if p_kind = 'score' then
    if exists (select 1 from public.music_jobs where track_id = p_track and kind = 'read' and status in ('queued', 'running')) then
      raise exception 'the line is being read';
    end if;
    if piece.brief = '' then
      -- Its line was never read: the reading failed, so it is asked for again, with the note.
      insert into public.music_jobs (track_id, kind, note, requested_by) values (p_track, 'read', note, auth.uid());
      return;
    end if;
    insert into public.music_jobs (track_id, kind, note, requested_by) values (p_track, 'score', note, auth.uid())
      on conflict (track_id) where kind = 'score' and status = 'queued'
      do update set note = left(btrim(music_jobs.note || E'\n' || excluded.note, E' \n'), 2000), requested_by = excluded.requested_by;
  elsif p_kind = 'take' then
    if piece.score is null then raise exception 'the score comes first'; end if;
    if exists (select 1 from public.music_jobs where track_id = p_track and kind = 'take' and status in ('queued', 'running')) then
      raise exception 'a take is being recorded';
    end if;
    if p_take is not null and not exists (select 1 from public.music_takes
      where id = p_take and track_id = p_track and song_id is not null) then
      raise exception 'elevenlabs kept no copy of this take';
    end if;
    -- A take says what was asked to change since the one before it.
    insert into public.music_jobs (track_id, kind, take_id, note, requested_by)
      select p_track, 'take', p_take, coalesce((select j.note from public.music_jobs j
          where j.track_id = p_track and j.kind = 'score' and j.status = 'done'
            and not exists (select 1 from public.music_takes t where t.track_id = p_track and t.created_at > j.finished_at)
          order by j.finished_at desc limit 1), ''), auth.uid()
        from generate_series(1, p_count);
  else
    raise exception 'no such job';
  end if;
end $$;
