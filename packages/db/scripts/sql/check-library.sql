-- Synthetic shelves and works: direct edits, publication, roles, imports and search. Leaves nothing.
begin;
insert into auth.users(id,email,aud,role,instance_id) values
  ('00000000-0000-4000-8000-000000000071','library-contributor@check.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000072','library-admin@check.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000073','library-developer@check.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'contributor' where id = '00000000-0000-4000-8000-000000000071';
insert into public.contribution_grants (profile_id, concern) values
  ('00000000-0000-4000-8000-000000000071', 'library'),
  ('00000000-0000-4000-8000-000000000071', 'library-positions');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000072';
update public.profiles set role = 'developer' where id = '00000000-0000-4000-8000-000000000073';
insert into public.ai_sources (id, kind, title) values ('check-library-book', 'book', 'Library check');
insert into public.ai_sources (id, kind, title) values ('check-library-newsletter', 'newsletter', 'Library check');

-- A contributor shelves, adds and edits a work, and its changes apply at once.
do $$
declare section uuid; series uuid; w uuid; n integer; denied boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  section := public.save_library_shelf('{"slug":"check-archives","title":"Check archives"}');
  series := public.save_library_shelf(jsonb_build_object('slug','check-talks','title','Check talks','parent',section));
  w := public.save_library_work(jsonb_build_object('slug','library-check','title','A talk','format','recording','shelf',series));
  perform public.save_library_part(w,(select revision from public.library_works where id = w),-1,'{"body":"First words","location_kind":"time","start_seconds":12}');
  denied := false;
  begin perform public.save_library_work('{"title":"Stale edit"}', p_work => w, p_revision => 1);
  exception when others then
    if sqlerrm not like '%changed since%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a stale edit was saved'; end if;
  perform public.save_library_work('{"author":"Sample speaker","published_on":"1988-03-01"}', p_work => w, p_revision => (select revision from public.library_works where id = w));
  if (select author from public.library_catalog where id = w) <> 'Sample speaker' then raise exception 'an edit did not apply'; end if;
  if not exists (select 1 from public.library_authors a join public.library_work_authors m on m.author_id = a.id where m.work_id = w and a.slug = 'sample-speaker') then raise exception 'a credit by name made no author record'; end if;
  perform public.save_library_work('{"author":"Sample Speaker"}', p_work => w, p_revision => (select revision from public.library_works where id = w));
  perform public.save_library_shelf('{"sort":"custom"}', p_id => series, p_revision => (select revision from public.library_shelves where id = series));
  if (select visibility from public.library_shelves where id = section) <> 'visible' or not (select listed from public.library_shelves where id = section) then raise exception 'a new shelf is visible'; end if;
  perform public.save_library_shelf('{"visibility":"reduced"}', p_id => section, p_revision => (select revision from public.library_shelves where id = section));
  if not (select listed from public.library_shelves where id = section) then raise exception 'a reduced shelf stays on the Library''s pages for older builds'; end if;
  perform public.save_library_shelf('{"visibility":"hidden"}', p_id => section, p_revision => (select revision from public.library_shelves where id = section));
  if (select listed from public.library_shelves where id = section) then raise exception 'a shelf can be taken off the Library''s pages'; end if;
  denied := false;
  begin perform public.save_library_shelf('{"visibility":"gone"}', p_id => section, p_revision => (select revision from public.library_shelves where id = section));
  exception when check_violation then denied := true;
  end;
  if not denied then raise exception 'a shelf took a visibility that is none of the three'; end if;
  perform public.save_library_shelf('{"visibility":"visible"}', p_id => section, p_revision => (select revision from public.library_shelves where id = section));
  perform public.reorder_library_works(series, array[w], 3);
  denied := false;
  begin perform public.set_library_shelf_ai(series, false, null, false);
  exception when others then
    if sqlerrm not like '%only an admin%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a contributor set what answers'; end if;
  if (select position from public.library_works where id = w) <> 3 then raise exception 'a dragged work did not take its place'; end if;
  if (select count(*) from public.library_authors where slug = 'sample-speaker') <> 1 then raise exception 'the same name made a second author'; end if;

  -- A contributor asks for a recording to be hosted; the ask is kept with its moment, once.
  denied := false;
  begin perform public.request_library_hosting(w, 1);
  exception when others then
    if sqlerrm not like '%changed since%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a stale hosting request was kept'; end if;
  perform public.request_library_hosting(w, (select revision from public.library_works where id = w));
  if (select meta ->> 'host_requested' from public.library_works where id = w) is null then raise exception 'the hosting request was not kept'; end if;

  -- Listed at once; AI use is an admin's, and needs text.
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  select count(*) into n from public.library_text_parts where work_id = w;
  if n <> 1 then raise exception 'a reader cannot read a new published work'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  denied := false;
  begin perform public.set_library_publication(w,(select revision from public.library_works where id = w),'published','public',true);
  exception when others then
    if sqlerrm not like '%only an admin%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a contributor allowed AI use'; end if;
  perform public.set_library_publication(w,(select revision from public.library_works where id = w),'unlisted','public',false);
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  select count(*) into n from public.library_works where id = w;
  if n <> 0 then raise exception 'an unlisted work was shown to a reader'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000072"}',true);
  perform public.set_library_publication(w,(select revision from public.library_works where id = w),'published','staff',true);
  perform public.set_library_ai_preface(w,(select revision from public.library_works where id = w),'  Read as a summary.  ');
  if (select ai_preface from public.library_works where id = w) <> 'Read as a summary.' then raise exception 'the AI preface was not kept'; end if;
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  select count(*) into n from public.library_text_parts where work_id = w;
  if n <> 0 then raise exception 'staff-only text leaked'; end if;

  -- Shelves with works stay; removing a work is a developer's.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  denied := false;
  begin perform public.remove_library_shelf(series);
  exception when others then
    if sqlerrm not like '%only an empty shelf%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a shelf with works was removed'; end if;
  select count(*) into n from public.library_counts('a talk') c where c.shelf_id = series;
  if n <> 1 then raise exception 'library counts missed a search match'; end if;
  -- Each word is found on its own, in any order.
  select count(*) into n from public.library_counts('talk a') c where c.shelf_id = series;
  if n <> 1 then raise exception 'library counts missed the words in another order'; end if;
  select coalesce(sum(c.total), 0) into n from public.library_counts('talk nowhere') c where c.shelf_id = series;
  if n <> 0 then raise exception 'library counts found a work missing one of the words'; end if;
  denied := false;
  begin perform public.remove_library_work(w);
  exception when others then
    if sqlerrm not like '%only a developer%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a contributor removed a work'; end if;
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000073"}',true);
  perform public.remove_library_work(w);
  perform public.remove_library_shelf(series);
  execute 'reset role';
end $$;

-- A repeated import neither duplicates a work nor undoes edits; a changed source replaces its text
-- and keeps how it is published. Search keeps to the work asked for.
do $$
declare source text; w uuid; again uuid; document uuid; n integer;
  data jsonb := '{"slug":"library-import-check","title":"Import fixture","format":"book","import_hash":"check-v1",
    "shelf":{"section":{"slug":"check-books","title":"Check books"}},
    "parts":[{"position":0,"body":"Distinctive library check words","location_kind":"page","page":"1"}],
    "resources":[{"kind":"pdf","storage_path":"check/import.pdf","file_hash":"check-file","media_type":"application/pdf"}]}';
