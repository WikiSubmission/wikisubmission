-- Music, grown: a song is credited to one artist or more, in order, and dated in full; it may be
-- featured, and may carry its own cover. An artist's words about them are their bio. A listener
-- signed in keeps favorite songs. Production holds no song yet, so the single artist column goes
-- without carrying a value over.

alter table public.music_artists rename column about to bio;

-- A genre's page is /music/<slug>, beside /music/artist, /music/song and /music/favorites.
alter table public.music_genres drop constraint music_genres_slug_check;
alter table public.music_genres add constraint music_genres_slug_check
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('artist', 'song', 'favorites'));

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
    exit when not taken
      and not (p_table = 'music_genres' and candidate in ('artist', 'song', 'favorites'));
    n := n + 1;
    candidate := p_slug || '-' || n;
  end loop;
  return candidate;
end
$$;

alter table public.music_songs drop column artist_id;
alter table public.music_songs drop column year;
alter table public.music_songs add column released date;
alter table public.music_songs add column featured boolean not null default false;
-- `songs/<id>/<file>` in the bucket: the song's own cover, where it has one; its first artist's
-- picture stands in where it has none.
alter table public.music_songs add column cover_path text
  check (cover_path ~ '^songs/[0-9a-f-]+/[A-Za-z0-9._-]+$');
alter table public.music_songs add constraint music_songs_featured_published
  check (not featured or published);

drop index if exists public.music_songs_published_idx;
create index music_songs_published_idx on public.music_songs (published, released desc nulls last);
create index music_songs_featured_idx on public.music_songs (featured) where featured;

-- Who a song is by, in the order it names them: the first leads.
create table public.music_song_artists (
  song_id uuid not null references public.music_songs (id) on delete cascade,
  artist_id uuid not null references public.music_artists (id),
  position integer not null check (position >= 0),
  primary key (song_id, artist_id),
  unique (song_id, position)
);

create index music_song_artists_artist_idx on public.music_song_artists (artist_id);

alter table public.music_song_artists enable row level security;
create policy "Credits on published songs are public to read" on public.music_song_artists
  for select to anon, authenticated
  using (exists (select 1 from public.music_songs s where s.id = song_id and s.published));
create policy "Contributors read every credit" on public.music_song_artists
  for select to authenticated using ((select public.has_role('contributor')));

grant select on table public.music_song_artists to anon, authenticated, drift_reader;
grant all on table public.music_song_artists to service_role;

create trigger music_song_artists_record_changes after insert or delete or update
  on public.music_song_artists
  for each row execute function public.record_content_change();
create trigger music_song_artists_refuse_truncate before truncate on public.music_song_artists
  for each statement execute function public.refuse_content_truncate();

-- A listener's favorite songs: runtime data, theirs alone.
create table public.music_favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  song_id uuid not null references public.music_songs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, song_id)
);

comment on table public.music_favorites is
  'The songs each account marked as a favorite. Private runtime data.';

alter table public.music_favorites enable row level security;
create policy "Members read their own favorite songs" on public.music_favorites
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.music_favorites to authenticated;
grant all on public.music_favorites to service_role;

/** A song marked a favorite of the one signed in, or no longer. */
create or replace function public.set_music_favorite(p_song uuid, p_on boolean)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to keep favorites.' using errcode = '42501';
  end if;
  if p_on then
    if not exists (select 1 from public.music_songs where id = p_song and published) then
      raise exception 'no such song' using errcode = 'P0002';
    end if;
    insert into public.music_favorites (user_id, song_id) values (auth.uid(), p_song)
    on conflict do nothing;
  else
    delete from public.music_favorites where user_id = auth.uid() and song_id = p_song;
  end if;
end
$$;

revoke all on function public.set_music_favorite(uuid, boolean) from public, anon;
grant execute on function public.set_music_favorite(uuid, boolean) to authenticated;

create or replace function public.save_music_artist(p_id uuid, p_patch jsonb)
  returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  saved uuid := p_id;
