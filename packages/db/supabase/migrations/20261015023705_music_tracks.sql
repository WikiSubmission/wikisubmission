-- Music calls what it plays a track, as the site does: the tables, their columns, constraints,
-- indexes, triggers and policies, and the functions that write them take the word. The files'
-- folder in the bucket moves from `songs/` to `tracks/` as content, in production, so the path
-- checks are dropped here and come back for `tracks/` once the files have moved.

alter table public.music_songs rename to music_tracks;
alter table public.music_song_artists rename to music_track_artists;
alter table public.music_track_artists rename column song_id to track_id;
alter table public.music_favorites rename column song_id to track_id;

alter table public.music_tracks drop constraint music_songs_audio_path_check;
alter table public.music_tracks drop constraint music_songs_cover_path_check;

-- Every constraint, index and trigger named for a song is named for a track.
do $$
declare
  r record;
begin
  for r in
    select c.conrelid::regclass as rel, c.conname as name from pg_constraint c
    where c.conrelid in ('public.music_tracks'::regclass, 'public.music_track_artists'::regclass,
      'public.music_favorites'::regclass) and c.conname like '%song%'
  loop
    execute format('alter table %s rename constraint %I to %I', r.rel, r.name,
      replace(r.name, 'song', 'track'));
  end loop;
  for r in
    select i.indexrelid::regclass::text as name from pg_index i
    where i.indrelid in ('public.music_tracks'::regclass, 'public.music_track_artists'::regclass,
      'public.music_favorites'::regclass) and i.indexrelid::regclass::text like '%song%'
      and not exists (select 1 from pg_constraint c where c.conindid = i.indexrelid)
  loop
    execute format('alter index %s rename to %I', r.name,
      replace(replace(r.name, 'public.', ''), 'song', 'track'));
  end loop;
  for r in
    select t.tgrelid::regclass as rel, t.tgname as name from pg_trigger t
    where not t.tgisinternal and t.tgname like '%song%'
      and t.tgrelid in ('public.music_tracks'::regclass, 'public.music_track_artists'::regclass)
  loop
    execute format('alter trigger %I on %s rename to %I', r.name, r.rel,
      replace(r.name, 'song', 'track'));
  end loop;
end
$$;

alter policy "Published songs are public to read" on public.music_tracks
  rename to "Published tracks are public to read";
alter policy "Contributors read every song" on public.music_tracks
  rename to "Contributors read every track";
alter policy "Credits on published songs are public to read" on public.music_track_artists
  rename to "Credits on published tracks are public to read";
alter policy "Members read their own favorite songs" on public.music_favorites
  rename to "Members read their own favorite tracks";

comment on table public.music_tracks is
  'Tracks shared on WikiSubmission, the file at music/<audio_path>. Content: rows live in production; readers hear the published ones.';
comment on table public.music_favorites is
  'The tracks each account marked as a favorite. Private runtime data.';

-- A genre's page is /music/<slug>, beside /music/artist, /music/track and /music/favorites.
alter table public.music_genres drop constraint music_genres_slug_check;
alter table public.music_genres add constraint music_genres_slug_check
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('artist', 'track', 'favorites'));

create or replace function public.music_free_slug(p_table text, p_slug text)
  returns text
  language plpgsql stable security definer
  set search_path = ''
  as $$
declare
  candidate text := p_slug;
  n integer := 1;
  taken boolean;
begin
  if p_table not in ('music_artists', 'music_genres', 'music_tracks') then
    raise exception 'no such table: %', p_table;
  end if;
  loop
    execute format('select exists (select 1 from public.%I where slug = $1)', p_table)
      into taken using candidate;
    exit when not taken
      and not (p_table = 'music_genres' and candidate in ('artist', 'track', 'favorites'));
    n := n + 1;
    candidate := p_slug || '-' || n;
  end loop;
  return candidate;
end
$$;

create or replace function public.remove_music_artist(p_id uuid)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if exists (select 1 from public.music_track_artists c where c.artist_id = p_id) then
    raise exception 'an artist with tracks stays';
  end if;
  delete from public.music_artists where id = p_id;
end
$$;

drop function public.save_music_song(uuid, jsonb);
drop function public.remove_music_song(uuid);
drop function public.set_music_favorite(uuid, boolean);

/*
 * A track added (no id: its title, slug and its artists, in order) or changed. `artists` replaces
 * who it is by, in the order given; a track is always by someone. A featured track is published,
 * and a published one needs its file, its length and its rights, a permission or a license named
 * in the note; each is refused in words the dashboard reads. Returns the track's id.
 */
create function public.save_music_track(p_id uuid, p_patch jsonb)
  returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  saved uuid := p_id;
  track public.music_tracks;
  credited uuid[];
