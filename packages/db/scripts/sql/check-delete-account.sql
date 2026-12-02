-- Fails (raises) when deleting an account stops being its owner's alone and complete: a reader
-- without a sign-in deletes nothing, a member's deletion leaves no row keyed to them anywhere (every
-- table with a foreign key to auth.users or profiles, the overview counts, the change logs' actor,
-- Auth's sign-in log and its sign-in flows) and takes no one else's, every such foreign key
-- cascades or sets null, and the last admin is refused. Its own rows only; every other admin is
-- stepped down inside the transaction, and everything is rolled back.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000071', 'delete-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000072', 'delete-admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'contributor' where id = '00000000-0000-4000-8000-000000000071';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000072';
update public.profiles set role = 'member'
  where public.role_rank(role) >= public.role_rank('admin') and id <> '00000000-0000-4000-8000-000000000072';

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000071';
  admin_id constant uuid := '00000000-0000-4000-8000-000000000072';
  n integer;
  refused boolean;
  r record;
begin
  -- Every foreign key to an account goes with it, or forgets it.
  for r in
    select conrelid::regclass as rel, conname from pg_constraint
    where contype = 'f' and confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
      and confdeltype not in ('c', 'n')
  loop
    raise exception 'the foreign key % on % keeps a deleted account''s rows or blocks the deletion', r.conname, r.rel;
  end loop;

  -- Rows of the member's that no foreign key reaches, and some that one does.
  insert into public.ai_overview_usage (subject, day, overviews) values ('user:' || member_id, current_date, 3);
  insert into public.ai_chat_usage (subject, user_id, day, messages) values ('user:' || member_id, member_id, current_date, 1);
  insert into public.content_changes (table_name, row_key, operation, actor, actor_role)
    values ('quran_verses', '{"verse_id":"1:1"}', 'update', member_id, 'authenticated');
  insert into public.role_changes (profile_id, old_role, new_role, actor, actor_role)
    values (admin_id, 'member', 'admin', member_id, 'authenticated');
  insert into auth.audit_log_entries (id, payload)
    values (gen_random_uuid(), jsonb_build_object('actor_id', member_id::text, 'action', 'login'));
  insert into auth.flow_state (id, user_id, provider_type, authentication_method)
    values (gen_random_uuid(), member_id, 'google', 'pkce');
  insert into public.ai_conversations (id, user_id, title) values (gen_random_uuid(), member_id, 'Check');
  insert into public.practice_places (user_id, label, latitude, longitude, time_zone)
    values (member_id, 'Check', 0, 0, 'UTC');

  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  refused := false;
  begin
    perform public.delete_account();
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a reader without a sign-in called delete_account'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  perform public.set_bookmark('verse', '2:255');
  perform public.set_preference('email.announcements', 'false'::jsonb);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform public.set_bookmark('verse', '2:255');

  -- The last admin stays.
  refused := false;
  begin
    perform public.delete_account();
  exception when raise_exception then refused := true;
  end;
  if not refused then raise exception 'the last admin deleted their account'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  perform public.delete_account();

  execute 'reset role';
  select count(*) into n from auth.users where id = member_id;
  if n <> 0 then raise exception 'a deleted account kept its Auth user'; end if;
  select count(*) into n from public.profiles where id = member_id;
  if n <> 0 then raise exception 'a deleted account kept its profile'; end if;
  select count(*) into n from public.bookmarks where user_id = member_id;
  if n <> 0 then raise exception 'a deleted account kept its bookmarks'; end if;
  select count(*) into n from public.preferences where user_id = member_id;
  if n <> 0 then raise exception 'a deleted account kept its settings'; end if;
  select count(*) into n from public.role_changes where profile_id = member_id;
  if n <> 0 then raise exception 'a deleted account kept its role changes'; end if;
  -- Nothing keyed to the member is left, through a foreign key or not.
  for r in
    select format('%s.%I', c.conrelid::regclass, a.attname) as col, c.conrelid::regclass as rel, a.attname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
      and cardinality(c.conkey) = 1
  loop
    execute format('select count(*) from %s where %I::text = $1', r.rel, r.attname) into n using member_id::text;
    if n <> 0 then raise exception 'a deleted account kept % rows in %', n, r.col; end if;
  end loop;
  select count(*) into n from public.ai_overview_usage where subject = 'user:' || member_id;
  if n <> 0 then raise exception 'a deleted account kept its overview counts'; end if;
  select count(*) into n from public.content_changes where actor = member_id;
  if n <> 0 then raise exception 'a deleted account stayed named on the content log'; end if;
  select count(*) into n from public.role_changes where actor = member_id or profile_id = member_id;
  if n <> 0 then raise exception 'a deleted account stayed on the role log'; end if;
  select count(*) into n from auth.audit_log_entries where payload ->> 'actor_id' = member_id::text;
  if n <> 0 then raise exception 'a deleted account kept its sign-in log'; end if;
  select count(*) into n from auth.flow_state where user_id = member_id;
  if n <> 0 then raise exception 'a deleted account kept its sign-in flows'; end if;
  select count(*) into n from public.role_changes where profile_id = admin_id and actor_role = 'authenticated' and actor is null;
  if n <> 1 then raise exception 'deleting the account that changed another''s role removed that change'; end if;
  select count(*) into n from public.bookmarks where user_id = admin_id;
  if n <> 1 then raise exception 'deleting one account removed someone else''s bookmark'; end if;
  select count(*) into n from auth.users where id = admin_id;
  if n <> 1 then raise exception 'the last admin''s account was removed'; end if;
  raise notice 'an account is deleted by its owner alone, with everything kept for them, and the last admin stays';
end $$;
rollback;