begin
  perform public.music_patch_check(p_patch, array['name', 'slug', 'bio', 'image_path']);
  if p_id is null then
    insert into public.music_artists (slug, name)
    values (public.music_free_slug('music_artists', p_patch ->> 'slug'), btrim(p_patch ->> 'name'))
    returning id into saved;
  elsif p_patch ? 'slug' then
    raise exception 'an artist keeps its address';
  end if;
  update public.music_artists a set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else a.name end,
    bio = case when p_patch ? 'bio' then btrim(p_patch ->> 'bio') else a.bio end,
    image_path = case when p_patch ? 'image_path' then nullif(p_patch ->> 'image_path', '')
      else a.image_path end
  where a.id = saved;
  if not found then raise exception 'no such artist' using errcode = 'P0002'; end if;
  return saved;
end
$$;

create or replace function public.remove_music_artist(p_id uuid)
  returns void
  language plpgsql security definer
  set search_path = ''
  as $$
begin
  perform public.music_patch_check('{}', array[]::text[]);
  if exists (select 1 from public.music_song_artists c where c.artist_id = p_id) then
    raise exception 'an artist with songs stays';
  end if;
  delete from public.music_artists where id = p_id;
end
$$;

/*
 * A song added (no id: its title, slug and its artists, in order) or changed. `artists` replaces
 * who it is by, in the order given; a song is always by someone. A featured song is published,
 * and a published one needs its file, its length and its rights, a permission or a license named
 * in the note; each is refused in words the dashboard reads. Returns the song's id.
 */
drop function if exists public.save_music_song(uuid, jsonb);
create function public.save_music_song(p_id uuid, p_patch jsonb)
  returns uuid
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  saved uuid := p_id;
  song public.music_songs;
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
    if cardinality(credited) = 0 then raise exception 'a song is by someone'; end if;
    if cardinality(credited) <> (select count(distinct c) from unnest(credited) c) then
      raise exception 'an artist is credited once';
    end if;
  elsif p_id is null then
    raise exception 'a song is by someone';
  end if;
  if p_id is null then
    insert into public.music_songs (slug, title)
    values (public.music_free_slug('music_songs', p_patch ->> 'slug'), btrim(p_patch ->> 'title'))
    returning id into saved;
  elsif p_patch ? 'slug' then
    raise exception 'a song keeps its address';
  end if;
  update public.music_songs s set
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
  returning * into song;
  if song.id is null then raise exception 'no such song' using errcode = 'P0002'; end if;
  if credited is not null then
    delete from public.music_song_artists where song_id = saved;
    insert into public.music_song_artists (song_id, artist_id, position)
    select saved, c, n - 1 from unnest(credited) with ordinality as u(c, n);
  end if;
  -- What a published song needs, checked as it is published and on every change after.
  if coalesce((p_patch ->> 'published')::boolean, song.published) then
    if song.audio_path is null or song.duration is null then
      raise exception 'a song is published once its file is in';
    end if;
    if song.rights is null then raise exception 'a song is published once its rights are said'; end if;
    if song.rights in ('permission', 'licensed') and btrim(song.rights_note) = '' then
      raise exception 'a permission or a license is named in the note';
    end if;
  elsif coalesce((p_patch ->> 'featured')::boolean, false) then
    raise exception 'a song is featured once it is published';
  end if;
  if p_patch ? 'published' or p_patch ? 'featured' then
    update public.music_songs set
      published = coalesce((p_patch ->> 'published')::boolean, published),
      -- A song taken down is no longer featured.
      featured = case
        when not coalesce((p_patch ->> 'published')::boolean, published) then false
        else coalesce((p_patch ->> 'featured')::boolean, featured) end
    where id = saved;
  end if;
  return saved;
end
$$;

revoke all on function public.save_music_song(uuid, jsonb) from public, anon;
grant execute on function public.save_music_song(uuid, jsonb) to authenticated;
