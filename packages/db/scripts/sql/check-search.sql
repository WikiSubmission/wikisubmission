-- The verse and appendix cases use the loaded content. They compare results with each other
-- or with a direct scan of the same data, so a content edit can change the answers. The library
-- case makes its own indexed passage.
do $$
declare
  best_ranked integer;
  best_all integer;
  total_ranked bigint;
  total_all bigint;
  n bigint;
  m bigint;
begin
  -- The ranked search returns the best matches in the whole book, not the best of the first
  -- rows in verse order. "mercy" matches more than a hundred verses; the top score the function
  -- returns must equal the top score a brute-force pass finds: the phrase, then 10 for each time
  -- the word stands whole.
  select max(score), max(total) into best_ranked, total_ranked
    from public.search_quran(array['mercy'], 'mercy', 'english', 'verses', null, 100);
  select max(
      (case when public.search_fold(english) like '%mercy%' then 100 else 0 end)
      + 10 * regexp_count(public.search_fold(english), '\mmercy\M')
    ), count(*)
    into best_all, total_all
    from public.quran_verses where public.search_fold(english) like '%mercy%';
  if total_all <= 100 then
    raise exception 'the check needs a query with more than 100 matches; mercy has %', total_all;
  end if;
  if best_ranked is distinct from best_all or total_ranked is distinct from total_all then
    raise exception 'search ranking is off: top % of % ranked, top % of % in all', best_ranked, total_ranked, best_all, total_all;
  end if;

  -- Best first, and a tie in the book's order.
  select count(*) into n
  from (
    select score, chapter_number, verse_number,
      lag(score) over w as prev_score, lag(chapter_number) over w as prev_chapter, lag(verse_number) over w as prev_verse
    from (
      select *, row_number() over () as i
      from public.search_quran(array['god'], 'god', 'english', 'verses', null, 500)
    ) r
    window w as (order by i)
  ) s
  where score > prev_score
     or (score = prev_score and (chapter_number, verse_number) < (prev_chapter, prev_verse));
  if n <> 0 then raise exception 'search answers % rows out of order', n; end if;

  -- The whole phrase outranks its words apart: every verse that holds it, and only those, scores
  -- the phrase's hundred.
  select count(*) into n
  from public.search_quran(array['most', 'merciful'], 'most merciful', 'english', 'verses', null, 500)
  where (score >= 100) <> (public.search_fold(body) like '%most merciful%');
  if n <> 0 then raise exception 'the phrase bonus is wrong for % verses of "most merciful"', n; end if;

  -- A word scores where it stands whole, and a one-letter word scores nothing, so "a" beside
  -- "god" leaves every verse's score as "god" alone gives it (the phrase, which would favor
  -- verses that say "a god", is one no verse holds).
  select count(*), count(*) filter (where x.score <> y.score) into m, n
  from public.search_quran(array['a', 'god'], 'qx', 'english', 'verses', null, 500) x
  join public.search_quran(array['god'], 'qx', 'english', 'verses', null, 500) y
    using (chapter_number, verse_number);
  if m = 0 or n <> 0 then
    raise exception 'the letter a changes the score of % of % verses that say god', n, m;
  end if;

  -- One sura narrows the answer and never widens it.
  select count(*) filter (where chapter_number <> 2), max(total) into n, m
    from public.search_quran(array['god'], 'god', 'english', 'verses', 2, 500);
  if n <> 0 then raise exception 'a search in sura 2 answered % verses of other suras', n; end if;
  select max(total) into total_all from public.search_quran(array['god'], 'god', 'english', 'verses', null, 1);
  if m is null or m >= total_all then
    raise exception 'sura 2 holds % of the % verses that say god', m, total_all;
  end if;

  -- LIKE's wildcards are letters to a reader, and a list with no real word finds nothing.
  select count(*) into n from public.search_quran(array['%'], '%', 'english', 'verses', null, 5);
  if n <> 0 then raise exception 'a search for %% answered % verses', n; end if;
  select count(*) into n from public.search_quran(array['_'], '_', 'english', 'verses', null, 5);
  if n <> 0 then raise exception 'a search for _ answered % verses', n; end if;
  select count(*) into n from public.search_quran(array[''], '', 'english', 'verses', null, 5);
  if n <> 0 then raise exception 'a search for nothing answered % verses', n; end if;

  -- A typed apostrophe finds the book's curly one, and the Turkish i in any case finds the text's
  -- capitals: the French text sets l’homme, the Turkish TANRI.
  select max(total) into n from public.search_quran(array['l''homme'], 'l''homme', 'french', 'verses', null, 1);
  select max(total) into m from public.search_quran(array[U&'l\2019homme'], U&'l\2019homme', 'french', 'verses', null, 1);
  if n is null or n is distinct from m then
    raise exception 'l''homme finds % French verses and l’homme %', n, m;
  end if;
  select max(total) into n from public.search_quran(array['tanrı'], 'tanrı', 'turkish', 'verses', null, 1);
  select max(total) into m from public.search_quran(array['TANRI'], 'TANRI', 'turkish', 'verses', null, 1);
  if n is null or n is distinct from m then
    raise exception 'tanrı finds % Turkish verses and TANRI %', n, m;
  end if;

  -- The appendix search clamps past twelve words, as the verse search does, and answers in
  -- reading order: the introduction, then the appendices by number, each one's blocks as they fall.
  select count(*) into n from public.search_quran_documents(array_fill('god'::text, array[13]), 'god', 500);
  select count(*) into m from public.search_quran_documents(array['god'], 'god', 500);
  if m = 0 or n <> m then
    raise exception 'thirteen words find % blocks and one finds %', n, m;
  end if;
  select count(*) into n
  from (
    select d.position as doc, r.block,
      lag(d.position) over w as prev_doc, lag(r.block) over w as prev_block
    from (
      select *, row_number() over () as i
      from public.search_quran_documents(array['god'], 'god', 500)
    ) r
    join public.quran_documents d on d.key = r.document
    window w as (order by r.i)
  ) s
  where (doc, block) < (prev_doc, prev_block);
  if n <> 0 then raise exception 'the appendix search answers % blocks out of reading order', n; end if;
  select count(*) into n from public.search_quran_documents(array[''], '', 5);
  if n <> 0 then raise exception 'an appendix search for nothing answered % blocks', n; end if;

  -- A word in quotes stands whole: "read" finds fewer verses than read, every one of them with
  -- read as a word of its own, and the appendix search reads the quotes the same way.
  select max(total) into n from public.search_quran(array['"read"'], '"read"', 'english', 'verses', null, 1);
  select max(total) into m from public.search_quran(array['read'], 'read', 'english', 'verses', null, 1);
  if n is null or n = 0 or m is null or n >= m then
    raise exception '"read" finds % verses and read finds %', n, m;
  end if;
  select count(*) into n
    from public.search_quran(array['"read"'], '"read"', 'english', 'verses', null, 500)
    where public.search_fold(body) !~ '\mread\M';
  if n <> 0 then raise exception '% verses answered for "read" lack it as a whole word', n; end if;
  select count(*) into n from public.search_quran(array['"'], '"', 'english', 'verses', null, 5);
  if n <> 0 then raise exception 'a search for a quote alone answered % verses', n; end if;
  select count(*) into n
    from public.search_quran_documents(array['"read"'], '"read"', 500)
    where public.search_fold(body) !~ '\mread\M';
  if n <> 0 then raise exception '% blocks answered for "read" lack it as a whole word', n; end if;
  select count(*) into n from public.search_quran_documents(array['"read"'], '"read"', 500);
  select count(*) into m from public.search_quran_documents(array['read'], 'read', 500);
  if n = 0 or n >= m then raise exception '"read" finds % blocks and read finds %', n, m; end if;

  raise notice 'search ranks the whole book: top score % across % matches, phrase first, words whole, quoted words whole alone, folded, clamped', best_all, total_ranked;
