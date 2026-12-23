-- The site makes a track's preview when a link asks for it, so none is kept: the column that named one,
-- what cleared it, and the bucket's leave to hold a video all go.

drop trigger music_tracks_preview_outdated on public.music_tracks;
drop function public.music_preview_outdated();
alter table public.music_tracks drop column preview_path;

do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Storage is not running here; the music bucket is left as it is.';
    return;
  end if;
  update storage.buckets set allowed_mime_types = array_remove(allowed_mime_types, 'video/mp4')
  where id = 'music' and 'video/mp4' = any (allowed_mime_types);
end $$;