begin
  source := 'check-library-book';
  w := public.import_library_work(source,'check-repeat',data);
  again := public.import_library_work(source,'check-repeat',data);
  if w <> again then raise exception 'a repeat import made a second work'; end if;
  if not (select ai_allowed from public.library_works where id = w) then raise exception 'an imported work with text was left out of AI'; end if;
  update public.library_works set publisher = 'Edited by hand' where id = w;
  perform public.import_library_work(source,'check-repeat',data);
  if (select publisher from public.library_works where id = w) <> 'Edited by hand' then raise exception 'an unchanged import undid an edit'; end if;
  update public.library_works set status = 'unlisted' where id = w;
  insert into public.ai_documents(source_id,key,title,content_hash,library_work_id) values(source,'check-repeat','Import fixture','check-document',w) returning id into document;
  insert into public.ai_passages(document_id,position,locator,body,meta,content_hash) values(document,0,'Page 1','Distinctive library check words','{}','check');
  execute 'set local role service_role';
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  select count(*) into n from public.search_ai_library('Distinctive library check',null,8,null,false,w);
  if n <> 0 then raise exception 'an unlisted work reached search'; end if;
  execute 'reset role';
  update public.library_works set status = 'published' where id = w;
  execute 'set local role service_role';
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  select count(*) into n from public.search_ai_library('Distinctive library check',null,8,null,false,w);
  if n <> 1 then raise exception 'work search failed'; end if;
  select count(*) into n from public.search_ai_library('Distinctive library check',null,8,null,false,'00000000-0000-4000-8000-000000000099');
  if n <> 0 then raise exception 'search left its work restriction'; end if;
  if not public.library_sources_visible(jsonb_build_array(jsonb_build_object('kind','excerpt','work',w))) then raise exception 'a citation of a published work is hidden'; end if;
  execute 'reset role';
  -- A recording hosted here by hand outlives the next import; the source's links do not.
  insert into public.library_resources(work_id,kind,label,storage_path,file_hash,media_type,size_bytes)
    values(w,'video','Video','files/check-hosted.mp4','check-hosted','video/mp4',10);
  insert into public.library_resources(work_id,kind,label,url) values(w,'video','YouTube','https://www.youtube.com/watch?v=check');
  perform public.import_library_work(source,'check-repeat',data || '{"import_hash":"check-v2","parts":[{"position":0,"body":"New words","location_kind":"page","page":"1"}]}');
  if (select body from public.library_text_parts where work_id = w) <> 'New words' then raise exception 'a changed source kept its old text'; end if;
  if not exists (select 1 from public.library_resources where work_id = w and storage_path = 'files/check-hosted.mp4') then raise exception 'an import dropped a hosted recording'; end if;
  if (select hosted from public.library_catalog where id = w) <> array['pdf','video'] then raise exception 'the catalog does not say what is hosted'; end if;
  if exists (select 1 from public.library_resources where work_id = w and url = 'https://www.youtube.com/watch?v=check') then raise exception 'an import kept a link it did not name'; end if;
  if (select count(*) from public.library_resources where work_id = w and storage_path = 'check/import.pdf') <> 1 then raise exception 'an import doubled a kept file'; end if;
  if (select status from public.library_works where id = w) <> 'published' then raise exception 'a changed source reset publication'; end if;
  update public.library_works set ai_allowed = false where id = w;
  if public.library_sources_visible(jsonb_build_array(jsonb_build_object('kind','excerpt','work',w))) then raise exception 'a citation outlived AI use'; end if;
  -- The site serves kept files from its own origin: a page a browser would run is never kept, and
  -- a kept file always says what it is.
  begin
    insert into public.library_resources(work_id,kind,storage_path,media_type) values(w,'text','check/page.html','text/html');
    raise exception 'the Library kept an HTML file';
  exception when check_violation then null;
  end;
  begin
    insert into public.library_resources(work_id,kind,storage_path) values(w,'pdf','check/untyped.pdf');
    raise exception 'the Library kept a file of no type';
  exception when check_violation then null;
  end;