begin
  perform public.music_patch_check(p_patch, array[
    'title', 'slug', 'artists', 'genre_id', 'released', 'lyrics', 'audio_path', 'duration',
    'cover_path', 'rights', 'rights_note', 'published', 'featured'
  ]);
  if p_patch ? 'artists' then
    if jsonb_typeof(p_patch -> 'artists') <> 'array' then raise exception 'artists is a list'; end if;
    select coalesce(array_agg(value::uuid order by n), '{}') into credited
    from jsonb_array_elements_text(p_patch -> 'artists') with ordinality as a(value, n);
    if cardinality(credited) = 0 then raise exception 'a track is by someone'; end if;
    if cardinality(credited) <> (select count(distinct c) from unnest(credited) c) then
      raise exception 'an artist is credited once';
    end if;
  elsif p_id is null then
    raise exception 'a track is by someone';
  end if;
  if p_id is null then
    insert into public.music_tracks (slug, title)
    values (public.music_free_slug('music_tracks', p_patch ->> 'slug'), btrim(p_patch ->> 'title'))
    returning id into saved;
  elsif p_patch ? 'slug' then
    raise exception 'a track keeps its address';
  end if;
  update public.music_tracks s set
    title = case when p_patch ? 'title' then btrim(p_patch ->> 'title') else s.title end,
    genre_id = case when p_patch ? 'genre_id' then (nullif(p_patch ->> 'genre_id', ''))::uuid
      else s.genre_id end,
    released = case when p_patch ? 'released' then (nullif(p_patch ->> 'released', ''))::date
      else s.released end,
    lyrics = case when p_patch ? 'lyrics' then btrim(p_patch ->> 'lyrics') else s.lyrics end,
    audio_path = case when p_patch ? 'audio_path' then nullif(p_patch ->> 'audio_path', '')
      else s.audio_path end,
    duration = case when p_patch ? 'duration' then (p_patch ->> 'duration')::integer else s.duration end,
    cover_path = case when p_patch ? 'cover_path' then nullif(p_patch ->> 'cover_path', '')
      else s.cover_path end,
    rights = case when p_patch ? 'rights' then nullif(p_patch ->> 'rights', '') else s.rights end,
    rights_note = case when p_patch ? 'rights_note' then btrim(p_patch ->> 'rights_note')
      else s.rights_note end
  where s.id = saved
  returning * into track;
  if track.id is null then raise exception 'no such track' using errcode = 'P0002'; end if;
  if credited is not null then
    delete from public.music_track_artists where track_id = saved;
    insert into public.music_track_artists (track_id, artist_id, position)
    select saved, c, n - 1 from unnest(credited) with ordinality as u(c, n);
  end if;
  -- What a published track needs, checked as it is published and on every change after.
  if coalesce((p_patch ->> 'published')::boolean, track.published) then
    if track.audio_path is null or track.duration is null then
      raise exception 'a track is published once its file is in';
    end if;
    if track.rights is null then raise exception 'a track is published once its rights are said'; end if;
    if track.rights in ('permission', 'licensed') and btrim(track.rights_note) = '' then
      raise exception 'a permission or a license is named in the note';
    end if;
  elsif coalesce((p_patch ->> 'featured')::boolean, false) then
    raise exception 'a track is featured once it is published';
  end if;
  if p_patch ? 'published' or p_patch ? 'featured' then
    update public.music_tracks set
      published = coalesce((p_patch ->> 'published')::boolean, published),
      -- A track taken down is no longer featured.
      featured = case
        when not coalesce((p_patch ->> 'published')::boolean, published) then false
        else coalesce((p_patch ->> 'featured')::boolean, featured) end
    where id = saved;
  end if;
  return saved;
end
$$;

/** A track removed. Its files are removed from the bucket by the caller. */
create function public.remove_music_track(p_id uuid)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  delete from public.music_tracks where id = p_id;
end
$$;

/** A track marked a favorite of the one signed in, or no longer. */
create or replace function public.set_music_favorite(p_track uuid, p_on boolean)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to keep favorites.' using errcode = '42501';
  end if;
  if p_on then
    if not exists (select 1 from public.music_tracks where id = p_track and published) then
      raise exception 'no such track' using errcode = 'P0002';
    end if;
    insert into public.music_favorites (user_id, track_id) values (auth.uid(), p_track)
    on conflict do nothing;
  else
    delete from public.music_favorites where user_id = auth.uid() and track_id = p_track;
  end if;
end
$$;

revoke all on function public.save_music_track(uuid, jsonb) from public, anon;
revoke all on function public.remove_music_track(uuid) from public, anon;
revoke all on function public.set_music_favorite(uuid, boolean) from public, anon;
grant execute on function public.save_music_track(uuid, jsonb), public.remove_music_track(uuid),
  public.set_music_favorite(uuid, boolean) to authenticated;
