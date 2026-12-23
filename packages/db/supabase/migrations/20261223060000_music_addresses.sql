-- A track kept the address of its first title through every rename, so a link said a name it no longer
-- had. Its address now goes by its title, and each one it had leads to it still.

alter table public.music_tracks add column former_slugs text[] not null default '{}';

/**
 * An address like the one asked for that no other row has. A row's own, given as `p_own`, is free to
 * it, and one a track had before is kept for that track.
 */
drop function public.music_free_slug(text, text);
create function public.music_free_slug(p_table text, p_slug text, p_own uuid default null)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  candidate text := p_slug;
  n integer := 1;
  taken boolean;
begin
  if p_table not in ('music_artists', 'music_genres', 'music_tracks') then
    raise exception 'no such table: %', p_table;
  end if;
  loop
    execute format('select exists (select 1 from public.%I where slug = $1 and id is distinct from $2)', p_table)
      into taken using candidate, p_own;
    if not taken and p_table = 'music_tracks' then
      taken := exists (select 1 from public.music_tracks t
        where candidate = any (t.former_slugs) and t.id is distinct from p_own);
    end if;
    exit when not taken
      and not (p_table = 'music_genres' and candidate in ('artist', 'track', 'favorites'));
    n := n + 1;
    candidate := p_slug || '-' || n;
  end loop;
  return candidate;
end
$$;
revoke all on function public.music_free_slug(text, text, uuid) from public, anon, authenticated;
grant execute on function public.music_free_slug(text, text, uuid) to service_role;

/** A track saved, as before, but that a new title may bring a new address. */
create or replace FUNCTION public.save_music_track(p_id uuid, p_patch jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  saved uuid := p_id;
  track public.music_tracks;
  credited uuid[];
  address text;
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
  end if;
  if p_id is null then
    insert into public.music_tracks (slug, title)
    values (public.music_free_slug('music_tracks', p_patch ->> 'slug'), btrim(p_patch ->> 'title'))
    returning id into saved;
  elsif p_patch ? 'slug' then
    if not p_patch ? 'title' then raise exception 'an address changes with its title'; end if;
    address := public.music_free_slug('music_tracks', p_patch ->> 'slug', p_id);
  end if;
  update public.music_tracks s set
    title = case when p_patch ? 'title' then btrim(p_patch ->> 'title') else s.title end,
    slug = coalesce(address, s.slug),
    -- One no listener was ever given is let go, and free for another track.
    former_slugs = case
      when address is null or address = s.slug then s.former_slugs
      when s.published or s.released is not null
        then array_remove(array_remove(s.former_slugs, address), s.slug) || s.slug
      else array_remove(s.former_slugs, address) end,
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
    if not exists (select 1 from public.music_track_artists c where c.track_id = saved) then
      raise exception 'a track is by someone';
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
$function$;
