-- Fails (raises) when a bookmark stops being its owner's alone: a reader without a sign-in keeps
-- none, a member keeps, notes, tags, merges up and removes their own and reads no one else's (an
-- admin included), a browser writes none directly, a malformed reference and tags past the limits
-- are refused, and an account keeps at most 5,000. Its own rows only; everything is made for the
-- test and rolled back with it.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000061', 'bookmarks-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000062', 'bookmarks-admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000062';

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000061';
  admin_id constant uuid := '00000000-0000-4000-8000-000000000062';
  kept public.bookmarks;
  bad record;
  n integer;
  refused boolean;
  state text;
begin
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  refused := false;
  begin
    perform public.set_bookmark('verse', '2:255');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a reader without a sign-in kept a bookmark'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  perform public.set_bookmark('verse', '2:255');
  perform public.set_bookmark('chapter', '36', 'Read on Fridays');
  perform public.set_bookmark('appendix', '1');
  perform public.set_bookmark('work', 'quran-the-final-testament');

  -- A null note keeps the note; a note replaces it.
  perform public.set_bookmark('chapter', '36');
  select * into kept from public.bookmarks where kind = 'chapter' and ref = '36';
  if kept.note <> 'Read on Fridays' then raise exception 'a null note cleared the note kept'; end if;
  perform public.set_bookmark('verse', '2:255', 'The Throne');
  select * into kept from public.bookmarks where kind = 'verse' and ref = '2:255';
  if kept.note <> 'The Throne' or kept.user_id <> member_id then
    raise exception 'a note did not reach its owner''s bookmark';
  end if;

  -- Tags are tidied as given (trimmed, single spaced, the empty and a second spelling dropped),
  -- null tags keep them and a note keeps them too, and tags given replace them, leaving the note.
  perform public.set_bookmark('verse', '2:255', null, null, array['  Night   prayer ', 'night PRAYER', '', 'Mercy']);
  select * into kept from public.bookmarks where kind = 'verse' and ref = '2:255';
  if kept.tags <> array['Night prayer', 'Mercy'] or kept.note <> 'The Throne' then
    raise exception 'tags were kept as % with the note %', kept.tags, kept.note;
  end if;
  perform public.set_bookmark('verse', '2:255', 'The Throne verse');
  select * into kept from public.bookmarks where kind = 'verse' and ref = '2:255';
  if kept.tags <> array['Night prayer', 'Mercy'] then raise exception 'a note cleared the tags'; end if;
  perform public.set_bookmark('verse', '2:255', null, null, '{}');
  select * into kept from public.bookmarks where kind = 'verse' and ref = '2:255';
  if kept.tags <> '{}' or kept.note <> 'The Throne verse' then
    raise exception 'tags given did not replace the tags alone';
  end if;
  perform public.set_bookmark('chapter', '2', null, null, array['Mercy']);
  select * into kept from public.bookmarks where kind = 'chapter' and ref = '2';
  if kept.tags <> array['Mercy'] or kept.note <> '' then raise exception 'a new bookmark did not keep its tags'; end if;
  perform public.remove_bookmark('chapter', '2');
  for bad in select * from (values
    (array['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k']), (array[repeat('x', 41)])
  ) as t(tags) loop
    refused := false;
    begin
      perform public.set_bookmark('verse', '2:255', null, null, bad.tags);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'the tags % were kept', bad.tags; end if;
  end loop;

  -- A bookmark merged up keeps its time; one already kept keeps its own; a time ahead is now.
  perform public.set_bookmark('verse', '1:1', null, '2026-01-02T03:04:05Z');
  select * into kept from public.bookmarks where kind = 'verse' and ref = '1:1';
  if kept.created_at <> '2026-01-02T03:04:05Z'::timestamptz or kept.note <> '' then
    raise exception 'a merged bookmark did not keep its time';
  end if;
  perform public.set_bookmark('verse', '1:1', null, '2025-01-01T00:00:00Z');
  select * into kept from public.bookmarks where kind = 'verse' and ref = '1:1';
  if kept.created_at <> '2026-01-02T03:04:05Z'::timestamptz then
    raise exception 'a second merge redated a bookmark';
  end if;
  perform public.set_bookmark('verse', '1:2', null, now() + interval '1 day');
  select * into kept from public.bookmarks where kind = 'verse' and ref = '1:2';
  if kept.created_at > now() then raise exception 'a bookmark was dated ahead of now'; end if;

  refused := false;
  begin
    insert into public.bookmarks (kind, ref) values ('verse', '3:3');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser wrote a bookmark directly'; end if;
  refused := false;
  begin
    update public.bookmarks set note = 'Direct';
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser changed a bookmark directly'; end if;

  for bad in select * from (values
    ('verse', '2'), ('verse', '115:1'), ('verse', '2:0'), ('verse', '02:255'), ('verse', '2:255a'),
    ('chapter', '0'), ('chapter', '115'), ('chapter', 'two'), ('appendix', '0'), ('appendix', 'a'),
    ('work', 'Not A Slug'), ('work', ''), ('track', 'x')
  ) as t(kind, ref) loop
    refused := false;
    begin
      perform public.set_bookmark(bad.kind, bad.ref);
    exception when check_violation then refused := true;
    end;
    if not refused then raise exception 'the reference % % was kept', bad.kind, bad.ref; end if;
  end loop;

  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.bookmarks;
  if n <> 0 then raise exception 'an admin read someone else''s bookmarks'; end if;
  perform public.set_bookmark('verse', '2:255');
  perform public.remove_bookmark('chapter', '36');

  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.bookmarks;
  if n <> 6 then raise exception 'a member did not read exactly their own bookmarks'; end if;
  perform public.remove_bookmark('verse', '2:255');
  select count(*) into n from public.bookmarks where kind = 'verse' and ref = '2:255';
  if n <> 0 then raise exception 'a removed bookmark remained'; end if;

  execute 'reset role';
  select count(*) into n from public.bookmarks where user_id = admin_id and kind = 'verse' and ref = '2:255';
  if n <> 1 then raise exception 'a member removed someone else''s bookmark'; end if;
  select count(*) into n from public.bookmarks where user_id = member_id and kind = 'chapter';
  if n <> 1 then raise exception 'an admin removed someone else''s bookmark'; end if;
  -- An account keeps at most 5,000; a note on one it has still changes.
  insert into public.bookmarks (user_id, kind, ref)
  select admin_id, 'verse', (1 + i / 200)::text || ':' || (1 + i % 200) from generate_series(0, 4998) i;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform public.set_bookmark('verse', '2:255', 'Still mine');
  state := null;
  begin
    perform public.set_bookmark('chapter', '1');
  exception when others then state := sqlstate;
  end;
  if state is distinct from '54000' then raise exception 'a 5,001st bookmark was kept (%)', state; end if;
  execute 'reset role';

  raise notice 'a bookmark is its owner''s alone, kept, noted, tagged, merged and removed by them, its references hold, and an account keeps at most 5,000';
