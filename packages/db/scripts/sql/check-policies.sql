-- Fails (raises) when the browser's roles can do what the policies say they cannot. One account of
-- each role and one row in each staff table are made for the test and rolled back with it, so
-- nothing is left behind, and a read that returns nothing proves a policy rather than an empty
-- table. Each check runs as the role PostgREST would use, with the claims a session would carry.
begin;

insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000001', 'member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000002', 'admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000003', 'contributor@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000004', 'developer@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000002';
update public.profiles set role = 'contributor' where id = '00000000-0000-4000-8000-000000000003';
update public.profiles set role = 'developer' where id = '00000000-0000-4000-8000-000000000004';

-- A row in each staff table. The sources and prompts come from the loaded content.
insert into public.quran_suggestion_runs (started_at, ok) values (now(), true);
insert into public.ai_runs (started_at, ok) values (now(), true);
insert into public.ai_documents (source_id, key, title, content_hash)
  select id, 'check', 'Check', 'check' from public.ai_sources order by id limit 1;
insert into public.ai_passages (document_id, position, body, content_hash)
  select id, 0, 'check', 'check' from public.ai_documents where key = 'check';
insert into public.graphics_runs (prompt_id, topic, prompt, model, size)
  select id, 'check', 'check', 'check', size from public.graphics_prompts order by id limit 1;
insert into public.content_changes (table_name, row_key, operation, actor_role)
  values ('quran_verses', '{"verse_id":"1:1"}', 'update', 'postgres');
-- The assistant's prompts are content too, but a copy may run before production holds any.
insert into public.ai_prompts (id, title, body) values ('check', 'Check', 'check');
insert into public.notification_runs (started_at, ok) values (now(), true);
insert into public.notification_worker (started_at) values (now()) on conflict do nothing;
-- What a stranger must not see: an unpublished community's meetup, an unpublished online
-- community's contact, and the topics of a Library work kept for staff.
insert into public.communities (id, name, published) values ('checkhidden', 'Check hidden', false);
insert into public.community_meetups (community_id) values ('checkhidden');
insert into public.online_communities (id, name, platform, url, published)
  values ('checkhidden', 'Check hidden', 'discord', 'https://discord.example', false);
insert into public.contacts (id, name) values ('00000000-0000-4000-8000-0000000000c1', 'Check hidden');
insert into public.online_community_contacts (online_id, contact_id)
  values ('checkhidden', '00000000-0000-4000-8000-0000000000c1');
insert into public.library_works (id, slug, shelf_id, source_id, source_key, title, format, status, access)
  select '00000000-0000-4000-8000-0000000000c2', 'check-staff-only', (select id from public.library_shelves order by id limit 1),
    (select id from public.ai_sources order by id limit 1), 'check:staff-only', 'Check staff only', 'document', 'published', 'staff';
insert into public.library_topics (id, title, slug)
  values ('00000000-0000-4000-8000-0000000000c3', 'Check staff topic', 'check-staff-topic');
insert into public.library_work_topics (work_id, topic_id)
  values ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000c3');
-- Three files of the check's own in the Library's bucket, where Storage is there: one the
-- staff-only work keeps, one no work names, and one an edition of the Quran names. A copy of
-- production holds the published works' files too, which anon may read, so the check counts
-- these rather than the bucket.
insert into public.library_resources (work_id, kind, storage_path, media_type)
  values ('00000000-0000-4000-8000-0000000000c2', 'pdf', 'check/staff-only.pdf', 'application/pdf');
insert into public.quran_editions (key, storage_path, file_hash, size_bytes, built_from)
  values ('check', 'check/edition.pdf', 'check', 1, 'check');
do $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.objects (bucket_id, name)
      values ('library', 'check/staff-only.pdf'), ('library', 'check/unfiled.pdf'),
        ('library', 'check/edition.pdf');
  end if;
end
$$;

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000001';
  admin_id constant uuid := '00000000-0000-4000-8000-000000000002';
  contributor_id constant uuid := '00000000-0000-4000-8000-000000000003';
  developer_id constant uuid := '00000000-0000-4000-8000-000000000004';
  staff_tables constant text[] := array[
    'quran_suggestion_runs', 'ai_sources', 'ai_documents', 'ai_passages', 'ai_runs',
    'graphics_prompts', 'graphics_runs', 'ai_prompts', 'content_changes', 'notification_runs',
    'notification_worker'
  ];
  a_source text := (select id from public.ai_sources order by id limit 1);
  a_document uuid := (select id from public.ai_documents where key = 'check');
  a_prompt text := (select id from public.graphics_prompts order by id limit 1);
  t text;
  n bigint;
  r text;
  other_admins bigint;
  denied boolean;
