-- The music studio: a contributor with the music's grant asks for a track in a line and changes how
-- it is made; a member and a contributor without the grant do not; only an admin sets the limit and
-- only the service claims. The track stands unpublished, unseen by a guest, from the first moment.
-- A line read fills what was left open and nothing else; a score waits to be read, and takes are asked for; a take and a
-- cover are chosen for a track that is not live and left to a person once it is. A claim holds
-- the writing's dollars, so two never spend the same ones, and no more takes run at once than allowed; a job left
-- running keeps its hold; a part is made again only of a take ElevenLabs kept. A sound
-- is one artist's, or one work of theirs; drafted, it asks for its samples; several may be kept, a recording a person brings is, and none
-- ElevenLabs has no copy of. Its own rows only; all rolled back.
begin;
lock table public.music_jobs in exclusive mode;
do $$
declare
  granted uuid := gen_random_uuid();
  plain uuid := gen_random_uuid();
  boss uuid := gen_random_uuid();
  artist uuid;
  sound uuid;
  other_sound uuid;
  track uuid;
  second uuid;
  upload uuid;
  job public.music_jobs;
  other public.music_jobs;
  take uuid := gen_random_uuid();
  later uuid := gen_random_uuid();
  refused boolean;
  spent numeric;
  good jsonb := '{"idea": "Rain", "key": "D minor", "tempo": 90, "sections": [
    {"name": "Open", "seconds": 40, "sound": ["low strings"], "words": [], "verses": ["1:1"]},
    {"name": "Close", "seconds": 50, "sound": ["solo flute"], "words": [], "verses": []}]}';
  made jsonb;
