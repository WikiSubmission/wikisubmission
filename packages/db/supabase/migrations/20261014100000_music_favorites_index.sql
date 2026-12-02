-- A song's favorites, found by the song: removing a song clears them without a scan.
create index music_favorites_song_idx on public.music_favorites (song_id);