end $$;
-- A kept file's address outlives the file: a newer one takes its place under the same id, and a
-- file removed for another leads to the one that took its place, else to its work, as far as the
-- asker may see that work.
do $$
declare w uuid; first uuid; second uuid; third uuid; rev integer; moved record;
begin
  w := public.import_library_work('check-library-book','check-moved','{"slug":"library-moved-check","title":"Moved fixture","format":"book",
    "import_hash":"check-moved","shelf":{"section":{"slug":"check-books","title":"Check books"}},"parts":[],"resources":[]}');
  update public.library_works set status = 'published' where id = w;
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000073"}',true);
  execute 'set local role authenticated';
  first := public.add_library_resource(w,'{"kind":"pdf","storage_path":"files/moved-1.pdf","file_hash":"one","media_type":"application/pdf","size_bytes":1}');
  select revision into rev from public.library_works where id = w;
  perform public.replace_library_resource(w,rev,first,'{"storage_path":"files/moved-2.pdf","file_hash":"two","media_type":"application/pdf","size_bytes":2}');
  if (select storage_path || file_hash || size_bytes from public.library_resources where id = first) <> 'files/moved-2.pdftwo2' then
    raise exception 'a replaced file is not the newer one at the same id'; end if;
  begin
    perform public.replace_library_resource(w,rev + 1,first,'{"storage_path":"files/moved.mp3","file_hash":"x","media_type":"audio/mpeg","size_bytes":2}');
    raise exception 'a PDF was replaced by a recording';
  exception when others then if sqlerrm not like '%a file of the same type%' then raise; end if;
  end;
  begin
    perform public.replace_library_resource(w,rev,first,'{"storage_path":"files/moved-3.pdf","file_hash":"x","media_type":"application/pdf","size_bytes":2}');
    raise exception 'a stale editor replaced a file';
  exception when others then if sqlerrm not like '%changed since%' then raise; end if;
  end;
  second := public.add_library_resource(w,'{"kind":"pdf","storage_path":"files/moved-3.pdf","file_hash":"three","media_type":"application/pdf","size_bytes":3}');
  begin
    perform public.replace_library_resource(w,null,first,'{"storage_path":"files/moved-3.pdf","file_hash":"three","media_type":"application/pdf","size_bytes":3}');
    raise exception 'a work kept one file twice';
  exception when others then if sqlerrm not like '%already a source%' then raise; end if;
  end;
  perform public.remove_library_resource(w,null,first);
  execute 'reset role';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  execute 'set local role anon';
  select * into moved from public.library_file_moved(first);
  if moved.file is distinct from second or moved.slug <> 'library-moved-check' then raise exception 'a removed file does not lead to the one that took its place'; end if;
  begin
    perform public.replace_library_resource(w,null,second,'{}');
    raise exception 'a visitor replaced a file';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';
  -- Several of its type, or none: the work alone.
  insert into public.library_resources(work_id,kind,storage_path,media_type) values(w,'pdf','files/moved-4.pdf','application/pdf') returning id into third;
  select * into moved from public.library_file_moved(first);
  if moved.file is not null or moved.slug is null then raise exception 'a removed file led to one of several'; end if;
  delete from public.library_resources where work_id = w;
  select * into moved from public.library_file_moved(first);
  if moved.file is not null or moved.slug is null then raise exception 'a removed file with none in its place does not lead to its work'; end if;
  update public.library_works set status = 'unlisted' where id = w;
  execute 'set local role anon';
  if exists (select 1 from public.library_file_moved(first)) then raise exception 'a hidden work''s file told a visitor of it'; end if;
  execute 'reset role';
