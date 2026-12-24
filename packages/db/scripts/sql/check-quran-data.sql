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
  album := public.offer_quran_reciter('english-check', 'Check recitation', 'captured', 'Check', 'Check', 'permission', 'Free to use', false);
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

  -- A verse recorded again: the file is out of date, and is made again under its own id.
  update storage.objects set metadata = '{"eTag": "two"}' where bucket_id = 'quran-audio' and name = 'english-check/1-1.mp3';
  select * into s from public.quran_reciter_suras('english-check') where chapter_number = 1;
  if s.made_of = s.held_of then raise exception 'a changed verse went unnoticed'; end if;
  again := public.start_quran_reciter_sura('english-check', 1, 120, 'English');
  if again <> file then raise exception 'a sura made again changed its address'; end if;
  -- Stopped here and pressed again, it still knows it was live.
  perform public.start_quran_reciter_sura('english-check', 1, 120, 'English');
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'studio' and name = file::text;
  if exists (select from storage.objects where bucket_id = 'studio' and name = file::text) then
    raise exception 'the file made before could not be let go of'; end if;
  insert into storage.objects (bucket_id, name, metadata) values ('studio', file::text, '{"size": 120, "mimetype": "audio/mpeg"}');
  perform public.finish_quran_reciter_sura('english-check', 1, s.held_of);
  if (select state from public.studio_assets where id = file) <> 'review' then
    raise exception 'a sura made again did not go back to where it stood'; end if;

  refused := false;
  begin perform public.remove_quran_reciter('english-check');
  exception when foreign_key_violation then refused := true; end;
  if not refused then raise exception 'a recitation was removed with its files kept'; end if;
  if public.take_quran_reciter_down('english-check') <> array[file] then raise exception 'not every file was taken down'; end if;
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