end $$;
-- A guest's bookmark joins the account's without taking anything away: added where the account
-- has none; on one both hold, a different note kept beneath, the same note not twice, tags joined
-- within ten, the earlier date standing.
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-0000000000b9', 'import@bookmarks.check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
do $$
declare
  me constant uuid := '00000000-0000-4000-8000-0000000000b9';
  kept public.bookmarks;
  said text;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  if public.import_bookmark('verse', '1:1', 'guest only', now() - interval '2 days') <> 'added' then
    raise exception 'a guest bookmark the account lacked was not added';
  end if;
  perform public.set_bookmark('verse', '2:255', 'written on the phone', now() - interval '1 day',
    array['throne', 'a', 'b', 'c', 'd', 'e', 'f', 'g']);
  said := public.import_bookmark('verse', '2:255', 'written on a shared browser', now() - interval '5 days',
    array['Throne', 'light', 'x', 'y']);
  select * into kept from public.bookmarks where user_id = me and kind = 'verse' and ref = '2:255';
  if said <> 'merged' or kept.note <> E'written on the phone\n\nwritten on a shared browser' then
    raise exception 'a guest note replaced or lost the account''s: % %', said, kept.note;
  end if;
  if cardinality(kept.tags) <> 10 or kept.tags[1] <> 'throne' or not 'light' = any(kept.tags) then
    raise exception 'tags were not joined within ten: %', kept.tags;
  end if;
  if kept.created_at > now() - interval '4 days' then raise exception 'the earlier date did not stand'; end if;
  if public.import_bookmark('verse', '2:255', 'written on a shared browser') <> 'unchanged' then
    raise exception 'the same guest note was kept twice';
  end if;
  execute 'reset role';
end $$;
rollback;