end $$;
-- A credit line reads as the code writes it (credit-line.test.mjs asks the same cases): authors
-- as a sentence with no role said, another role after its names, plural for more than one.
-- A newsletter issue from after January 31, 1990 is the community's: it is added with AI off,
-- one from his lifetime with AI on, and a book of any date keeps AI on.
do $$
declare later uuid; lifetime uuid; book uuid;
begin
  later := public.import_library_work('check-library-newsletter', 'check-1995-mar', '{"slug":"check-issue-1995","title":"Issue fixture",
    "format":"newsletter","import_hash":"check-1995","published_on":"1995-03-01","parts":[{"position":0,"body":"Later words","location_kind":"page","page":"1"}],
    "shelf":{"section":{"slug":"check-archives-ai","title":"Check archives"}}}');
  lifetime := public.import_library_work('check-library-newsletter', 'check-1988-may', '{"slug":"check-issue-1988","title":"Issue fixture",
    "format":"newsletter","import_hash":"check-1988","published_on":"1988-05-01","parts":[{"position":0,"body":"Earlier words","location_kind":"page","page":"1"}],
    "shelf":{"section":{"slug":"check-archives-ai","title":"Check archives"}}}');
  book := public.import_library_work('check-library-book', 'check-1995-book', '{"slug":"check-book-1995","title":"Book fixture",
    "format":"book","import_hash":"check-book-1995","published_on":"1995-03-01","parts":[{"position":0,"body":"Book words","location_kind":"page","page":"1"}],
    "shelf":{"section":{"slug":"check-archives-ai","title":"Check archives"}}}');
  if (select ai_allowed from public.library_works where id = later) then raise exception 'an issue after 1990 was added for AI'; end if;
  if not (select ai_allowed from public.library_works where id = lifetime) then raise exception 'an issue of his lifetime was left out of AI'; end if;
  if not (select ai_allowed from public.library_works where id = book) then raise exception 'a book was left out of AI by its date'; end if;
