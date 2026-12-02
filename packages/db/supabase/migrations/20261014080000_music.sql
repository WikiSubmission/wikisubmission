-- Music: songs shared by the community, each by one artist and filed under at most one genre, its
-- recording in the public `music` bucket. A song is heard once it is published, which needs its
-- file, its length and why it may be shared. Artists and genres are names readers browse by.
-- Content: rows live in production, written by contributors through the functions below.

create table public.music_artists (
  id uuid primary key default public.uuid7(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  about text not null default '' check (char_length(about) <= 2000),
  -- `artists/<id>/<file>` in the bucket, or none, when the artist's initial stands in.
  image_path text check (image_path ~ '^artists/[0-9a-f-]+/[A-Za-z0-9._-]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.music_genres (
  id uuid primary key default public.uuid7(),
  -- A genre's page is /music/<slug>, beside /music/artist and /music/song.
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('artist', 'song')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.music_songs (
  id uuid primary key default public.uuid7(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  artist_id uuid not null references public.music_artists (id),
  genre_id uuid references public.music_genres (id) on delete set null,
  -- The year it came out.
  year smallint check (year between 1900 and 2100),
  lyrics text not null default '' check (char_length(lyrics) <= 20000),
  -- `songs/<id>/<file>` in the bucket.
  audio_path text check (audio_path ~ '^songs/[0-9a-f-]+/[A-Za-z0-9._-]+$'),
  -- Whole seconds, read from the file as it is added.
  duration integer check (duration > 0),
  -- Why WikiSubmission may share it: the artist's own work, their permission, a license that
  -- allows it (Creative Commons among them), or no rights held at all.
  rights text check (rights in ('original', 'permission', 'licensed', 'public_domain')),
  -- Who gave the permission or which license, with a link where there is one.
  rights_note text not null default '' check (char_length(rights_note) <= 1000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not published or (audio_path is not null and duration is not null and rights is not null))
);

create index music_songs_artist_idx on public.music_songs (artist_id);
create index music_songs_genre_idx on public.music_songs (genre_id);
create index music_songs_published_idx on public.music_songs (published, year desc nulls last);

comment on table public.music_songs is
  'Songs shared on WikiSubmission, the file at music/<audio_path>. Content: rows live in production; readers hear the published ones.';

alter table public.music_artists enable row level security;
alter table public.music_genres enable row level security;
alter table public.music_songs enable row level security;

-- Artists and genres are names, read by everyone; a page shows those with a published song.
create policy "Artists are public to read" on public.music_artists
  for select to anon, authenticated using (true);
create policy "Genres are public to read" on public.music_genres
  for select to anon, authenticated using (true);
-- A guest may not call has_role, so the published songs and a contributor's whole list are two
-- policies.
create policy "Published songs are public to read" on public.music_songs
  for select to anon, authenticated using (published);
create policy "Contributors read every song" on public.music_songs
  for select to authenticated using ((select public.has_role('contributor')));

grant select on table public.music_artists, public.music_genres, public.music_songs
  to anon, authenticated, drift_reader;
grant all on table public.music_artists, public.music_genres, public.music_songs to service_role;

create trigger music_artists_touch before update on public.music_artists
  for each row execute function public.touch_updated_at();
create trigger music_genres_touch before update on public.music_genres
  for each row execute function public.touch_updated_at();
create trigger music_songs_touch before update on public.music_songs
  for each row execute function public.touch_updated_at();
create trigger music_artists_record_changes after insert or delete or update on public.music_artists
  for each row execute function public.record_content_change();
create trigger music_genres_record_changes after insert or delete or update on public.music_genres
  for each row execute function public.record_content_change();
create trigger music_songs_record_changes after insert or delete or update on public.music_songs
  for each row execute function public.record_content_change();
create trigger music_artists_refuse_truncate before truncate on public.music_artists
  for each statement execute function public.refuse_content_truncate();
create trigger music_genres_refuse_truncate before truncate on public.music_genres
  for each statement execute function public.refuse_content_truncate();
create trigger music_songs_refuse_truncate before truncate on public.music_songs
  for each statement execute function public.refuse_content_truncate();

/*
 * A slug no row of the table holds yet: the one asked for, or it with -2, -3 and on. Addresses are
 * made once, as a record is added, and kept through a rename so links to it hold.
 */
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
  if p_table not in ('music_artists', 'music_genres', 'music_songs') then
    raise exception 'no such table: %', p_table;
  end if;
  loop
    execute format('select exists (select 1 from public.%I where slug = $1)', p_table)
      into taken using candidate;
    exit when not taken and not (p_table = 'music_genres' and candidate in ('artist', 'song'));
    n := n + 1;
    candidate := p_slug || '-' || n;
  end loop;
  return candidate;
end
$$;

revoke all on function public.music_free_slug(text, text) from public, anon, authenticated;

/** Refuses anyone below a contributor, and a patch with a field the record does not take. */
create or replace function public.music_patch_check(p_patch jsonb, p_fields text[])
  returns void
  language plpgsql stable security definer
  set search_path = ''
  as $$
declare
  k text;
begin
  if not public.has_role('contributor') then
    raise exception 'not yours to change' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'the patch is an object';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not k = any (p_fields) then raise exception 'no such field: %', k; end if;
  end loop;
end
$$;

revoke all on function public.music_patch_check(jsonb, text[]) from public, anon, authenticated;

/*
 * An artist added (no id: the patch names them, and its slug is made free) or changed. Returns
 * the artist's id.
 */
create or replace function public.save_music_artist(p_id uuid, p_patch jsonb)
  returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  saved uuid := p_id;
begin
  perform public.music_patch_check(p_patch, array['name', 'slug', 'about', 'image_path']);
  if p_id is null then
    insert into public.music_artists (slug, name)
    values (public.music_free_slug('music_artists', p_patch ->> 'slug'), btrim(p_patch ->> 'name'))
    returning id into saved;
  elsif p_patch ? 'slug' then
    raise exception 'an artist keeps its address';
  end if;
  update public.music_artists a set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else a.name end,
    about = case when p_patch ? 'about' then btrim(p_patch ->> 'about') else a.about end,
    image_path = case when p_patch ? 'image_path' then nullif(p_patch ->> 'image_path', '')
      else a.image_path end
  where a.id = saved;
  if not found then raise exception 'no such artist' using errcode = 'P0002'; end if;
  return saved;
end
$$;

/** A genre added or changed, as an artist is. Returns its id. */
create or replace function public.save_music_genre(p_id uuid, p_patch jsonb)
  returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  saved uuid := p_id;
begin
  perform public.music_patch_check(p_patch, array['name', 'slug']);
  if p_id is null then
    insert into public.music_genres (slug, name)
    values (public.music_free_slug('music_genres', p_patch ->> 'slug'), btrim(p_patch ->> 'name'))
    returning id into saved;
  elsif p_patch ? 'slug' then
    raise exception 'a genre keeps its address';
  end if;
  update public.music_genres g set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else g.name end
  where g.id = saved;
  if not found then raise exception 'no such genre' using errcode = 'P0002'; end if;
  return saved;
end
$$;

/** A genre removed; its songs keep on with none. */
create or replace function public.remove_music_genre(p_id uuid)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  delete from public.music_genres where id = p_id;
end
$$;

/** An artist removed, once no song is theirs. */
create or replace function public.remove_music_artist(p_id uuid)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if exists (select 1 from public.music_songs s where s.artist_id = p_id) then
    raise exception 'an artist with songs stays';
  end if;
  delete from public.music_artists where id = p_id;
end
$$;

/*
 * A song added (no id: its title, slug and artist) or changed. A published song needs its file,
 * its length and its rights, a permission or a license named in the note; publishing one without
 * them, or taking one away after, is refused in words the dashboard reads. Returns the song's id.
 */
create or replace function public.save_music_song(p_id uuid, p_patch jsonb)
  returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  saved uuid := p_id;
  song public.music_songs;
begin
  perform public.music_patch_check(p_patch, array[
    'title', 'slug', 'artist_id', 'genre_id', 'year', 'lyrics', 'audio_path', 'duration',
    'rights', 'rights_note', 'published'
  ]);
  if p_id is null then
    insert into public.music_songs (slug, title, artist_id)
    values (
      public.music_free_slug('music_songs', p_patch ->> 'slug'),
      btrim(p_patch ->> 'title'),
      (p_patch ->> 'artist_id')::uuid
    )
    returning id into saved;
  elsif p_patch ? 'slug' then
    raise exception 'a song keeps its address';
  end if;
  update public.music_songs s set
    title = case when p_patch ? 'title' then btrim(p_patch ->> 'title') else s.title end,
    artist_id = case when p_patch ? 'artist_id' then (p_patch ->> 'artist_id')::uuid else s.artist_id end,
    genre_id = case when p_patch ? 'genre_id' then (nullif(p_patch ->> 'genre_id', ''))::uuid
      else s.genre_id end,
    year = case when p_patch ? 'year' then (nullif(p_patch ->> 'year', ''))::smallint else s.year end,
    lyrics = case when p_patch ? 'lyrics' then btrim(p_patch ->> 'lyrics') else s.lyrics end,
    audio_path = case when p_patch ? 'audio_path' then nullif(p_patch ->> 'audio_path', '')
      else s.audio_path end,
    duration = case when p_patch ? 'duration' then (p_patch ->> 'duration')::integer else s.duration end,
    rights = case when p_patch ? 'rights' then nullif(p_patch ->> 'rights', '') else s.rights end,
    rights_note = case when p_patch ? 'rights_note' then btrim(p_patch ->> 'rights_note')
      else s.rights_note end
  where s.id = saved
  returning * into song;
  if song.id is null then raise exception 'no such song' using errcode = 'P0002'; end if;
  -- What a published song needs, checked as it is published and on every change after.
  if coalesce((p_patch ->> 'published')::boolean, song.published) then
    if song.audio_path is null or song.duration is null then
      raise exception 'a song is published once its file is in';
    end if;
    if song.rights is null then raise exception 'a song is published once its rights are said'; end if;
    if song.rights in ('permission', 'licensed') and btrim(song.rights_note) = '' then
      raise exception 'a permission or a license is named in the note';
    end if;
  end if;
  if p_patch ? 'published' then
    update public.music_songs set published = (p_patch ->> 'published')::boolean where id = saved;
  end if;
  return saved;
end
$$;

/** A song removed. Its file is removed from the bucket by the caller. */
create or replace function public.remove_music_song(p_id uuid)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  delete from public.music_songs where id = p_id;
end
$$;

revoke all on function public.save_music_artist(uuid, jsonb) from public, anon;
revoke all on function public.save_music_genre(uuid, jsonb) from public, anon;
revoke all on function public.remove_music_genre(uuid) from public, anon;
revoke all on function public.remove_music_artist(uuid) from public, anon;
revoke all on function public.save_music_song(uuid, jsonb) from public, anon;
revoke all on function public.remove_music_song(uuid) from public, anon;
grant execute on function public.save_music_artist(uuid, jsonb), public.save_music_genre(uuid, jsonb),
  public.remove_music_genre(uuid),
  public.remove_music_artist(uuid), public.save_music_song(uuid, jsonb),
  public.remove_music_song(uuid)
  to authenticated;

-- The bucket, where the Storage service runs: public, so a listener's player streams a song
-- straight from it, as the recitations are; contributors add, replace and remove files. A file's
-- name is new each time it is replaced, so no cache serves the one before.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Storage is not running here; the music bucket is left out.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('music', 'music', true, 52428800, array[
    'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'image/jpeg', 'image/png', 'image/webp'
  ])
  on conflict (id) do update set public = excluded.public,
    file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "Contributors read music files" on storage.objects;
  drop policy if exists "Contributors add music files" on storage.objects;
  drop policy if exists "Contributors replace music files" on storage.objects;
  drop policy if exists "Contributors remove music files" on storage.objects;
  create policy "Contributors read music files" on storage.objects
    for select to authenticated
    using (bucket_id = 'music' and (select public.has_role('contributor')));
  create policy "Contributors add music files" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'music' and (select public.has_role('contributor')));
  create policy "Contributors replace music files" on storage.objects
    for update to authenticated
    using (bucket_id = 'music' and (select public.has_role('contributor')))
    with check (bucket_id = 'music' and (select public.has_role('contributor')));
  create policy "Contributors remove music files" on storage.objects
    for delete to authenticated
    using (bucket_id = 'music' and (select public.has_role('contributor')));
end
$$;
