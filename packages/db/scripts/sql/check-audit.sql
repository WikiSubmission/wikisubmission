-- Fails (raises) when the change logs stop recording. content_changes is the way back for a bad
-- content edit and role_changes says who made an account an admin, so each is written here and
-- read back, in one transaction that is rolled back. Which tables the log watches, and that
-- each refuses a truncate, is check-privileges' part.
begin;

insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000011', 'member@audit.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000012', 'admin@audit.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000012';

-- The log's rows as they were ahead of each edit, so what the edit wrote is what is not among
-- them. A key is time-ordered but rows of one millisecond are not, so "past the last" would not do.
-- Read back with `not exists`, an anti-join: `not in` over production's log (812,606 rows in a
-- restore) outgrew memory for its hash and compared every row with every other, and the drill
-- never finished (2026-10-29).
create temp table seen (id uuid primary key) on commit drop;
grant all on seen to public;

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000011';
  admin_id constant uuid := '00000000-0000-4000-8000-000000000012';
  a_verse text := (select verse_id from public.quran_verses order by verse_index limit 1);
  a_source text := (select id from public.ai_sources order by id limit 1);
  c public.content_changes;
  rc public.role_changes;
  n bigint;
  refused boolean;
begin
  if a_verse is null or a_source is null then
    raise exception 'the check needs verses and AI sources; run pnpm db load first';
  end if;

  -- An edit in Studio, with no session: one row for the one column it changed, with both values
  -- and the role.
  perform set_config('request.jwt.claims', '', true);
  delete from seen;
  insert into seen select id from public.content_changes;
  update public.quran_verses set english = english || ' (check)' where verse_id = a_verse;
  -- The verse's Library work, flagged for review by the edit, logs its own rows.
  select count(*) into n from public.content_changes
    where not exists (select 1 from seen s where s.id = content_changes.id) and table_name = 'quran_verses';
  if n <> 1 then raise exception 'one changed column logged % rows', n; end if;
  select * into c from public.content_changes
    where not exists (select 1 from seen s where s.id = content_changes.id) and table_name = 'quran_verses';
  if c.table_name <> 'quran_verses' or c.operation <> 'update' or c.column_name <> 'english'
     or c.row_key <> jsonb_build_object('verse_id', a_verse)
     or c.new_value #>> '{}' <> (c.old_value #>> '{}') || ' (check)'
     or c.actor is not null or c.actor_role <> current_user then
    raise exception 'the logged edit is not the edit made: %', row_to_json(c);
  end if;

  -- Nothing changed, nothing logged; the snapshot load's switch logs nothing; a named session
  -- puts its name on the edit.
  delete from seen;
  insert into seen select id from public.content_changes;
  update public.quran_verses set english = english where verse_id = a_verse;
  perform set_config('ws.audit', 'off', true);
  update public.quran_verses set english = english || '.' where verse_id = a_verse;
  perform set_config('ws.audit', '', true);
  select count(*) into n from public.content_changes where not exists (select 1 from seen s where s.id = content_changes.id);
  if n <> 0 then raise exception 'a no-op or an unlogged load wrote % rows', n; end if;
  perform set_config('ws.actor', 'check@audit.local', true);
  update public.quran_verses set english = english || '.' where verse_id = a_verse;
  perform set_config('ws.actor', '', true);
  select * into c from public.content_changes where not exists (select 1 from seen s where s.id = content_changes.id);
  if c.actor_label is distinct from 'check@audit.local' then
    raise exception 'an edit made with ws.actor set is labeled %', c.actor_label;
  end if;

  -- A truncate removes rows the log never sees, so it is refused.
  refused := false;
  begin
    truncate public.newsletters;
  exception when raise_exception then refused := true;
  end;
  if not refused then raise exception 'a content table was truncated'; end if;

  -- An edit from the dashboard names the admin who made it.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', admin_id), true);
  delete from seen;
  insert into seen select id from public.content_changes;
  update public.ai_sources set enabled = not enabled where id = a_source;
  execute 'reset role';
  select * into c from public.content_changes where not exists (select 1 from seen s where s.id = content_changes.id);
  if c.id is null or c.column_name <> 'enabled' or c.actor is distinct from admin_id
     or c.actor_role <> 'authenticated' then
    raise exception 'a dashboard edit is logged as %', row_to_json(c);
  end if;

  -- A role change from the Members page is recorded with who made it.
  execute 'set local role authenticated';
  perform public.set_member(member_id, '{"role":"contributor"}');
  execute 'reset role';
  select * into rc from public.role_changes where profile_id = member_id order by id desc limit 1;
  if rc.id is null or rc.old_role <> 'member' or rc.new_role <> 'contributor'
     or rc.actor is distinct from admin_id or rc.actor_role <> 'authenticated' then
    raise exception 'a role change is recorded as %', row_to_json(rc);
  end if;

  raise notice 'the change logs record: an edit, its author and a role change, and a truncate is refused';
end
$$;

rollback;