end $$;
do $$
declare source text; w uuid; a uuid; b uuid; c uuid;
begin
  source := 'check-library-book';
  w := public.import_library_work(source, 'check-credits', '{"slug":"library-credit-check","title":"Credit fixture",
    "format":"book","import_hash":"check-credits","shelf":{"section":{"slug":"check-books","title":"Check books"}}}');
  -- The import finds an author by the slug of the name it gives, so the record is that one.
  select id into a from public.library_authors where slug = public.library_slug('Dr. Rashad Khalifa');
  if a is null then
    insert into public.library_authors(name, slug) values ('Dr. Rashad Khalifa', public.library_slug('Dr. Rashad Khalifa')) returning id into a;
  end if;
  insert into public.library_authors(name, slug) values ('community members', 'check-community') returning id into b;
  insert into public.library_authors(name, slug) values ('C', 'check-c') returning id into c;
  insert into public.library_work_authors(work_id, author_id, position, role) values (w, a, 0, 'translator');
  if public.library_credit_line(w) <> 'Dr. Rashad Khalifa (Translator)' then
    raise exception 'a translator reads %', public.library_credit_line(w);
  end if;
  update public.library_work_authors set role = 'speaker' where work_id = w;
  insert into public.library_work_authors(work_id, author_id, position, role) values (w, b, 1, 'speaker');
  if public.library_credit_line(w) <> 'Dr. Rashad Khalifa and community members (Speakers)' then
    raise exception 'two speakers read %', public.library_credit_line(w);
  end if;
  update public.library_work_authors set role = 'author' where work_id = w and author_id = a;
  update public.library_work_authors set role = 'editor' where work_id = w and author_id = b;
  insert into public.library_work_authors(work_id, author_id, position) values (w, c, 2);
  if public.library_credit_line(w) <> 'Dr. Rashad Khalifa and C, community members (Editor)' then
    raise exception 'mixed roles read %', public.library_credit_line(w);
  end if;
  if (select author from public.library_catalog where id = w) <> public.library_credit_line(w) then
    raise exception 'the catalog does not say the credit line';
  end if;
  -- A repeat import keeps the role of the author it names.
  update public.library_work_authors set role = 'translator' where work_id = w and author_id = a;
  perform public.import_library_work(source, 'check-credits', '{"slug":"library-credit-check","title":"Credit fixture",
    "format":"book","import_hash":"check-credits-2","author":"Dr. Rashad Khalifa",
    "shelf":{"section":{"slug":"check-books","title":"Check books"}}}');
  if (select string_agg(role, ',') from public.library_work_authors where work_id = w) is distinct from 'translator' then
    raise exception 'a repeat import left credits %', (select string_agg(role, ',') from public.library_work_authors where work_id = w);
  end if;
