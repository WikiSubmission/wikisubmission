-- Unlisted items open by their link and by nothing else.
begin;
insert into auth.users (id,email,aud,role,instance_id) values ('00000000-0000-4000-8000-0000000000a1',
  'keeper@unlisted.check.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000');
do $$
declare
  keeper constant uuid := '00000000-0000-4000-8000-0000000000a1';
  shelf uuid; work uuid; track uuid;
  held uuid; asset uuid; other uuid; album_code text; code text; n int;
begin
  insert into public.studio_albums(title, shelf, owner) values ('check unlisted', 'photo', keeper) returning id, studio_albums.code into held, album_code;
  insert into public.studio_assets(filename, mime, bytes, title, medium, album, state, credit, kind, source, origin, rights, terms, uploaded_by)
    values ('a.jpg','image/jpeg',1,'check unlisted a','photo',held,'review','c','Still','Own work','captured','original','Free to use',keeper) returning id, studio_assets.code into asset, code;
  insert into public.studio_assets(filename, mime, bytes, title, medium, album, state, uploaded_by)
    values ('b.jpg','image/jpeg',1,'check never live','photo',held,'draft',keeper) returning id into other;
  update public.studio_assets set state = 'draft' where id = asset;
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  perform set_config('request.headers','{}',true);
  select count(*) into n from public.studio_assets where album = held;
  if n <> 0 then raise exception 'an unlisted file is listed'; end if;
  perform set_config('request.headers', json_build_object('x-ws-link', code)::text, true);
  if (select array_agg(id) from public.studio_assets where album = held) <> array[asset] then raise exception 'a link did not open its file alone'; end if;
  if not exists (select from public.studio_albums where id = held) then raise exception 'a linked file lost its collection'; end if;
  perform set_config('request.headers', json_build_object('x-ws-link', album_code)::text, true);
  if (select array_agg(id) from public.studio_assets where album = held) <> array[asset] then raise exception 'a collection link opened what was never live'; end if;
  perform set_config('request.headers', json_build_object('x-ws-link', other::text)::text, true);
  if exists (select from public.studio_assets where id = other) then raise exception 'a file never live opened by link'; end if;
  execute 'reset role';

  -- A Library work follows the same rule, and its text with it.
  select id into shelf from public.library_shelves limit 1;
  insert into public.library_works(shelf_id, source_id, source_key, slug, title, format, status, access)
    values (shelf, (select id from public.ai_sources limit 1), 'check-unlisted', 'check-unlisted-work', 'check unlisted work', 'document', 'published', 'public') returning id into work;
  update public.library_works set status = 'unlisted' where id = work;
  execute 'set local role anon';
  perform set_config('request.headers','{}',true);
  if exists (select from public.library_works where id = work) or public.library_work_visible(work)
    then raise exception 'an unlisted work is listed'; end if;
  perform set_config('request.headers','{"x-ws-link":"check-unlisted-work"}',true);
  if not exists (select from public.library_works where id = work) or not public.library_work_visible(work)
    then raise exception 'a link did not open its work'; end if;
  execute 'reset role';

  -- A track, by its slug.
  insert into public.music_tracks(title, slug, audio_path, duration, rights)
    values ('check unlisted track', 'check-unlisted-track', 'tracks/0190f0c1-0000-7000-8000-000000000000/a.mp3', 10, 'original') returning id into track;
  update public.music_tracks set published = true where id = track;
  update public.music_tracks set published = false where id = track;
  execute 'set local role anon';
  perform set_config('request.headers','{}',true);
  if exists (select from public.music_tracks where id = track) then raise exception 'an unlisted track is listed'; end if;
  perform set_config('request.headers','{"x-ws-link":"check-unlisted-track"}',true);
  if not exists (select from public.music_tracks where id = track) then raise exception 'a link did not open its track'; end if;
  execute 'reset role';
end $$;
rollback;