begin
  if not public.music_score_ok(good) or public.music_score_ok(jsonb_set(good, '{sections,0,seconds}', '2'))
    or public.music_score_ok(good - 'key') or public.music_score_ok(jsonb_set(good, '{sections}', '[]')) then
    raise exception 'a score''s shape is not held';
  end if;
  insert into auth.users(id, email, aud, role, raw_user_meta_data)
    select u, u::text || '@check.local', 'authenticated', 'authenticated', '{}' from unnest(array[granted, plain, boss]) u;
  update public.profiles set role = 'contributor' where id in (granted, plain);
  update public.profiles set role = 'admin' where id = boss;
  insert into public.contribution_grants (profile_id, concern) values (granted, 'music');
  delete from public.music_jobs;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', plain, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.save_music_sound(null, '{"artist": "Check"}');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a contributor without the grant added a sound'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.save_music_studio(500);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a contributor set the limit'; end if;
  refused := false;
  begin perform public.claim_music_job(1);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a contributor claimed a job'; end if;

  artist := public.save_music_artist(null, '{"name": "Check", "slug": "check-studio"}');
  sound := public.save_music_sound(null, '{"artist": "Check one", "wanted": ["low strings"], "tone": "amber"}');
  other_sound := public.save_music_sound(null, '{"artist": "Check one", "work": "Rain"}');
  refused := false;
  -- Its picture is a file of its own in the private bucket, kept by a change that says nothing of it.
  perform public.save_music_sound(sound, jsonb_build_object('picture_path', sound || '/' || other_sound || '.jpg'));
  perform public.save_music_sound(sound, '{"tone": "amber"}');
  if (select s.picture_path from public.music_sounds s where s.id = sound) is distinct from sound || '/' || other_sound || '.jpg' then
    raise exception 'a sound lost its picture to another change';
  end if;
  begin perform public.save_music_sound(sound, '{"picture_path": "https://elsewhere.example/a.jpg"}');
    raise exception 'a picture was taken from elsewhere';
  exception when check_violation then null; end;
  begin perform public.save_music_sound(null, '{"artist": " check ONE", "work": "rain "}');
  exception when unique_violation then refused := true; end;
  if not refused then raise exception 'one work of an artist was added twice'; end if;

  track := public.start_music_track('The Key, 1:1-7, like rain', 'The Key', 'check-the-key', artist, sound, '1:1', '1:7');
  if (select published or rights <> 'original' from public.music_tracks where id = track)
    or (select kind from public.music_jobs where track_id = track) <> 'read' then
    raise exception 'a line did not become an unpublished track to be read';
  end if;
  refused := false;
  begin perform public.request_music_job(track, 'score', 'Slower');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a score was asked for before the line was read'; end if;
  refused := false;
  begin perform public.remove_music_sound(sound);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a sound in use was removed'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform public.save_music_studio(1);
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
  if exists (select 1 from public.music_tracks where id = track) then raise exception 'a guest read a track being made'; end if;
  execute 'reset role';

  job := public.claim_music_job(0.6);
  if job.kind <> 'read' or job.cost_usd <> 0.6 or job.seconds <> 0 then raise exception 'a line did not hold its dollars: %', job; end if;
  if (public.claim_music_job(0.6)).id is not null then raise exception 'more than one job ran on one track''s line'; end if;
  perform public.finish_music_job(job.id, 'done', '', 0, 0.01, jsonb_build_object('title', 'The Opening', 'slug', 'check-the-opening',
    'from', '2:1', 'to', '2:2', 'sung', false, 'brief', 'Rain'));
  if (select t.title || t.slug from public.music_tracks t where id = track) <> 'The Openingcheck-the-opening'
    or (select sound_id <> sound or passage_from <> '1:1' or passage_to <> '1:7' or sung or titled is not null
      from public.music_pieces where track_id = track) then
    raise exception 'reading a line did not fill what was open and keep what was chosen';
  end if;
  if (select string_agg(kind, ',' order by kind) from public.music_jobs where track_id = track and status = 'queued') <> 'score' then
    raise exception 'a line read did not ask for its score alone';
  end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  perform public.save_music_piece(track, '{"sound_id": null}');
  if (select sound_id is not null from public.music_pieces where track_id = track) then
    raise exception 'a track kept its sound when it was let go';
  end if;
  perform public.save_music_piece(track, jsonb_build_object('sound_id', sound));
  perform public.save_music_piece(track, '{"seconds": 90}');
  if (select seconds is distinct from 90 from public.music_pieces where track_id = track) then
    raise exception 'a track did not take the length asked for';
  end if;
  perform public.save_music_piece(track, '{"seconds": null}');
  if (select seconds is not null from public.music_pieces where track_id = track) then
    raise exception 'a track kept a length left to its score';
  end if;
  if (select sound_id is distinct from sound from public.music_pieces where track_id = track) then
    raise exception 'another change lost the track''s sound';
  end if;
  perform public.request_music_job(track, 'score', 'Slower');
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  if (select count(*) || max(note) from public.music_jobs where track_id = track and kind = 'score') <> '1Slower' then
    raise exception 'a score asked for again while it waits is not one job with the note';
  end if;

  job := public.claim_music_job(0.6);
  if job.kind <> 'score' then raise exception 'the score did not run: %', job; end if;
  if not public.finish_music_job(job.id, 'done', 'Written.', 0, 0.05, good) then raise exception 'a running job did not finish'; end if;
  if (select score <> good or sung <> public.music_score_sung(good) from public.music_pieces where track_id = track)
    or exists (select 1 from public.music_jobs where track_id = track and status = 'queued') then
    raise exception 'a written score was not kept, or something was made of it before it was read';
  end if;
  if public.music_score_words('{"sections": [{"words": []}, {"words": ["GOD", "alone"]}, {"words": ["Again"]}]}') <> E'GOD\nalone\n\nAgain'
    or public.music_score_words(good) <> '' then
    raise exception 'the words of a score were not read';
  end if;
  -- Lyrics given and then changed in the draft are never what the next one is held to.
  update public.music_pieces set words = 'Old words' where track_id = track;
  insert into public.music_jobs (track_id, kind, status, started_at) values (track, 'score', 'running', now()) returning * into job;
  perform public.finish_music_job(job.id, 'done', '', 0, 0, jsonb_set(good, '{sections,0,words}', '["New words"]'));
  if (select words from public.music_pieces where track_id = track) <> 'New words' then
    raise exception 'a score written left the lyrics of an earlier one to be sung';
  end if;
  update public.music_pieces set words = '', score = good, sung = false where track_id = track;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  perform public.request_music_job(track, 'take', '', 2);
  refused := false;
  begin perform public.request_music_job(track, 'take');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a take was asked for while one was being recorded'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  if (select string_agg(kind || note, ',' order by kind, id) from public.music_jobs where track_id = track and status = 'queued')
    <> 'takeSlower,takeSlower' then
    raise exception 'takes asked for did not come with the note alone';
  end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  perform public.request_music_job(track, 'cover');
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  update public.music_jobs set created_at = now() - interval '1 minute' where track_id = track and kind = 'cover';
  job := public.claim_music_job(0.4);
  if job.kind <> 'cover' then raise exception 'the first claim was %', job; end if;
  perform public.finish_music_job(job.id, 'done', '', 0, 0.01, jsonb_build_object('subject', 'A well', 'model', 'check',
    'path', 'tracks/' || track || '/a.png'));
  if (select cover_path from public.music_tracks where id = track) <> 'tracks/' || track || '/a.png' then
    raise exception 'a first cover was not shown';
  end if;

  job := public.claim_music_job(0.6, 1);
  if job.kind <> 'take' or job.seconds <> 90 then raise exception 'a take did not hold its length: %', job; end if;
  if (public.claim_music_job(0.6, 1)).id is not null then raise exception 'more takes ran at once than allowed'; end if;
  other := public.claim_music_job(0.6, 2);
  if other.id is null then raise exception 'a second take did not run'; end if;
  made := jsonb_build_object('id', take, 'plan', '{}'::jsonb, 'score', good, 'model', 'check', 'song_id', null,
    'audio_path', track || '/' || take || '.mp3', 'seconds', 90, 'peaks', '[0, 50, 100]'::jsonb);
  if not public.finish_music_job(job.id, 'done', '', 90, 0, made) then raise exception 'a take did not finish'; end if;
  if (select take_id from public.music_pieces where track_id = track) <> take
    or (select peaks[3] || note from public.music_takes where id = take) <> '100Slower' then
    raise exception 'a take was not kept with its note and chosen';
  end if;
  update public.music_jobs set started_at = now() - interval '1 hour' where id = other.id;
  insert into public.music_jobs (track_id, kind) values (track, 'take');
  insert into public.music_jobs (track_id, kind, note, created_at) values (track, 'score', '', now() - interval '1 minute');
  if (public.claim_music_job(0.99)).kind <> 'take' then raise exception 'writing ran past the month''s dollars, or held a take back'; end if;
  if (select status || seconds::integer from public.music_jobs where id = other.id) <> 'failed90' then
    raise exception 'a job left running did not fail with its hold kept';
  end if;
  if public.finish_music_job(other.id, 'done', '', 90, 0) then raise exception 'a failed job finished again'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.request_music_job(track, 'take', '', 1, take);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a take was changed that ElevenLabs did not keep'; end if;
  perform public.let_go_music_take(take, true);
  if (select take_id from public.music_pieces where track_id = track) is not null then raise exception 'a take let go stayed chosen'; end if;
  perform public.let_go_music_take(take, false);
  perform public.make_music_live(track, take, 'tracks/' || track || '/live.mp3', '');
  if not (select published and duration = 90 and released is not null from public.music_tracks where id = track) then
    raise exception 'a chosen take did not make its track live';
  end if;
  refused := false;
  begin perform public.let_go_music_take(take, true);
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'the take listeners hear was let go'; end if;
  perform public.cancel_music_jobs(track);

  -- A recording is added before anyone says who it is by, and is not heard until they do.
  upload := public.save_music_track(null, '{"title": "Gathering", "slug": "check-gathering", "rights": "permission", "rights_note": "By letter"}');
  perform public.save_music_track(upload, jsonb_build_object('audio_path', 'tracks/' || upload || '/a.mp3', 'duration', 60));
  refused := false;
  begin perform public.save_music_track(upload, '{"published": true}');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a track by no one was published'; end if;
  perform public.request_music_job(upload, 'cover', 'Lanterns');
  refused := false;
  begin perform public.request_music_job(upload, 'take');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a take was asked for of a track the studio did not make'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);

  -- What is made for a live track waits to be chosen.
  update public.music_studio set monthly_dollars = 500;
  delete from public.music_jobs where status = 'queued';
  insert into public.music_jobs (track_id, kind, status, started_at) values (track, 'take', 'running', now()) returning * into job;
  perform public.finish_music_job(job.id, 'done', '', 90, 0, made || jsonb_build_object('id', later, 'audio_path', track || '/' || later || '.mp3'));
  insert into public.music_jobs (track_id, kind, status, started_at) values (track, 'cover', 'running', now()) returning * into job;
  perform public.finish_music_job(job.id, 'done', '', 0, 0, jsonb_build_object('subject', 'Rain', 'model', 'check', 'path', 'tracks/' || track || '/b.png'));
  if (select take_id from public.music_pieces where track_id = track) <> take
    or (select cover_path from public.music_tracks where id = track) <> 'tracks/' || track || '/a.png'
    or (select count(*) from public.music_covers where track_id = track) <> 2 then
    raise exception 'what listeners have changed without a person choosing it';
  end if;
  -- The cover worn stays; one not worn is taken out and says where its file is.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.remove_music_cover((select id from public.music_covers where path = 'tracks/' || track || '/a.png'));
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'the cover a track wears was removed'; end if;
  if public.remove_music_cover((select id from public.music_covers where path = 'tracks/' || track || '/b.png')) <> 'tracks/' || track || '/b.png' then
    raise exception 'a cover removed did not say where its file is';
  end if;
  if (select count(*) from public.music_covers where track_id = track) <> 1 then raise exception 'a cover was not removed'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  perform public.request_music_sound(other_sound, 'Slow');
  perform public.request_music_sound(other_sound, 'Warm');
  second := public.start_music_track('A beat', 'A beat', 'check-a-beat', artist, p_sung => true, p_named => true, p_words => ' GOD ', p_seconds => 60, p_voice => 'female');
  if (select titled is not null or words <> 'GOD' or voice <> 'female' or seconds <> 60 or not sung from public.music_pieces where track_id = second) then
    raise exception 'what a person set before a track is made was not kept';
  end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  -- What a removed track cost stays in the month, and what was still being made of it goes nowhere.
  update public.music_jobs set status = 'running', started_at = now(), cost_usd = 0.4 where track_id = second returning * into job;
  spent := (public.music_studio_state()->>'dollars')::numeric;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  perform public.remove_music_track(second);
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  if (public.music_studio_state()->>'dollars')::numeric <> spent then raise exception 'a track removed took what it cost out of the month'; end if;
  if public.finish_music_job(job.id, 'done', '', 0, 0.4, '{}') then raise exception 'something was made of a track removed'; end if;
  if (select count(*) || max(note) from public.music_jobs where sound_id = other_sound) <> E'1Slow\nWarm' then
    raise exception 'a sound asked for twice is not one job with both notes';
  end if;
  job := public.claim_music_job(0.6);
  perform public.finish_music_job(job.id, 'done', '', 0, 0.02, '{"description": "Close and wet", "wanted": ["brushes"],
    "refused": [], "tempo_low": 60, "tempo_high": 70, "look": "Wet slate"}');
  if (select s.artist || s.work || s.wanted[1] || s.tempo_high || s.look from public.music_sounds s where s.id = other_sound) <> 'Check oneRainbrushes70Wet slate' then
    raise exception 'a drafted sound was not kept';
  end if;

  -- The draft is heard: two samples, half a minute each, and neither is the sound's until one is kept.
  if (select count(*) || max(note) from public.music_jobs where sound_id = other_sound and kind = 'sample' and status = 'queued') <> E'2Slow\nWarm' then
    raise exception 'a drafted sound did not ask for its samples';
  end if;
  job := public.claim_music_job(0.6);
  if job.kind <> 'sample' or job.seconds <> 30 or job.cost_usd <> 0 then raise exception 'a sample did not hold its half minute: %', job; end if;
  made := jsonb_build_object('id', take, 'plan', '{}'::jsonb, 'styles', '["brushes"]'::jsonb, 'model', 'check', 'song_id', 'one',
    'audio_path', other_sound || '/' || take || '.mp3', 'seconds', 30, 'peaks', '[1]'::jsonb);
  perform public.finish_music_job(job.id, 'done', '', 30, 0, made);
  job := public.claim_music_job(0.6);
  perform public.finish_music_job(job.id, 'done', '', 30, 0, made || jsonb_build_object('id', later, 'song_id', null,
    'audio_path', other_sound || '/' || later || '.mp3'));
  if (select count(*) filter (where kept) || '/' || count(*) from public.music_samples where sound_id = other_sound) <> '0/2' then
    raise exception 'a sample was not added, or was kept before a person kept it';
  end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', plain, 'role', 'authenticated')::text, true);
  refused := false;
  begin perform public.judge_music_sample(take, 'kept');
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'a contributor without the grant kept a sample'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  perform public.judge_music_sample(take, 'kept');
  refused := false;
  begin perform public.judge_music_sample(later, 'kept');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a sample ElevenLabs did not keep was kept'; end if;
  perform public.judge_music_sample(later, 'gone');
  refused := false;
  begin perform public.add_music_sample(other_sound, sound || '/' || later || '.mp3');
  exception when raise_exception then refused := true; end;
  if not refused then raise exception 'a recording was taken from another sound''s folder'; end if;
  perform public.add_music_sample(other_sound, other_sound || '/' || track || '.m4a');
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  job := public.claim_music_job(0.6);
  if job.kind <> 'hear' or job.cost_usd <> 0 or job.audio_path is null then raise exception 'a recording was not listened to: %', job; end if;
  perform public.finish_music_job(job.id, 'done', '', 0, 0, made || jsonb_build_object('id', track, 'song_id', 'two', 'audio_path', job.audio_path));
  if (select count(*) from public.music_samples where sound_id = other_sound and kept and id in (take, track)) <> 2
    or not exists (select 1 from public.music_jobs where sound_id = other_sound and kind = 'sound' and status = 'queued' and takes = 2) then
    raise exception 'a recording brought to a sound was not kept and the sound drafted from it';
  end if;

  -- Its tracks take turns with what it kept, sung where they are given words, and a sample let go is followed no longer.
  update public.music_jobs set status = 'cancelled' where status = 'queued';
  for i in 1..2 loop
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
    second := public.start_music_track('Rain ' || i, 'Rain', 'check-rain-' || i, artist, other_sound, p_sung => true, p_words => 'GOD');
    execute 'reset role';
    perform set_config('request.jwt.claims', '', true);
    update public.music_jobs set status = 'cancelled' where track_id = second;
    insert into public.music_jobs (track_id, kind) values (second, 'score');
    job := public.claim_music_job(0.6);
    if job.track_id is distinct from second then raise exception 'the score waiting was not claimed: %', job; end if;
    update public.music_jobs set status = 'done' where id = job.id;
  end loop;
  if (select count(distinct sample_id) || '/' || bool_or(sung) || max(words) from public.music_pieces where said in ('Rain 1', 'Rain 2') and sound_id = other_sound) <> '2/trueGOD' then
    raise exception 'two tracks in a sound followed one sample while another waited, or one lost its words';
  end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', granted, 'role', 'authenticated')::text, true);
  perform public.save_music_piece(second, '{"sound_id": null, "sung": true, "voice": "male", "words": "GOD"}');
  if (select sample_id is not null or voice <> 'male' or not sung or words <> 'GOD' from public.music_pieces where track_id = second) then
    raise exception 'a track out of its sound kept its sample, or was not sung when asked';
  end if;
  perform public.save_music_piece(second, jsonb_build_object('sound_id', sound));
  if (select not sung or words <> 'GOD' from public.music_pieces where track_id = second) then
    raise exception 'a track given a sound lost its words';
  end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);

  raise notice 'the studio holds: a line becomes a track by grant, its limit by admins, its queue by the service within the month';
end $$;
rollback;