end $$;
-- Positions: a contributor writes one with a quote found word for word, a quote not in the part is
-- refused, approval is an admin's and needs a valid quote, an edit to the text invalidates the
-- quote and the service's search drops the position until the text holds it again.
do $$
declare section uuid; w uuid; pos uuid; ev uuid; denied boolean; n integer; t uuid; got jsonb;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  section := public.save_library_shelf('{"slug":"check-positions","title":"Check positions"}');
  w := public.save_library_work(jsonb_build_object('slug','position-check','title','A lecture','format','recording','shelf',section));
  perform public.save_library_part(w,(select revision from public.library_works where id = w),-1,'{"body":"The Quran, the whole Quran, and nothing but the Quran: that is the only source of religious law.","location_kind":"time","start_seconds":754}');
  pos := public.save_ai_position(jsonb_build_object('work',w,'statement','The Quran is the only source of religious law.'));
  if (select state from public.ai_positions where id = pos) <> 'approved' then raise exception 'a new position is not published as written'; end if;
  ev := public.add_ai_evidence(pos, 0, 'The only source of religious law', 'khalifa');
  if (select location from public.ai_position_evidence where id = ev) <> '12:34' then
    raise exception 'the quote''s place reads %', (select location from public.ai_position_evidence where id = ev);
  end if;
  denied := false;
  begin perform public.add_ai_evidence(pos, 0, 'the only source of religious law and custom', 'khalifa');
  exception when others then
    if sqlerrm not like '%word for word%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a quote not in the part was kept'; end if;
  denied := false;
  begin perform public.set_ai_position_state(pos, (select revision from public.ai_positions where id = pos), 'approved');
  exception when others then
    if sqlerrm not like '%only an admin%' then raise; end if; denied := true;
  end;
  if not denied then raise exception 'a contributor approved a position'; end if;
  t := public.save_library_topic('Check law', 'check-law');
  perform public.set_ai_position_topic(pos, t, true);
  if (select count(*) from public.ai_position_topics where position_id = pos) <> 1 then raise exception 'the position was not filed'; end if;

  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000072"}',true);
  perform public.set_library_publication(w,(select revision from public.library_works where id = w),'published','public',true);
  perform public.set_ai_position_state(pos, (select revision from public.ai_positions where id = pos), 'approved');
  if (select state from public.ai_positions where id = pos) <> 'approved' then raise exception 'the admin did not approve it'; end if;
  -- A topic's page holds the approved statement with its quote and the work it is drawn from.
  execute 'reset role';
  insert into public.library_work_topics(work_id, topic_id) values (w, t);
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  got := public.library_topic('check-law');
  if jsonb_array_length(got -> 'statements') <> 1
    or got -> 'statements' -> 0 -> 'quotes' -> 0 ->> 'location' <> '12:34'
    or got -> 'statements' -> 0 -> 'work' ->> 'slug' <> 'position-check'
    or not (got -> 'statements' -> 0 -> 'work' ? 'author') then
    raise exception 'a topic''s page did not hold its approved statement (%)', got;
  end if;
  -- The work filed there says what it has to do with the topic: the statement it makes on it, or
  -- the first sentence of its description that names the topic, a title's period ending none.
  if got -> 'works' -> 0 ->> 'about' <> 'The Quran is the only source of religious law.' then
    raise exception 'a filed work without a description did not say its statement (%)', got -> 'works';
  end if;
  execute 'reset role';
  update public.library_works set description = 'A lecture in Tucson. Dr. Khalifa checks each law against the Quran. Questions follow.' where id = w;
  execute 'set local role anon';
  if public.library_topic('check-law') -> 'works' -> 0 ->> 'about' <> 'Dr. Khalifa checks each law against the Quran.' then
    raise exception 'a filed work did not say the sentence that names the topic (%)', public.library_topic('check-law') -> 'works';
  end if;
  execute 'reset role';
  update public.library_works set description = 'A lecture in Tucson. Questions follow.' where id = w;
  delete from public.ai_position_topics where position_id = pos and topic_id = t;
  execute 'set local role anon';
  if public.library_topic('check-law') -> 'works' -> 0 ->> 'about' <> 'A lecture in Tucson.' then
    raise exception 'a filed work with nothing on the topic did not say its opening (%)', public.library_topic('check-law') -> 'works';
  end if;
  execute 'reset role';
  insert into public.ai_position_topics(position_id, topic_id) values (pos, t);
  execute 'set local role anon';
  if public.library_topic('no-such-topic') is not null then raise exception 'a slug that names no topic read a page'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000072"}',true);

  execute 'set local role service_role';
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  -- Production's content loads before the check, so its own approved positions are found too;
  -- the search is held to the fixture's work, where the fixture's position is the only one.
  select count(*) into n from public.search_ai_positions('religious law', null, 6, null, false, w) where position_id = pos;
  if n <> 1 then raise exception 'the search did not find the approved position'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  perform public.save_library_part(w,(select revision from public.library_works where id = w),0,'{"body":"The Quran is one source of religious guidance among many.","location_kind":"time","start_seconds":754}');
  if (select state from public.ai_position_evidence where id = ev) <> 'invalid' then raise exception 'an edited text left the quote valid'; end if;
  execute 'set local role service_role';
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  select count(*) into n from public.search_ai_positions('religious law', null, 6, null, false, w) where position_id = pos;
  if n <> 0 then raise exception 'the search served a position whose quote the text no longer holds'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  perform public.save_library_part(w,(select revision from public.library_works where id = w),0,'{"body":"The Quran, the whole Quran, and nothing but the Quran: that is the only source of religious law.","location_kind":"time","start_seconds":754}');
  if (select state from public.ai_position_evidence where id = ev) <> 'valid' then raise exception 'the restored text left the quote invalid'; end if;
  -- A statement changed on an approved position keeps it published.
  perform public.save_ai_position('{"statement":"The Quran alone is the source of religious law."}', p_id => pos, p_revision => (select revision from public.ai_positions where id = pos));
  if (select state from public.ai_positions where id = pos) <> 'approved' then raise exception 'a changed statement left the record'; end if;
  -- Proposed again by an admin, so the reader's rules below are checked on a statement held back.
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000072"}',true);
  perform public.set_ai_position_state(pos, (select revision from public.ai_positions where id = pos), 'proposed');
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  -- A reader's rules hold whoever asks: staff, who may read a proposed statement, do not see it on
  -- the topic's page.
  if jsonb_array_length(public.library_topic('check-law') -> 'statements') <> 0 then
    raise exception 'a topic''s page showed staff a proposed statement';
  end if;
  -- A topic's entry: an admin writes it, proposed; a reader sees it only once approved.
  begin perform public.save_ai_topic_entry(t, 'The Library teaches that the Quran alone is the source of religious law, as his works say in several places.'); denied := false; exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'a contributor wrote a topic entry'; end if;
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000072"}',true);
  perform public.save_ai_topic_entry(t, 'The Library teaches that the Quran alone is the source of religious law, as his works say in several places.');
  if (select state from public.ai_topic_entries where topic_id = t) <> 'approved' then raise exception 'a new entry is not published as written'; end if;
  -- Held back by an editor, so a reader's view of a proposed entry is checked below.
  perform public.set_ai_topic_entry_state(t, (select revision from public.ai_topic_entries where topic_id = t), 'proposed');
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  if exists (select 1 from public.ai_topic_entries where topic_id = t) then raise exception 'a reader saw a proposed entry'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000072"}',true);
  perform public.set_ai_topic_entry_state(t, (select revision from public.ai_topic_entries where topic_id = t), 'approved');
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  if not exists (select 1 from public.ai_topic_entries where topic_id = t and state = 'approved') then raise exception 'a reader did not see the approved entry'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000071"}',true);
  -- A topic removed takes the filing and the entry; a work removed takes the position.
  perform public.remove_library_topic(t);
  if exists (select 1 from public.ai_position_topics where position_id = pos) then raise exception 'a removed topic left its filing'; end if;
  if exists (select 1 from public.ai_topic_entries where topic_id = t) then raise exception 'a removed topic left its entry'; end if;
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000073"}',true);
  perform public.remove_library_work(w);
  if exists (select 1 from public.ai_positions where id = pos) then raise exception 'a removed work left its position'; end if;
  raise notice 'positions: published as written with a quote found word for word and kept so through an edit, held back by an admin, dropped while the text does not hold the quote; a topic entry published as written, seen only while approved';
