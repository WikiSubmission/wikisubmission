-- A track's files are at `tracks/<id>/<file>` in the music bucket, now that they have moved there:
-- its recording, and its own cover where it has one.
alter table public.music_tracks add constraint music_tracks_audio_path_check
  check (audio_path ~ '^tracks/[0-9a-f-]+/[A-Za-z0-9._-]+$');
alter table public.music_tracks add constraint music_tracks_cover_path_check
  check (cover_path ~ '^tracks/[0-9a-f-]+/[A-Za-z0-9._-]+$');
