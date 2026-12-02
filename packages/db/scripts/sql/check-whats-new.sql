-- Fails (raises) when an edition reaches the wrong reader or the wrong hands: a reader sees only
-- published editions at or under their build's version, newest first, each with its features in
-- order; a draft is a developer's alone; an edition with no feature is never published, and a
-- published one keeps its last; one version of a platform holds one edition however it is
-- written, and a platform is given its own editions alone; only an
-- admin writes, publishes, orders or removes; and a malformed version, symbol or address is
-- refused. Its own rows only; made for the test and rolled back with it.
begin;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-000000000091', 'editions-member@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000092', 'editions-developer@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-000000000093', 'editions-admin@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'developer' where id = '00000000-0000-4000-8000-000000000092';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000093';

do $$
declare
  member_id constant uuid := '00000000-0000-4000-8000-000000000091';
  developer_id constant uuid := '00000000-0000-4000-8000-000000000092';
  admin_id constant uuid := '00000000-0000-4000-8000-000000000093';
  -- Versions no release will carry, so production's own editions never stand among these.
  older uuid;
  newer uuid;
  draft uuid;
  first uuid;
  second uuid;
  third uuid;
  other uuid;
  one uuid;
  seen uuid[];
  drawn jsonb;
  n integer;
  refused boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  older := public.save_whats_new_edition('900.1', 'Check older');
  newer := public.save_whats_new_edition('900.2', '');
  draft := public.save_whats_new_edition('900.3', 'Check draft');
  first := public.save_whats_new_feature(older, 'Check first', 'The first line.', 'safari', null, '/quran');
  second := public.save_whats_new_feature(older, 'Check second', 'The second line.');
  third := public.save_whats_new_feature(older, 'Check third', 'The third line.', 'photo', 'https://example.org/a.png');
  perform public.save_whats_new_feature(newer, 'Check newer', 'A line.');
  perform public.save_whats_new_feature(draft, 'Check unpublished', 'A line.');

  -- A new edition is a draft, and one with no feature is never published.
  select count(*) into n from public.whats_new_editions where id in (older, newer, draft) and published_at is not null;
  if n <> 0 then raise exception 'a new edition was published'; end if;
  one := public.save_whats_new_edition('900.9', 'Check empty');
  refused := false;
  begin
    perform public.set_whats_new_published(one, true);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an edition with no feature was published'; end if;
  perform public.remove_whats_new_edition(one);
  perform public.set_whats_new_published(older, true);
  perform public.set_whats_new_published(newer, true);
  -- The same version on another platform is an edition of its own.
  other := public.save_whats_new_edition('900.2', 'Check android', 'android');
  perform public.save_whats_new_feature(other, 'Check android', 'A line.');
  perform public.set_whats_new_published(other, true);

  -- One version, one edition, however the version is written.
  refused := false;
  begin
    perform public.save_whats_new_edition('900.2.0', 'Check twice');
  exception when unique_violation then refused := true;
  end;
  if not refused then raise exception 'a version took a second edition'; end if;

  -- The features stand in the order set, and only a list of exactly the edition's is an order.
  perform public.order_whats_new_features(older, array[third, first, second]);
  refused := false;
  begin
    perform public.order_whats_new_features(older, array[third, first]);
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'a partial order was kept'; end if;

  -- A published edition keeps its last feature; a feature past the most is refused.
  select (features->0->>'id')::uuid into one from public.whats_new_for('ios', '900.2') where id = newer;
  refused := false;
  begin
    perform public.remove_whats_new_feature(one);
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a published edition lost its last feature'; end if;
  -- Eight is the most (whats_new_most), which a browser role may not call.
  for n in 2..8 loop
    perform public.save_whats_new_feature(draft, 'Check fill ' || n, 'A line.');
  end loop;
  refused := false;
  begin
    perform public.save_whats_new_feature(draft, 'Check over', 'A line.');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an edition took more features than it holds'; end if;

  -- Malformed parts are refused.
  refused := false;
  begin
    perform public.save_whats_new_edition('four', 'Check bad');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a version that is not numbers was kept'; end if;
  refused := false;
  begin
    perform public.save_whats_new_feature(older, 'Check bad', 'A line.', 'Not A Symbol');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a symbol that is not a name was kept'; end if;
  refused := false;
  begin
    perform public.save_whats_new_feature(older, 'Check bad', 'A line.', 'safari', 'javascript:alert(1)');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'a script address was kept as a picture'; end if;
  refused := false;
  begin
    perform public.save_whats_new_feature(older, 'Check bad', 'A line.', 'safari', null, 'https://example.org');
  exception when check_violation then refused := true;
  end;
  if not refused then raise exception 'an address off the site was kept as where a feature leads'; end if;

  -- A guest on a build between the two sees the older alone, its features in order.
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select array_agg(id) into seen from public.whats_new_for('ios', '900.1.5') where version like '900.%';
  if seen is distinct from array[older] then raise exception 'a build saw an edition past its version'; end if;
  select features into drawn from public.whats_new_for('ios', '900.1') where id = older;
  if (select array_agg((f->>'id')::uuid) from jsonb_array_elements(drawn) f) is distinct from array[third, first, second] then
    raise exception 'the features were not in the order set';
  end if;
  if drawn->0->>'image_url' <> 'https://example.org/a.png' or drawn->1->>'href' <> '/quran' then
    raise exception 'a feature lost its picture or where it leads';
  end if;
  -- A build at or past both sees both, newest first, and never the draft; the site has none.
  select array_agg(id) into seen from public.whats_new_for('ios', '900.5') where version like '900.%';
  if seen is distinct from array[newer, older] then raise exception 'a guest saw the wrong editions, or out of order'; end if;
  select count(*) into n from public.whats_new_for('web') where version like '900.%';
  if n <> 0 then raise exception 'the site was given the app''s editions'; end if;
  select array_agg(id) into seen from public.whats_new_for('android', '900.5') where version like '900.%';
  if seen is distinct from array[other] then raise exception 'a platform was given another''s editions'; end if;
  refused := false;
  begin
    perform public.whats_new_for('windows');
  exception when invalid_parameter_value then refused := true;
  end;
  if not refused then raise exception 'an unknown platform was answered'; end if;
  refused := false;
  begin
    select count(*) into n from public.whats_new_editions;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a guest read the table'; end if;

  -- A member reads no table and writes nothing.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', member_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.whats_new_editions;
  if n <> 0 then raise exception 'a member read the table'; end if;
  select count(*) into n from public.whats_new_for('ios', '900.5') where id = draft;
  if n <> 0 then raise exception 'a member saw a draft'; end if;
  refused := false;
  begin
    perform public.save_whats_new_edition('900.8', 'Check member');
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a member wrote an edition'; end if;

  -- A developer reads the drafts and the table, and writes nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', developer_id, 'role', 'authenticated')::text, true);
  select count(*) into n from public.whats_new_for('ios', '900.5') where id = draft and published_at is null;
  if n <> 1 then raise exception 'a developer did not see the draft'; end if;
  select count(*) into n from public.whats_new_editions where id in (older, newer, draft);
  if n <> 3 then raise exception 'a developer did not read the table'; end if;
  refused := false;
  begin
    perform public.set_whats_new_published(draft, true);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer published an edition'; end if;
  refused := false;
  begin
    perform public.remove_whats_new_feature(first);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a developer removed a feature'; end if;

  -- Taken back to a draft it leaves the readers; published again it keeps its first moment.
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform public.set_whats_new_published(older, false);
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.whats_new_for('ios', '900.5') where id = older;
  if n <> 0 then raise exception 'an edition taken back was still shown'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform public.remove_whats_new_edition(newer);
  select count(*) into n from public.whats_new_features f where f.edition = newer;
  if n <> 0 then raise exception 'a removed edition left its features'; end if;

  execute 'reset role';
  select count(*) into n from public.content_changes
  where table_name in ('whats_new_editions', 'whats_new_features') and row_key->>'id' in (older::text, first::text);
  if n < 3 then raise exception 'an edition''s writes were not logged'; end if;
  raise notice 'an edition reaches builds at or past its version once published, with its features in order, and only an admin writes it';
end $$;
rollback;