end
$$;

-- The library's word half wants every word it keeps, so the ai service hands it the subject alone
-- (SearchOptions.words) and embeds the question for the meaning half. "What does the Quran say
-- about mercy?" asks the word half for quran & say & mercy, which a passage on mercy seldom holds.
-- A passage in a source of its own, rolled back with it, is found by its subject and by no
-- question the service builds around it.
begin;

insert into public.ai_sources (id, kind, title) values ('check-search', 'file', 'Check');
insert into public.ai_documents (source_id, key, title, content_hash)
  values ('check-search', 'check', 'Check', 'check');
insert into public.ai_passages (document_id, position, body, content_hash)
  select id, 0, 'His mercy encompasses all things.', 'check'
  from public.ai_documents where source_id = 'check-search';

insert into public.library_shelves(slug,title) values ('check-search-shelf','Check');
insert into public.library_works(slug,shelf_id,source_id,source_key,title,format,status,access,ai_allowed)
  select source_id || '-' || key,(select id from public.library_shelves where slug = 'check-search-shelf'),
    source_id,key,'Check','document','published','public',true
  from public.ai_documents where source_id = 'check-search';
update public.ai_documents d set library_work_id = w.id
  from public.library_works w
  where d.source_id = 'check-search' and w.source_id = d.source_id and w.source_key = d.key;

