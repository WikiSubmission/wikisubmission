-- Music changes one way (save_music_*): a contributor adds artists, a genre and a track by two
-- artists in order, each at a free address; a track is published only with its file, its length
-- and its rights, a permission named, and featured only once published; an artist with tracks
-- stays; a published track stays until it is unpublished; artists keep the order a contributor sets; a guest hears the published tracks and their credits alone; a member keeps favorites
-- of their own; a link's preview goes when what it shows changes; and each change reaches the change log. Its own rows only; all rolled back.
begin;
do $$
declare
  contributor_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  lead uuid;
  second uuid;
  genre uuid;
  track uuid;
  draft uuid;
  n integer;
  refused boolean;
begin
  insert into auth.users(id, email, aud, role, raw_user_meta_data) values
    (contributor_id, contributor_id::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (member_id, member_id::text || '@check.local', 'authenticated', 'authenticated', '{}');
  update public.profiles set role = 'contributor' where id = contributor_id;
  insert into public.contribution_grants (profile_id, concern) values (contributor_id, 'music');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.save_music_artist(null, '{"name": "Check", "slug": "check-artist"}');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member added an artist'; end if;
  refused := false;
  begin perform public.reorder_music('genres', array[]::uuid[]);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a member arranged the genres'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', contributor_id, 'role', 'authenticated')::text, true);
  lead := public.save_music_artist(null, '{"name": "Check", "slug": "check-artist"}');
  second := public.save_music_artist(null, '{"name": "Check", "slug": "check-artist"}');
  if (select count(*) from public.music_artists where slug in ('check-artist', 'check-artist-2')) <> 2 then
    raise exception 'a second artist of one name did not get an address of its own';
  end if;
  genre := public.save_music_genre(null, '{"name": "Track", "slug": "track"}');
  if (select slug from public.music_genres where id = genre) = 'track' then
    raise exception 'a genre took the address of the track pages';
  end if;

  refused := false;
  begin perform public.save_music_track(null, '{"title": "Nobody", "slug": "check-nobody", "artists": []}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a track was credited to no one'; end if;

  track := public.save_music_track(null, json_build_object(
    'title', 'Check', 'slug', 'check-track', 'artists', json_build_array(second, lead),
    'genre_id', genre, 'released', '2024-05-01')::jsonb);
  if (select array_agg(artist_id order by position) from public.music_track_artists where track_id = track)
    <> array[second, lead] then
    raise exception 'a track''s artists were not kept in the order given';
  end if;
  draft := public.save_music_track(null, json_build_object(
    'title', 'Draft', 'slug', 'check-draft', 'artists', json_build_array(lead))::jsonb);

  refused := false;
  begin perform public.save_music_track(track, '{"published": true}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a track without its file was published'; end if;

  refused := false;
  begin perform public.save_music_track(draft, '{"featured": true}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'an unpublished track was featured'; end if;

  perform public.save_music_track(track, '{"audio_path": "tracks/0190f0c1-0000-7000-8000-000000000000/a.mp3", "duration": 200, "rights": "permission"}');
  refused := false;
  begin perform public.save_music_track(track, '{"published": true}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a track shared by permission was published with the permission unnamed'; end if;
  perform public.save_music_track(track, '{"rights_note": "By the artist, in writing", "published": true, "featured": true}');
  -- Renamed, a track heard takes its new name's address and keeps the old for itself; a draft lets go.
  perform public.save_music_track(track, '{"title": "Check renamed", "slug": "check-renamed"}');
  if (select slug || former_slugs::text from public.music_tracks where id = track)
    <> 'check-renamed{check-track}' then
    raise exception 'a renamed track did not take a new address and keep the old';
  end if;
  perform public.save_music_track(draft, '{"title": "Check", "slug": "check-track"}');
  if (select slug || former_slugs::text from public.music_tracks where id = draft) <> 'check-track-2{}' then
    raise exception 'a draft took an address another track had, or kept one no one was given';
  end if;
  perform public.save_music_track(track, '{"title": "Check", "slug": "check-track"}');
  if (select slug || former_slugs::text from public.music_tracks where id = track)
    <> 'check-track{check-renamed}' then
    raise exception 'a track named back did not get its first address again';
  end if;
  refused := false;
  begin perform public.save_music_track(track, '{"slug": "check-other"}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'an address was changed without its title'; end if;

  refused := false;
  begin perform public.remove_music_track(track);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a published track was removed'; end if;

  refused := false;
  begin perform public.remove_music_artist(second);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'an artist with tracks was removed'; end if;

  -- The artists' order: one added goes last, a whole order is kept, and a part of one is not.
  if (select position from public.music_artists where id = second)
    <= (select position from public.music_artists where id = lead) then
    raise exception 'an artist added later did not go after the last';
  end if;
  perform public.reorder_music('artists',
    array(select id from public.music_artists order by (id = second) desc, position, name));
  if (select position from public.music_artists where id = second) <> 0 then
    raise exception 'an artist moved first was not kept first';
  end if;
  refused := false;
  begin perform public.reorder_music('artists', array[lead, second]);
  exception when raise_exception then refused := true; end;
  if not refused and (select count(*) from public.music_artists) > 2 then
    raise exception 'an order naming only some of the artists was kept';
  end if;
  execute 'reset role';

  -- A link's preview stays through a change it does not show, and goes with one it does.
  update public.music_tracks set preview_path = 'tracks/' || track || '/a.mp4' where id = track;
  update public.music_tracks set lyrics = 'Other words' where id = track;
  if (select preview_path from public.music_tracks where id = track) is null then
    raise exception 'a preview was lost to a change it does not show';
  end if;
  update public.music_tracks set audio_path = 'tracks/' || track || '/b.mp3' where id = track;
  if (select preview_path from public.music_tracks where id = track) is not null then
    raise exception 'a preview kept playing a recording the track no longer has';
  end if;

  select count(*) into n from public.content_changes
    where actor = contributor_id and table_name = 'music_track_artists';
  if n < 1 then raise exception 'the contributor''s credits were not logged'; end if;

  -- A member keeps a published track as a favorite, never a draft, and reads only their own.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  perform public.set_music_favorite(track, true);
  refused := false;
  begin perform public.set_music_favorite(draft, true);
  exception when no_data_found then refused := true; end;
  if not refused then raise exception 'a draft was kept as a favorite'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', contributor_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.music_favorites where track_id = track;
  if n <> 0 then raise exception 'one account read another''s favorites'; end if;
  execute 'reset role';
  if (select count(*) from public.music_favorites where user_id = member_id and track_id = track) <> 1 then
    raise exception 'the member''s favorite was not kept';
  end if;

  -- A guest hears the published track with its credits, and never the draft or its credit.
  execute 'set local role anon';
  select count(*) into n from public.music_tracks where id in (track, draft);
  if n <> 1 then raise exception 'a guest could not read the published track alone'; end if;
  select count(*) into n from public.music_track_artists where track_id in (track, draft);
  execute 'reset role';
  if n <> 2 then raise exception 'a guest could not read the published track''s credits alone'; end if;
end;
$$;
rollback;