begin
  if a_source is null or a_prompt is null then
    raise exception 'the check needs AI sources and artwork prompts; run pnpm db load first';
  end if;

  -- A stranger reads the book and writes nothing.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.quran_verses;
  if n = 0 then raise exception 'anon cannot read the verses'; end if;
  denied := false;
  begin
    update public.quran_verses set english = english where verse_index = 1;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'anon may update the verses'; end if;
  denied := false;
  begin
    insert into public.profiles (id, email, display_name) values (gen_random_uuid(), 'x@check.local', 'x');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'anon may insert a profile'; end if;
  denied := false;
  begin
    perform public.search_ai_library('anything');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'anon may call search_ai_library'; end if;
  denied := false;
  begin
    perform public.search_library('anything');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'anon may call search_library'; end if;
  select count(*) into n from public.community_meetups where community_id = 'checkhidden';
  if n <> 0 then raise exception 'anon sees an unpublished community''s meetup'; end if;
  select count(*) into n from public.online_community_contacts where online_id = 'checkhidden';
  if n <> 0 then raise exception 'anon sees an unpublished online community''s contact'; end if;
  select count(*) into n from public.contacts where id = '00000000-0000-4000-8000-0000000000c1';
  if n <> 0 then raise exception 'anon sees the contact of an unpublished online community'; end if;
  select count(*) into n from public.library_topics where id = '00000000-0000-4000-8000-0000000000c3';
  if n <> 0 then raise exception 'anon sees a topic only a staff work has'; end if;
  select count(*) into n from public.library_work_topics where work_id = '00000000-0000-4000-8000-0000000000c2';
  if n <> 0 then raise exception 'anon sees the topics of a staff work'; end if;
  -- Profiles are not even granted to anon; a denial or an empty answer are both right.
  begin
    select count(*) into n from public.profiles;
    if n <> 0 then raise exception 'anon sees % profiles', n; end if;
  exception when insufficient_privilege then null;
  end;
  -- Storage reads storage.objects as anon for a public bucket; a staff policy must not fail it.
  -- Anon reads a published work's files, an edition of the Quran's and no other: not the
  -- staff-only work's, not one nothing names, and nothing in the bucket that neither a visible
  -- work nor an edition keeps.
  if to_regclass('storage.objects') is not null then
    begin
      select count(*) into n from storage.objects
        where bucket_id = 'library' and name in ('check/staff-only.pdf', 'check/unfiled.pdf');
    exception when insufficient_privilege then
      raise exception 'an anonymous Storage read fails on a policy: %', sqlerrm;
    end;
    if n <> 0 then raise exception 'anon sees % library files no published work keeps', n; end if;
    select count(*) into n from storage.objects
      where bucket_id = 'library' and name = 'check/edition.pdf';
    if n <> 1 then raise exception 'anon cannot read the file of an edition of the Quran'; end if;
    select count(*) into n from storage.objects o
      where o.bucket_id = 'library' and not exists (
        select 1 from public.library_resources r
        where r.storage_path = o.name and public.library_work_visible(r.work_id))
      and not exists (select 1 from public.quran_editions e where e.storage_path = o.name);
    if n <> 0 then raise exception 'anon sees % library files of works it cannot see', n; end if;
  end if;

  -- A member and a contributor see their own profile and nothing of the dashboard's, and cannot
  -- promote themselves.
  execute 'reset role';
  execute 'set local role authenticated';
  foreach r in array array[member_id::text, contributor_id::text] loop
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', r), true);
    select count(*) into n from public.profiles;
    if n <> 1 then raise exception '% sees % profiles, not their own alone', r, n; end if;
    foreach t in array staff_tables || array['role_changes'] loop
      execute format('select count(*) from public.%I', t) into n;
      if n <> 0 then raise exception '% below developer reads % rows of %', r, n, t; end if;
    end loop;
    update public.graphics_prompts set body = body where id = a_prompt;
    get diagnostics n = row_count;
    if n <> 0 then raise exception '% below developer edited a prompt', r; end if;
    update public.ai_prompts set body = body where id = 'check';
    get diagnostics n = row_count;
    if n <> 0 then raise exception '% below developer edited an AI prompt', r; end if;
  end loop;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', member_id), true);
  begin
    update public.profiles set role = 'admin' where id = member_id;
  exception when insufficient_privilege then null;
  end;
  select role::text into r from public.profiles where id = member_id;
  if r <> 'member' then raise exception 'a member promoted themselves to %', r; end if;
  -- The team is a contributor's view: a member reads none of it, a contributor finds themselves.
  select count(*) into n from public.team();
  if n <> 0 then raise exception 'a member reads % of the team', n; end if;
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', contributor_id), true);
  if not exists (select 1 from public.team() where id = contributor_id) then
    raise exception 'a contributor does not find themselves on the team';
  end if;

  -- A developer reads every staff table and edits the Graphics prompts, and changes nothing that
  -- is an admin's: the AI prompts, the sources, the documents, roles. A refusal by policy updates no rows, so row_count
  -- tells it from a no-op.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', developer_id), true);
  foreach t in array staff_tables loop
    execute format('select count(*) from public.%I', t) into n;
    if n = 0 then raise exception 'a developer reads no rows of %', t; end if;
  end loop;
  select count(*) into n from public.role_changes;
  if n <> 0 then raise exception 'a developer reads % role changes', n; end if;
  update public.graphics_prompts set body = body where id = a_prompt;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'a developer could not edit a prompt'; end if;
  update public.ai_prompts set body = body where id = 'check';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a developer edited an AI prompt'; end if;
  denied := false;
  begin
    perform public.add_ai_prompt('check-added', 'Check', 'a developer''s words');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'a developer may add an AI prompt'; end if;
  update public.ai_sources set enabled = enabled where id = a_source;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a developer changed a source'; end if;
  update public.ai_documents set enabled = enabled where id = a_document;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a developer turned a document on or off'; end if;
  begin
    update public.profiles set role = 'admin' where id = developer_id;
  exception when insufficient_privilege then null;
  end;
  select role::text into r from public.profiles where id = developer_id;
  if r <> 'developer' then raise exception 'a developer promoted themselves to %', r; end if;
  denied := false;
  begin
    update public.graphics_runs set image_path = image_path;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'a developer may rewrite a run''s picture path'; end if;

  -- An admin sees every profile, sets others' roles but never their own, changes the AI prompts,
  -- the sources and the documents, and reads the record of role changes.
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin_id), true);
  select count(*) into n from public.profiles;
  if n < 4 then raise exception 'an admin sees % profiles', n; end if;
  -- Roles change through set_member, never by writing the row.
  perform public.set_member(member_id, '{"role":"contributor"}');
  select role::text into r from public.profiles where id = member_id;
  if r <> 'contributor' then raise exception 'an admin could not set a member''s role (%)', r; end if;
  begin
    perform public.set_member(admin_id, '{"role":"member"}');
  exception when others then null;
  end;
  select role::text into r from public.profiles where id = admin_id;
  if r <> 'admin' then raise exception 'an admin changed their own role to %', r; end if;
  begin
    update public.profiles set role = 'member' where id = member_id;
  exception when insufficient_privilege then null;
  end;
  select role::text into r from public.profiles where id = member_id;
  if r <> 'contributor' then raise exception 'an admin wrote a role on the row directly'; end if;
  update public.ai_prompts set body = body where id = 'check';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'an admin could not edit an AI prompt'; end if;
  if public.add_ai_prompt('check-added', 'Check', 'first words') is not true then
    raise exception 'an admin could not add an AI prompt';
  end if;
  if public.add_ai_prompt('check-added', 'Check', 'later words') is not false
     or (select body from public.ai_prompts where id = 'check-added') is distinct from 'first words' then
    raise exception 'adding an AI prompt wrote over one already there';
  end if;
  update public.ai_sources set enabled = enabled where id = a_source;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'an admin could not change a source'; end if;
  update public.ai_documents set enabled = enabled where id = a_document;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'an admin could not turn a document on or off'; end if;
  select count(*) into n from public.role_changes where profile_id = member_id;
  if n = 0 then raise exception 'an admin reads no record of the role just changed'; end if;

  -- The last admin cannot be demoted, whoever asks (the owner bypasses the policy, not the trigger).
  execute 'reset role';
  select count(*) into other_admins from public.profiles
    where public.role_rank(role) >= public.role_rank('admin') and id <> admin_id;
  denied := false;
  begin
    update public.profiles set role = 'member' where id = admin_id;
  exception when raise_exception then denied := true;
  end;
  if other_admins = 0 and not denied then raise exception 'the last admin was demoted'; end if;
  if other_admins > 0 and denied then raise exception 'an admin could not be demoted while % others remain', other_admins; end if;

  raise notice 'the policies hold: a stranger reads, members and contributors keep to their own, developers read the staff tables, admins alone change the AI prompts, sources and roles';
end
$$;

rollback;