do $$
declare
  passage constant uuid := (
    select p.id from public.ai_passages p
    join public.ai_documents d on d.id = p.document_id
    where d.source_id = 'check-search'
  );
  hits uuid[];
  question text;
begin
  select array_agg(passage_id) into hits
  from public.search_ai_library('mercy', null, 8, array['check-search']);
  if hits is distinct from array[passage] then
    raise exception 'the library''s words find % for mercy, not the passage on it', hits;
  end if;

  -- The overview's question (tasks.ts asQuestion) and a theme page's (KINDS.theme).
  foreach question in array array[
    'What does the Quran say about "mercy"?',
    'What does the Quran teach about mercy?'
  ] loop
    select array_agg(passage_id) into hits
    from public.search_ai_library(question, null, 8, array['check-search']);
    if hits is not null then
      raise exception 'the library''s words found % for "%", so they no longer want every word; revisit SearchOptions.words', hits, question;
    end if;
  end loop;

  -- The indexer clears a document's hash as it begins to rewrite its passages and stamps it last,
  -- so one with no hash is part old and part new, and the search leaves it out.
  update public.ai_documents set content_hash = '' where source_id = 'check-search';
  select array_agg(passage_id) into hits
  from public.search_ai_library('mercy', null, 8, array['check-search']);
  if hits is not null then
    raise exception 'the library''s search answers % from a document with no hash', hits;
  end if;

  raise notice 'the library''s words find a passage by its subject, not by a question built around it, and never in a document being written';
end
$$;

rollback;

-- The reader's search (search_library) wants any of the words, not every one: a reader types a
-- phrase or a question. A document holding them all ranks first and says so, each document comes
-- back once with its places in reading order, and the words it matched are marked. Two documents of their
-- own, rolled back with them.
begin;

insert into public.ai_sources (id, kind, title) values ('check-reader', 'file', 'Check');
insert into public.ai_documents (source_id, key, title, content_hash)
  values ('check-reader', 'both', 'Both', 'check'), ('check-reader', 'one', 'One', 'check');
insert into public.ai_passages (document_id, position, body, content_hash)
  select d.id, v.position, v.body, 'check'
  from public.ai_documents d
  join (values
    ('both', 0, 'His mercy encompasses all things.'),
    ('both', 1, 'Mercy and patience go together.'),
    ('one', 0, 'Patience alone is named here.')
  ) as v(key, position, body) on v.key = d.key
  where d.source_id = 'check-reader';

insert into public.library_shelves(slug,title) values ('check-reader-shelf','Check') on conflict (slug) do nothing;
insert into public.library_works(slug,shelf_id,source_id,source_key,title,format,status,access,ai_allowed)
  select source_id || '-' || key,(select id from public.library_shelves where slug = 'check-reader-shelf'),
    source_id,key,'Check','document','published','public',true
  from public.ai_documents where source_id = 'check-reader';