end $$;

-- A theme or a figure opens on its passages: one with no work filed under it is still seen, with
-- its passages and their count, a reference that is no verse or range is refused, and every
-- stored passage is in the book.
do $$
declare t uuid; denied boolean;
begin
  execute 'reset role';
  insert into public.library_topics(slug, title, kind) values ('check-subject', 'Check subject', 'figure') returning id into t;
  insert into public.library_topic_passages(topic_id, position, ref) values (t, 1, '1:4-6'), (t, 2, '2:41');
  begin insert into public.library_topic_passages(topic_id, position, ref) values (t, 3, 'Joseph'); denied := false;
  exception when check_violation then denied := true; end;
  if not denied then raise exception 'a passage that is no reference was kept'; end if;
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  if not exists (select 1 from public.library_topics where id = t and kind = 'figure') then raise exception 'a reader did not see a figure with passages'; end if;
  if (select count(*) from public.library_topic_passages where topic_id = t) <> 2 then raise exception 'a reader did not see the passages'; end if;
  if (select passages from public.library_topic_counts() where topic_id = t) <> 2 then raise exception 'the counts did not carry the passages'; end if;
  execute 'reset role';
  -- Its page reads its kind, its passages in order and its account as kept.
  insert into public.quran_overviews(kind, name, text, model) values ('figure', 'Check subject', 'An *account*
  of it.', 'check');
  execute 'set local role anon';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  if public.library_topic('check-subject') ->> 'kind' <> 'figure'
    or public.library_topic('check-subject') -> 'passages' <> '["1:4-6", "2:41"]'::jsonb
    or public.library_topic('check-subject') -> 'account' ->> 'text' <> E'An *account*\n  of it.' then
    raise exception 'a figure''s page did not read its kind, passages and account (%)', public.library_topic('check-subject');
  end if;
  -- A list of subjects reads the account's opening on one line, its italics' marks gone.
  if (select line from public.library_topic_lines() where slug = 'check-subject') is distinct from 'An account of it.' then
    raise exception 'a subject''s line was not its account''s opening (%)',
      (select line from public.library_topic_lines() where slug = 'check-subject');
  end if;
  execute 'reset role';
  if exists (
    select 1 from public.library_topic_passages p,
      lateral (select split_part(p.ref, ':', 1)::int as c,
        split_part(split_part(p.ref, ':', 2), '-', 1)::int as f,
        coalesce(nullif(split_part(split_part(p.ref, ':', 2), '-', 2), ''), split_part(split_part(p.ref, ':', 2), '-', 1))::int as l) r
    where r.l < r.f
      or not exists (select 1 from public.quran_verses v where v.chapter_number = r.c and v.verse_number = r.f)
      or not exists (select 1 from public.quran_verses v where v.chapter_number = r.c and v.verse_number = r.l)
  ) then raise exception 'a stored passage is not in the book'; end if;
  raise notice 'a theme or a figure is seen with its passages, each a verse or a range in the book';
end $$;
rollback;
