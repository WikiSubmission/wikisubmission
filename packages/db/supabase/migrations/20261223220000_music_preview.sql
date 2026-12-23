-- A shared track showed a still card, since link previews play a video file and not an audio one. A track
-- can now have a small video of itself for them: its card, with the recording playing.

alter table public.music_tracks add column preview_path text
  check (preview_path ~ '^tracks/[0-9a-f-]+/[A-Za-z0-9._-]+$');

/** A preview says a track's title and plays its recording, so it goes when any of what it shows changes. */
create function public.music_preview_outdated() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.preview_path is not distinct from old.preview_path then new.preview_path := null; end if;
  return new;
end $$;
revoke all on function public.music_preview_outdated() from public, anon, authenticated;

create trigger music_tracks_preview_outdated before update on public.music_tracks
for each row when (
  (old.audio_path, old.cover_path, old.title) is distinct from (new.audio_path, new.cover_path, new.title)
) execute function public.music_preview_outdated();

do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Storage is not running here; the music bucket is left as it is.';
    return;
  end if;
  update storage.buckets set allowed_mime_types = allowed_mime_types || 'video/mp4'::text
  where id = 'music' and not 'video/mp4' = any (allowed_mime_types);
end $$;