update public.ai_documents d set library_work_id = w.id
  from public.library_works w
  where d.source_id = 'check-reader' and w.source_id = d.source_id and w.source_key = d.key;

do $$
declare
  keys text[];
  first_places jsonb;
begin
  select array_agg(document_key order by score desc), (array_agg(places order by score desc))[1]
    into keys, first_places
    from public.search_library('mercy patience', null, array['check-reader'], 10, 3);
  if keys is distinct from array['both', 'one'] then
    raise exception 'the reader''s search answers % for "mercy patience", not both then one', keys;
  end if;
  -- It says which documents hold every word, so the service can mix the sources among them.
  select array_agg(document_key order by document_key) into keys
    from public.search_library('mercy patience', null, array['check-reader'], 10, 3)
    where whole;
  if keys is distinct from array['both'] then
    raise exception 'the reader''s search says % hold every word of "mercy patience", not both alone', keys;
  end if;
  if jsonb_array_length(first_places) <> 2
     or first_places->0->>'text' not like '%' || chr(10214) || 'mercy' || chr(10215) || '%' then
    raise exception 'the reader''s search gives the first document''s places as %', first_places;
  end if;
  -- A passage written as the indexer writes it, naming only its document, carries its source, so
  -- the meaning half can filter the vector index by it.
  if exists (
    select 1 from public.ai_passages p
    join public.ai_documents d on d.id = p.document_id
    where d.source_id = 'check-reader' and p.source_id is distinct from d.source_id
  ) then
    raise exception 'a passage does not carry its document''s source';
  end if;

  -- An excluded word rules a passage out, and is never what widens the search.
  select array_agg(document_key order by score desc) into keys
    from public.search_library('mercy patience -alone', null, array['check-reader'], 10, 3);
  if keys is distinct from array['both'] then
    raise exception 'the reader''s search answers % for "mercy patience -alone", not both alone', keys;
  end if;

  -- Words ask for the documents holding every one first, however far a part match outscores
  -- them; without asking, the better score comes first.
  update public.ai_passages p set quality = 0.01
    from public.ai_documents d
    where d.id = p.document_id and d.source_id = 'check-reader' and d.key = 'both';
  select array_agg(document_key) into keys
    from public.search_library('mercy patience', null, array['check-reader'], 1, 3);
  if keys is distinct from array['one'] then
    raise exception 'the reader''s search answers % for "mercy patience" by score, not one', keys;
  end if;
  select array_agg(document_key) into keys
    from public.search_library('mercy patience', null, array['check-reader'], 1, 3, null, null, true);
  if keys is distinct from array['both'] then
    raise exception 'the reader''s search answers % for "mercy patience" holding every word first, not both', keys;
  end if;

  -- A document with no hash is being written, or was left part written, and is left out.
  update public.ai_documents set content_hash = '' where source_id = 'check-reader' and key = 'one';
  select array_agg(document_key) into keys
    from public.search_library('patience', null, array['check-reader'], 10, 3);
  if keys is distinct from array['both'] then
    raise exception 'the reader''s search answers % for "patience" with one document unfinished, not both alone', keys;
  end if;

  raise notice 'the reader''s search wants any word, ranks all of them first and says which hold them, puts those holding every word first when asked, excludes what it is told to, gives each document once with its places, and leaves out one being written';
end
$$;

rollback;

-- A verse comes back whole, however long, its words marked throughout; its footnote, a passage
-- of its own, is a window around the match, cut where the note goes on.
begin;

insert into public.ai_sources (id, kind, title) values ('check-verse', 'quran', 'Check');
insert into public.ai_documents (source_id, key, title, content_hash)
  values ('check-verse', 'sura', 'Sura', 'check');
