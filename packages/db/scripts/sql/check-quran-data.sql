-- The Quran's data changes one way (save_quran_text): a contributor writes a translation, the
-- source words are a developer's, a stale edit is refused, a missing footnote row is added, and
-- each change reaches the change log; a translator granted one language saves its sura titles and
-- no other language's. A recitation is published only once every verse has its file, counting only
-- the names a player asks for, and a guest reads the published ones alone. Its own rows only;
-- everything is rolled back.
begin;
do $$
declare
  contributor_id uuid := gen_random_uuid();
  developer_id uuid := gen_random_uuid();
  translator_id uuid := gen_random_uuid();
  bare text;
  held text;
  n integer;
  refused boolean;
begin
  insert into auth.users(id, email, aud, role, raw_user_meta_data) values
    (contributor_id, contributor_id::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (developer_id, developer_id::text || '@check.local', 'authenticated', 'authenticated', '{}'),
    (translator_id, translator_id::text || '@check.local', 'authenticated', 'authenticated', '{}');
  update public.profiles set role = 'contributor' where id in (contributor_id, translator_id);
  insert into public.contribution_grants (profile_id, concern, scope) values
    (contributor_id, 'quran-translations', ''), (contributor_id, 'quran-recitations', ''),
    (translator_id, 'quran-translations', 'german');
  update public.profiles set role = 'developer' where id = developer_id;
  select v.verse_id into bare from public.quran_verses v
    where not exists (select 1 from public.quran_footnotes f where f.verse_id = v.verse_id)
    order by v.verse_index limit 1;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', contributor_id, 'role', 'authenticated')::text, true);

  select german into held from public.quran_verses where verse_id = '1:1';
  perform public.save_quran_text('quran_verses', '{"verse_id": "1:1"}', 'german', held, 'Check words');
  if (select german from public.quran_verses where verse_id = '1:1') <> 'Check words' then
    raise exception 'a contributor''s translation was not saved';
  end if;
  select count(*) into n from public.quran_language_mine('german') where last_verse = '1:1' and today >= 1;
  if n <> 1 then raise exception 'the change log missed the contributor''s change'; end if;

  refused := false;
  begin perform public.save_quran_text('quran_verses', '{"verse_id": "1:1"}', 'german', held, 'Again');
  exception when serialization_failure then refused := true; end;
  if not refused then raise exception 'a stale edit overwrote a newer one'; end if;

  refused := false;
  select english into held from public.quran_verses where verse_id = '1:1';
  begin perform public.save_quran_text('quran_verses', '{"verse_id": "1:1"}', 'english', held, 'Changed');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a contributor changed the source words'; end if;

  refused := false;
  begin perform public.save_quran_text('quran_verses', '{"verse_id": "1:1"}', 'verse_id', '1:1', '1:2');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a key was changed as a field'; end if;

  if bare is not null then
    perform public.save_quran_text('quran_footnotes', json_build_object('verse_id', bare)::jsonb, 'urdu', '', 'Check note');
    select count(*) into n from public.quran_footnotes where verse_id = bare and urdu = 'Check note' and english = '';
    if n <> 1 then raise exception 'a footnote was not added where the verse had none'; end if;
  end if;

  refused := false;
  begin perform public.save_quran_reciter('arabic-check', '{"name": "Check", "language": "arabic", "published": true}', true);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a recitation without its files was published'; end if;
  perform public.save_quran_reciter('arabic-check', '{"name": "Check", "language": "arabic"}', true);
  refused := false;
  begin perform public.save_quran_reciter('arabic-check', '{"in_progress": true, "published": true}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a recitation in progress with no file went live'; end if;

  -- A translator granted German saves sura 1's German title, which is `title_german`, and not its
  -- French one.
  perform set_config('request.jwt.claims', json_build_object('sub', translator_id, 'role', 'authenticated')::text, true);
  select title_german into held from public.quran_chapters where chapter_number = 1;
  perform public.save_quran_text('quran_chapters', '{"chapter_number": 1}', 'title_german', held, 'Check title');
  if (select title_german from public.quran_chapters where chapter_number = 1) <> 'Check title' then
    raise exception 'a translator granted German could not save a German sura title';
  end if;
  refused := false;
  select title_french into held from public.quran_chapters where chapter_number = 1;
  begin perform public.save_quran_text('quran_chapters', '{"chapter_number": 1}', 'title_french', held, 'Titre');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a translator granted German saved a French sura title'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', developer_id, 'role', 'authenticated')::text, true);
  select english into held from public.quran_words where verse_id = '1:1' and word_index = 1;
  perform public.save_quran_text('quran_words', '{"verse_id": "1:1", "word_index": 1}', 'english', held, 'Check gloss');
  execute 'reset role';

  select count(*) into n from public.content_changes
    where actor = developer_id and table_name = 'quran_words' and column_name = 'english';
  if n <> 1 then raise exception 'the developer''s change was not logged'; end if;
  select count(*) into n from public.quran_reciters where id = 'arabic-check' and not published;
  if n <> 1 then raise exception 'the recitation was not added unpublished'; end if;

  -- A guest reads a published recitation, and never one still unpublished.
  insert into public.quran_reciters (id, name, language, published)
    values ('arabic-check-heard', 'Check', 'arabic', true);
  execute 'set local role anon';
  select count(*) into n from public.quran_reciters where id in ('arabic-check', 'arabic-check-heard');
  execute 'reset role';
  if n <> 1 then raise exception 'a guest could not read the published recitation alone'; end if;

  -- A file counts only under the name a player asks for, and only for a verse the Quran has:
  -- not padded, not past a sura's end, and no opening for the first sura, whose Basmalah is its
  -- verse 1.
  if to_regclass('storage.objects') is not null then
    insert into storage.objects (bucket_id, name) values
      ('quran-audio', 'arabic-check/1-1.mp3'), ('quran-audio', 'arabic-check/001-002.mp3'),
      ('quran-audio', 'arabic-check/1-300.mp3'), ('quran-audio', 'arabic-check/1-0.mp3'),
      ('quran-audio', 'arabic-check/1-2.ogg');
    select coalesce(sum(files), 0) into n from public.quran_reciter_files('arabic-check');
    if n <> 1 then raise exception 'a recitation counted % files where one names a verse', n; end if;

    -- A guest learns which verses a published recitation has, and nothing of one unpublished,
    -- the opening once where the verses keep it as verse 0 as well as the chapters naming it.
    -- The Quran's own verses hold that row and the sample's do not, so it is added only where
    -- it is missing: the check runs over either.
    insert into public.quran_verses
      select (jsonb_populate_record(null::public.quran_verses,
        to_jsonb(v) || jsonb_build_object('verse_id', '2:0', 'verse_number', 0, 'verse_index', -1))).*
      from public.quran_verses v where v.verse_id = '2:1'
        and not exists (select 1 from public.quran_verses o where o.chapter_number = 2 and o.verse_number = 0);
    insert into storage.objects (bucket_id, name) values
      ('quran-audio', 'arabic-check-heard/2-0.mp3'), ('quran-audio', 'arabic-check-heard/2-3.mp3'),
      ('quran-audio', 'arabic-check-heard/2-1.mp3'), ('quran-audio', 'arabic-check-heard/2-999.mp3'),
      ('quran-audio', 'arabic-check-heard/1-1.ogg');
    execute 'set local role anon';
    select count(*) into n from public.quran_recorded('arabic-check');
    if n <> 0 then raise exception 'a guest learned the verses of an unpublished recitation'; end if;
    select array_to_string(verses, ',') into held from public.quran_recorded('arabic-check-heard')
      where chapter_number = 2;
    select count(*) into n from public.quran_recorded('arabic-check-heard');
    execute 'reset role';
    if n <> 1 or held is distinct from '0,1,3' then
      raise exception 'a guest read % suras, sura 2 with verses %, where sura 2 has 0, 1 and 3', n, held;
    end if;
  end if;