insert into public.ai_passages (document_id, position, body, meta, content_hash)
  select d.id, v.position, v.body, v.meta::jsonb, 'check'
  from public.ai_documents d
  cross join (values
    (0, 'Opening ' || repeat('word ', 80) || 'and His mercy closes the verse.', '{}'),
    (1, 'Opening ' || repeat('note ', 80) || 'and mercy again ' || repeat('note ', 80) || 'end.',
      '{"footnote": true}')
  ) as v(position, body, meta)
  where d.source_id = 'check-verse';

insert into public.library_shelves(slug,title) values ('check-reader-shelf','Check') on conflict (slug) do nothing;
insert into public.library_works(slug,shelf_id,source_id,source_key,title,format,status,access,ai_allowed)
  select source_id || '-' || key,(select id from public.library_shelves where slug = 'check-reader-shelf'),
    source_id,key,'Check','document','published','public',true
  from public.ai_documents where source_id = 'check-verse';
update public.ai_documents d set library_work_id = w.id
  from public.library_works w
  where d.source_id = 'check-verse' and w.source_id = d.source_id and w.source_key = d.key;

do $$
declare
  verse text;
  note text;
begin
  select max(p->>'text') filter (where coalesce(p->'meta'->>'footnote', '') <> 'true'),
    max(p->>'text') filter (where p->'meta'->>'footnote' = 'true')
    into verse, note
    from public.search_library('mercy', null, array['check-verse'], 10, 3) r,
      jsonb_array_elements(r.places) p;
  if verse is distinct from 'Opening ' || repeat('word ', 80) || 'and His ' || chr(10214) || 'mercy'
      || chr(10215) || ' closes the verse.' then
    raise exception 'the reader''s search cuts a verse to %', verse;
  end if;
  if note not like '... %' || chr(10214) || 'mercy' || chr(10215) || '% ...' then
    raise exception 'the reader''s search gives a long footnote as %', note;
  end if;
  raise notice 'the reader''s search gives a verse whole and a long footnote as a window';
end
$$;

rollback;

-- A line typed as remembered finds what holds it word for word before anything nearer in
-- meaning, however much more its shelf weighs: a verse on a shelf weighed three times, as near to
-- the query as can be, and an issue whose other page is about something else. Two words are
-- keywords, not a line, and leave relevance alone. The assistant's search lifts the same passage.
begin;

insert into public.ai_sources (id, kind, title) values
  ('check-exact-verse', 'quran', 'Check'), ('check-exact-issue', 'file', 'Check');
insert into public.ai_documents (source_id, key, title, content_hash)
  values ('check-exact-verse', 'sura', 'Sura', 'check'), ('check-exact-issue', 'issue', 'Issue', 'check');
insert into public.ai_passages (document_id, position, body, embedding, content_hash)
  select d.id, v.position, v.body,
    (array_fill(0::real, array[v.axis - 1]) || array[1::real] || array_fill(0::real, array[768 - v.axis]))::extensions.vector,
    'check'
  from public.ai_documents d
  join (values
    ('check-exact-verse', 0, 'God is doing everything, and God has charged the angels.', 1),
    ('check-exact-issue', 0, 'The first page speaks of the conference and of God.', 3),
    ('check-exact-issue', 1, 'During the last nineteen years, God has charged me with the unveiling of the miracle. Who is the messenger of the covenant?', 2)
  ) as v(source, position, body, axis) on v.source = d.source_id;

insert into public.library_shelves(slug,title,ai_weight) values ('check-exact-heavy','Check',3), ('check-exact-light','Check',1);
insert into public.library_works(slug,shelf_id,source_id,source_key,title,format,status,access,ai_allowed)
  select source_id || '-' || key,
    (select id from public.library_shelves where slug = case when source_id = 'check-exact-verse' then 'check-exact-heavy' else 'check-exact-light' end),
    source_id,key,'Check','document','published','public',true
  from public.ai_documents where source_id in ('check-exact-verse', 'check-exact-issue');
update public.ai_documents d set library_work_id = w.id
  from public.library_works w
  where d.source_id in ('check-exact-verse', 'check-exact-issue') and w.source_id = d.source_id and w.source_key = d.key;

do $$
declare
  near constant extensions.vector := (array[1::real] || array_fill(0::real, array[767]))::extensions.vector;
  sources constant text[] := array['check-exact-verse', 'check-exact-issue'];
  keys text[];
  exacts boolean[];
  first_places jsonb;
  passages text[];
begin
  select array_agg(document_key order by exact desc, score desc), array_agg(exact order by exact desc, score desc),
      (array_agg(places order by exact desc, score desc))[1]
    into keys, exacts, first_places
    from public.search_library('God has charged me with', near, sources, 10, 1);
  if keys is distinct from array['issue', 'sura'] or exacts is distinct from array[true, false] then
    raise exception 'the reader''s search answers % (%) for a line, not the issue that holds it first', keys, exacts;
  end if;
  if first_places->0->>'text' not like '%' || chr(10214) || 'charged' || chr(10215) || ' me with%' then
    raise exception 'the reader''s search shows the issue''s line as %', first_places;
  end if;

  select array_agg(document_key order by score desc) into keys
    from public.search_library('God charged', near, sources, 10, 1);
  if keys[1] is distinct from 'sura' then
    raise exception 'two words were read as a line: %', keys;
  end if;

  select array_agg(body order by score desc) into passages
    from public.search_ai_library('God has charged me with', near, 8, sources);
  if passages[1] not like '%has charged me with%' then
    raise exception 'the assistant''s search leads with % for a line', passages[1];
  end if;

  -- A question the issue asks in passing is a question still, unless it is quoted.
  select array_agg(document_key order by exact desc, score desc), array_agg(exact order by exact desc, score desc)
    into keys, exacts
    from public.search_library('Who is the messenger of the covenant?', near, sources, 10, 1);
  if keys[1] is distinct from 'sura' or true = any(exacts) then
    raise exception 'a question was read as a line: % (%)', keys, exacts;
  end if;
  select array_agg(body order by score desc) into passages
    from public.search_ai_library('who is the messenger of the covenant', near, 8, sources);
  if passages[1] like '%messenger of the covenant%' then
    raise exception 'the assistant''s search read a question as a line: %', passages[1];
  end if;
  select array_agg(document_key order by exact desc, score desc) into keys
    from public.search_library('"who is the messenger of the covenant"', near, sources, 10, 1);
  if keys[1] is distinct from 'issue' then
    raise exception 'a quoted question was not read as a line: %', keys;
  end if;

  -- A document gives two passages at most across the library, and all it has when it is the one
  -- work asked of.
  insert into public.ai_passages(document_id, position, body, locator, content_hash)
    select id, n, 'God has charged me, part ' || n, 'Page ' || n, 'check-exact-' || n
    from public.ai_documents cross join generate_series(2, 4) n where source_id = 'check-exact-issue';
  if (select count(*) from public.search_ai_library('God charged me', null, 8, array['check-exact-issue'])) <> 2 then
    raise exception 'one document gives more than two passages to a search of the library';
  end if;
  if (select count(*) from public.search_ai_library('God charged me', null, 8, p_only_work => (
      select library_work_id from public.ai_documents where source_id = 'check-exact-issue'))) < 4 then
    raise exception 'a search of one work is held to two of its passages';
  end if;

  raise notice 'a line held word for word leads both searches; two words or a question do not make one';
end
$$;

rollback;

-- Search folds text as the site's highlighting and both apps' searches do: the cases are theirs
-- too (packages/reader/src/search-fold.json), so a change to one side fails here or there.
select set_config('ws.fold_cases', :'fold_cases', false) \gset
do $$
declare
  c jsonb;
begin
  for c in select * from jsonb_array_elements(current_setting('ws.fold_cases')::jsonb -> 'cases') loop
    if public.search_fold(c->>'text') is distinct from c->>'folded' then
      raise exception 'search_fold(%) is %, not % (%)', c->>'text', public.search_fold(c->>'text'), c->>'folded', c->>'why';
    end if;
  end loop;
end $$;