end;
$$;
rollback;

-- A recitation in Studio: only someone who may edit both puts it there, and only once its voice and
-- its rights are said. A sura's file goes live as it is finished, is known to be out of date once a
-- verse of it changes, and is made again under the same id, standing where it stood. Taking it out
-- leaves nothing behind, and the recitation untouched. Everything is rolled back.
begin;
do $$
declare
  editor uuid := gen_random_uuid();
  reciter_only uuid := gen_random_uuid();
  bystander uuid := gen_random_uuid();
  album uuid;
  file uuid;
  again uuid;
  s record;
  refused boolean;
begin
  insert into auth.users(id, email, aud, role, raw_user_meta_data)
    select id, id::text || '@check.local', 'authenticated', 'authenticated', '{}'
    from unnest(array[editor, reciter_only, bystander]) id;
  update public.profiles set role = 'contributor' where id in (editor, reciter_only, bystander);
  insert into public.contribution_grants (profile_id, concern, scope) values
    (editor, 'quran-recitations', ''), (editor, 'studio', ''), (reciter_only, 'quran-recitations', '');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', bystander, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.save_quran_reciter('english-check', '{"name": "Check", "language": "english"}', true);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a contributor without the grant added a recitation'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', editor, 'role', 'authenticated')::text, true);
  perform public.save_quran_reciter('english-check', '{"name": "Check", "language": "english"}', true);
  refused := false;
  begin perform public.offer_quran_reciter('english-check', 'Check recitation', 'captured', 'Check', 'Check', 'pending', 'Free to use', false);
  exception when check_violation then refused := true; end;
  if not refused then raise exception 'a recitation reached Studio with its rights unsaid'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', reciter_only, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.offer_quran_reciter('english-check', 'Check recitation', 'captured', 'Check', 'Check', 'permission', 'Free to use', false);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a recitation reached Studio without Studio''s grant'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', editor, 'role', 'authenticated')::text, true);
  album := public.offer_quran_reciter('english-check', 'The Quran in English, recited by Check', 'captured', 'Check', 'Check', 'permission', 'Free to use', false);
  -- Its suras stand by number, and its title follows the name it says.
  perform public.save_quran_reciter('english-check', '{"name": "Checked"}');
  if (select (title, sort_by) from public.studio_albums where id = album)
    is distinct from ('The Quran in English, recited by Checked'::text, 'custom'::text) then
    raise exception 'a recitation in Studio is out of order or misnamed'; end if;
  if to_regclass('storage.objects') is null then return; end if;

  insert into storage.objects (bucket_id, name, metadata)
    select 'quran-audio', 'english-check/1-' || verse_number || '.mp3', '{"eTag": "one"}'
    from public.quran_verses where chapter_number = 1;
  select * into s from public.quran_reciter_suras('english-check') where chapter_number = 1;
  if s.held <> s.verses or s.asset is not null then raise exception 'a whole sura was not read as ready'; end if;
  file := public.start_quran_reciter_sura('english-check', 1, 100, 'English');
  refused := false;
  begin perform public.finish_quran_reciter_sura('english-check', 1, s.held_of);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a sura went live with no file'; end if;
  insert into storage.objects (bucket_id, name, metadata) values ('studio', file::text, '{"size": 100, "mimetype": "audio/mpeg"}');
  perform public.finish_quran_reciter_sura('english-check', 1, s.held_of);
  select * into s from public.quran_reciter_suras('english-check') where chapter_number = 1;
  if s.state <> 'review' or s.made_of <> s.held_of then raise exception 'a finished sura is not live and current'; end if;
  -- A list knows it for a recitation, by whichever sura it meets.
  if not exists (select from public.studio_files(array['review']) f where f.id = file and f.recited)
    or not exists (select from public.studio_fold(array['review'], 'sound') f where file = any (f.firsts) and f.place is not null)
    then raise exception 'a recitation in Studio is not known for one'; end if;

  -- A verse recorded again: the file is out of date, and is made again under its own id.
  update storage.objects set metadata = '{"eTag": "two"}' where bucket_id = 'quran-audio' and name = 'english-check/1-1.mp3';
  select * into s from public.quran_reciter_suras('english-check') where chapter_number = 1;
  if s.made_of = s.held_of then raise exception 'a changed verse went unnoticed'; end if;
  -- Whoever may change the recitation may have it made again, and it stays live meanwhile.
  perform set_config('request.jwt.claims', json_build_object('sub', reciter_only, 'role', 'authenticated')::text, true);
  again := public.start_quran_reciter_sura('english-check', 1, 120, 'English');
  if again <> file then raise exception 'a sura made again changed its address'; end if;
  if (select state from public.studio_assets where id = file) <> 'review' then
    raise exception 'a sura was taken down to be made again'; end if;
  refused := false;
  begin perform public.finish_quran_reciter_sura('english-check', 1, s.held_of);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a sura was said to be made again with its old file'; end if;
  update storage.objects set metadata = '{"size": 120, "mimetype": "audio/mpeg"}' where bucket_id = 'studio' and name = file::text;
  perform public.finish_quran_reciter_sura('english-check', 1, s.held_of);
  if (select (state, bytes) from public.studio_assets where id = file) is distinct from ('review'::text, 120::bigint) then
    raise exception 'a sura made again is not live at its new length'; end if;
  select * into s from public.quran_reciter_suras('english-check') where chapter_number = 1;
  if s.made_of <> s.held_of then raise exception 'a sura made again does not read as current'; end if;
  -- A new sura is its keeper's to add.
  refused := false;
  begin perform public.start_quran_reciter_sura('english-check', 2, 100, 'English');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a sura reached Studio without its keeper'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', editor, 'role', 'authenticated')::text, true);

  -- Its verses are a guest's to have, by the sura's file or by the collection, while it is live.
  if jsonb_array_length(public.studio_recitation(file) #> '{suras,0,verses}') <> s.verses
    or public.studio_recitation(file) is distinct from public.studio_recitation(album) then
    raise exception 'a sura in Studio does not give its verses'; end if;

  refused := false;
  begin perform public.remove_quran_reciter('english-check');
  exception when foreign_key_violation then refused := true; end;
  if not refused then raise exception 'a recitation was removed with its files kept'; end if;
  if public.take_quran_reciter_down('english-check') <> array[file] then raise exception 'not every file was taken down'; end if;
  if public.studio_recitation(file) is not null then raise exception 'a sura taken down still gives its verses'; end if;
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'studio' and name = file::text;
  perform public.withdraw_quran_reciter('english-check');
  if exists (select from public.studio_assets where id = file) or exists (select from public.studio_albums where id = album)
    or not exists (select from public.quran_reciters where id = 'english-check') then
    raise exception 'taking a recitation out of Studio left something, or took too much'; end if;
  delete from storage.objects where bucket_id = 'quran-audio' and name like 'english-check/%';
  perform public.remove_quran_reciter('english-check');
end;
$$;
rollback;

-- How readers are shown the reciters: one default, which they can hear and which stays live while it
-- is the default; one order for all of them, named whole; a picture and a language its collection in
-- Studio carries too. Only for someone who may edit recitations. Everything is rolled back.
begin;
do $$
declare
  editor uuid := gen_random_uuid();
  bystander uuid := gen_random_uuid();
  ids text[];
  album uuid;
  held record;
  refused boolean;
  call text;
  who text;
  job public.music_jobs;
begin
  insert into auth.users(id, email, aud, role, raw_user_meta_data)
    select id, id::text || '@check.local', 'authenticated', 'authenticated', '{}'
    from unnest(array[editor, bystander]) id;
  update public.profiles set role = 'contributor' where id in (editor, bystander);
  insert into public.contribution_grants (profile_id, concern, scope) values
    (editor, 'quran-recitations', ''), (editor, 'studio', '');
  insert into public.quran_reciters (id, name, language, published) values
    ('english-check-one', 'One', 'english', true), ('english-check-two', 'Two', 'english', true),
    ('english-check-unheard', 'Unheard', 'english', false);
  select array_agg(id order by id desc) into ids from public.quran_reciters;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', bystander, 'role', 'authenticated')::text, true);
  foreach call in array array[
    'select public.set_default_quran_reciter(''english-check-one'')',
    format('select public.order_quran_reciters(%L)', ids),
    'select public.set_quran_reciter_picture(''english-check-one'', '''')',
    'select public.request_quran_reciter_picture(''english-check-one'')'] loop
    refused := false;
    begin execute call; exception when insufficient_privilege then refused := true; end;
    if not refused then raise exception 'a contributor without the grant ran %', call; end if;
  end loop;

  perform set_config('request.jwt.claims', json_build_object('sub', editor, 'role', 'authenticated')::text, true);
  perform public.set_default_quran_reciter('english-check-one');
  perform public.set_default_quran_reciter('english-check-two');
  if (select array_agg(id) from public.quran_reciters where is_default) <> array['english-check-two'] then
    raise exception 'there is not one default reciter'; end if;
  refused := false;
  begin perform public.set_default_quran_reciter('english-check-unheard');
  exception when object_not_in_prerequisite_state then refused := true; end;
  if not refused then raise exception 'readers would start with a recitation they cannot hear'; end if;
  refused := false;
  begin perform public.save_quran_reciter('english-check-two', '{"published": false}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'the default reciter was taken from readers'; end if;

  execute 'reset role';
  select array_agg(id order by id desc) into ids from public.quran_reciters;
  execute 'set local role authenticated';
  perform public.order_quran_reciters(ids);
  if (select array_agg(id order by position) from public.quran_reciters) <> ids then
    raise exception 'the reciters do not stand in the order given'; end if;
  refused := false;
  begin perform public.order_quran_reciters(ids[2:]);
  exception when serialization_failure then refused := true; end;
  if not refused then raise exception 'an order that leaves a reciter out was taken'; end if;

  perform public.set_quran_reciter_picture('english-check-one', 'english-check-one/a.jpg');
  refused := false;
  begin perform public.set_quran_reciter_picture('english-check-one', 'english-check-two/a.jpg');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a reciter took another''s picture'; end if;
  album := public.offer_quran_reciter('english-check-one', 'Check', 'captured', 'Check', 'Check', 'permission', 'Free to use', false);
  select language, picture_path into held from public.studio_albums where id = album;
  if held.language <> 'english' or held.picture_path <> 'english-check-one/a.jpg' then
    raise exception 'the collection does not carry the reciter''s language and picture'; end if;
  perform public.save_quran_reciter('english-check-one', '{"language": "turkish"}');
  perform public.set_quran_reciter_picture('english-check-one', '');
  select language, picture_path into held from public.studio_albums where id = album;
  if held.language <> 'turkish' or held.picture_path <> '' then
    raise exception 'the collection kept the language or the picture its reciter had before'; end if;

  if (select gender from public.quran_reciters where id = 'english-check-one') <> '' then
    raise exception 'a reciter''s gender was guessed'; end if;
  perform public.save_quran_reciter('english-check-one', '{"gender": "female"}');
  perform public.save_quran_reciter('english-check-one', '{"short_name": "One"}');
  if (select gender from public.quran_reciters where id = 'english-check-one') <> 'female' then
    raise exception 'a reciter''s gender was not kept'; end if;
  refused := false;
  begin perform public.save_quran_reciter('english-check-one', '{"gender": "x"}');
  exception when check_violation then refused := true; end;
  if not refused then raise exception 'a gender no picture knows was kept'; end if;

  -- Drawn, a picture waits to be chosen where readers hear the reciter and is worn at once where not.
  foreach who in array array['english-check-one', 'english-check-unheard'] loop
    execute 'set local role authenticated';
    perform public.request_quran_reciter_picture(who, ' A lamp ');
    refused := false;
    begin perform public.request_quran_reciter_picture(who);
    exception when raise_exception then refused := true; end;
    if not refused then raise exception 'two pictures of one reciter were asked for at once'; end if;
    execute 'reset role';
    update public.music_jobs set status = 'cancelled' where status = 'queued' and reciter is distinct from who;
    job := public.claim_music_job(0);
    if job.kind <> 'reciter' or job.reciter <> who or job.note <> 'A lamp' then raise exception 'the claim was %', job; end if;
    perform public.finish_music_job(job.id, 'done', '', 0, 0, jsonb_build_object('subject', 'A lamp', 'model', 'check',
      'path', who || '/drawn.jpg'));
  end loop;
  if (select string_agg(id || picture_path, ',' order by id) from public.quran_reciters
      where id in ('english-check-one', 'english-check-unheard'))
    <> 'english-check-one,english-check-unheardenglish-check-unheard/drawn.jpg' then
    raise exception 'a drawn picture is not where it belongs'; end if;
  execute 'set local role authenticated';
  refused := false;
  begin perform public.remove_quran_reciter_picture((select id from public.quran_reciter_pictures where path = 'english-check-unheard/drawn.jpg'));
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'the picture a reciter wears was removed'; end if;
  if public.remove_quran_reciter_picture((select id from public.quran_reciter_pictures where path = 'english-check-one/drawn.jpg'))
    <> 'english-check-one/drawn.jpg' then raise exception 'a drawn picture was not removed'; end if;
end;
$$;
rollback;

-- An edition is recorded by someone who may edit the Library and every language in it, once its file
-- is kept. A language alone is its Library work's file too, whose words are left alone when it is
-- built again. Two languages side by side can be let go; what the reader offers cannot. Everything is
-- rolled back.
begin;
do $$
declare
  editor uuid := gen_random_uuid();
  one uuid := gen_random_uuid();
  first text := repeat('a', 64);
  second text := repeat('b', 64);
  refused boolean;
  k text;
  n integer;
begin
  if to_regclass('storage.objects') is null then return; end if;
  insert into auth.users(id, email, aud, role, raw_user_meta_data)
    select id, id::text || '@check.local', 'authenticated', 'authenticated', '{}' from unnest(array[editor, one]) id;
  update public.profiles set role = 'contributor' where id in (editor, one);
  insert into public.contribution_grants (profile_id, concern, scope) values
    (editor, 'library', ''), (editor, 'quran-translations', ''),
    (one, 'library', ''), (one, 'quran-translations', 'german');
  insert into public.library_shelves (slug, title, sort) values ('international', 'International', 'position')
    on conflict (slug) do nothing;
  insert into public.ai_sources (id, kind, title) values ('files', 'file', 'Added files')
    on conflict (id) do nothing;
  delete from public.quran_editions where key in ('german', 'german+french', 'german+arabic');
  insert into storage.objects (bucket_id, name, metadata)
    select 'library', 'retained/' || h || '.pdf', '{"size": 100, "mimetype": "application/pdf"}'
    from unnest(array[first, second]) h;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', one, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.publish_quran_edition('german+french', first, 100, first, 'x', 'x', 0, '{}');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'an edition was built in a language its maker may not edit'; end if;
  perform public.publish_quran_edition('german', first, 100, first, 'Check German', 'Check', 0, '{}');

  perform set_config('request.jwt.claims', json_build_object('sub', editor, 'role', 'authenticated')::text, true);
  foreach k in array array['klingon', 'arabic', 'german+german', 'german+french+turkish', 'arabic+german', 'transliterated', ''] loop
    refused := false;
    begin perform public.publish_quran_edition(k, first, 100, first, 'x', 'x', 0, '{}');
    exception when invalid_parameter_value then refused := true; end;
    if not refused then raise exception 'an edition was recorded as "%"', k; end if;
  end loop;
  refused := false;
  begin perform public.publish_quran_edition('german+arabic', repeat('c', 64), 100, first, 'x', 'x', 0, '{}');
  exception when no_data_found then refused := true; end;
  if not refused then raise exception 'an edition was recorded with no file'; end if;

  execute 'reset role';
  update public.library_works set title = 'Edited' where slug = 'quran-the-final-testament-german';
  execute 'set local role authenticated';
  perform public.publish_quran_edition('german', second, 100, second, 'Check German', 'Check', 0, '{}');
  if (select title from public.library_works where slug = 'quran-the-final-testament-german') <> 'Edited' then
    raise exception 'building an edition again took back its work''s words'; end if;
  select count(*) into n from public.library_resources r join public.library_works w on w.id = r.work_id
    where w.slug = 'quran-the-final-testament-german' and r.kind = 'pdf';
  if n <> 1 or not exists (select from public.library_resources where file_hash = second) then
    raise exception 'the work does not hold the one file built last'; end if;

  perform public.publish_quran_edition('german+french', first, 100, first, 'x', 'x', 0, '{}');
  if exists (select from public.library_works where slug like 'quran-the-final-testament-german+%') then
    raise exception 'two languages side by side were listed as a work'; end if;
  perform public.remove_quran_edition('german+french');
  if exists (select from public.quran_editions where key = 'german+french') then
    raise exception 'an edition was not let go'; end if;
  refused := false;
  begin perform public.remove_quran_edition('german');
  exception when object_not_in_prerequisite_state then refused := true; end;
  if not refused then raise exception 'an edition the reader offers was removed'; end if;
end;
$$;
rollback;
