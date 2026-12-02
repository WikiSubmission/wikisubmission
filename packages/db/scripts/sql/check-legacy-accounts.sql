-- Fails (raises) when an old account stops reaching its owner alone: it is claimed at sign-in by
-- the same confirmed email or the same Google identity, never by an email Auth has not confirmed;
-- its bookmarks merge (a note kept stands, tags join, the earliest date holds, one the table
-- refuses stays behind), a claim never changes a role, a claimed row brings nothing back at the
-- next sign-in, and no browser role reads the table. Its own rows only; everything is rolled back.
begin;
insert into public.legacy_accounts (email, bookmarks) values
  ('legacy-a@check.local', jsonb_build_array(
    jsonb_build_object('kind', 'verse', 'ref', '2:255', 'note', 'The Throne', 'tags', jsonb_build_array('Mercy'), 'created_at', '2025-01-02T00:00:00Z'),
    jsonb_build_object('kind', 'chapter', 'ref', '36', 'note', '', 'tags', jsonb_build_array(), 'created_at', '2025-01-03T00:00:00Z'),
    jsonb_build_object('kind', 'verse', 'ref', '999:1', 'note', '', 'tags', jsonb_build_array(), 'created_at', '2025-01-04T00:00:00Z'),
    jsonb_build_object('kind', 'verse', 'ref', '1:1', 'note', '', 'tags', jsonb_build_array(repeat('x', 60)), 'created_at', '2025-01-05T00:00:00Z')
  ));
insert into public.legacy_accounts (email, google_sub, bookmarks) values
  ('legacy-b@check.local', 'google-sub-check', jsonb_build_array(
    jsonb_build_object('kind', 'verse', 'ref', '3:3', 'note', '', 'tags', jsonb_build_array(), 'created_at', '2025-01-02T00:00:00Z')
  )),
  ('legacy-c@check.local', null, jsonb_build_array(
    jsonb_build_object('kind', 'verse', 'ref', '4:4', 'note', '', 'tags', jsonb_build_array(), 'created_at', '2025-01-02T00:00:00Z')
  ));

do $$
declare
  a constant uuid := '00000000-0000-4000-8000-000000000071';
  b constant uuid := '00000000-0000-4000-8000-000000000072';
  c constant uuid := '00000000-0000-4000-8000-000000000073';
  d constant uuid := '00000000-0000-4000-8000-000000000074';
  kept public.bookmarks;
  n integer;
  refused boolean;
begin
  -- The same email, confirmed, by any spelling of its case: claimed as the account is made.
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
    values (a, 'Legacy-A@check.local', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  select count(*) into n from public.bookmarks where user_id = a;
  if n <> 3 then raise exception 'a claimed account kept % bookmarks, not 3', n; end if;
  select * into kept from public.bookmarks where user_id = a and kind = 'verse' and ref = '2:255';
  if kept.note <> 'The Throne' or kept.tags <> array['Mercy'] or kept.created_at <> '2025-01-02T00:00:00Z'::timestamptz then
    raise exception 'a claimed bookmark lost its note, tags or date';
  end if;
  select * into kept from public.bookmarks where user_id = a and kind = 'verse' and ref = '1:1';
  if kept.tags <> array[repeat('x', 40)] then raise exception 'a long tag was not cut to 40'; end if;
  if (select role from public.profiles where id = a) <> 'member' then
    raise exception 'a claim gave a role';
  end if;
  if exists (select 1 from public.legacy_accounts where email = 'legacy-a@check.local' and (claimed_by is distinct from a or bookmarks <> '[]')) then
    raise exception 'a claimed row was not marked claimed and emptied';
  end if;

  -- Removed after the claim, it stays removed at the next sign-in.
  delete from public.bookmarks where user_id = a and kind = 'chapter' and ref = '36';
  update auth.users set last_sign_in_at = now() where id = a;
  if exists (select 1 from public.bookmarks where user_id = a and kind = 'chapter' and ref = '36') then
    raise exception 'a second sign-in brought back a removed bookmark';
  end if;

  -- Another email, then the same Google account linked: claimed at the next sign-in.
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
    values (b, 'someone-else@check.local', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  if exists (select 1 from public.bookmarks where user_id = b) then raise exception 'another email claimed an account'; end if;
  insert into auth.identities (provider_id, user_id, identity_data, provider)
    values ('google-sub-check', b, '{}', 'google');
  update auth.users set last_sign_in_at = now() where id = b;
  if not exists (select 1 from public.bookmarks where user_id = b and ref = '3:3') then
    raise exception 'the same Google account did not claim it';
  end if;

  -- The same email Auth has not confirmed claims nothing, until it is confirmed.
  insert into auth.users (id, email, aud, role, instance_id)
    values (c, 'legacy-c@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  if exists (select 1 from public.bookmarks where user_id = c) then raise exception 'an unconfirmed email claimed an account'; end if;
  update auth.users set email_confirmed_at = now() where id = c;
  if not exists (select 1 from public.bookmarks where user_id = c and ref = '4:4') then
    raise exception 'a confirmed email did not claim it';
  end if;

  -- Merged into an account that has its own: the note kept stands, the tags join, the role stays.
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
    values (d, 'legacy-d@check.local', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  update public.profiles set role = 'developer' where id = d;
  insert into public.bookmarks (user_id, kind, ref, note, tags) values (d, 'verse', '2:255', 'Mine', array['Dawn']);
  insert into public.legacy_accounts (email, bookmarks) values ('legacy-d@check.local', jsonb_build_array(
    jsonb_build_object('kind', 'verse', 'ref', '2:255', 'note', 'Theirs', 'tags', jsonb_build_array('mercy', 'DAWN'), 'created_at', '2025-01-02T00:00:00Z')
  ));
  update auth.users set last_sign_in_at = now() where id = d;
  select * into kept from public.bookmarks where user_id = d and ref = '2:255';
  if kept.note <> 'Mine' or kept.tags <> array['Dawn', 'mercy'] or kept.created_at <> '2025-01-02T00:00:00Z'::timestamptz then
    raise exception 'a merge kept % with %', kept.note, kept.tags;
  end if;
  if (select role from public.profiles where id = d) <> 'developer' then raise exception 'a claim changed a role'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  refused := false;
  begin
    perform count(*) from public.legacy_accounts;
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser read the old accounts'; end if;
  refused := false;
  begin
    perform public.claim_legacy_accounts(a, 'legacy-a@check.local', true);
  exception when insufficient_privilege then refused := true;
  end;
  if not refused then raise exception 'a browser claimed an account directly'; end if;
  execute 'reset role';

  raise notice 'an old account reaches its owner alone, by a confirmed email or the same Google account, merged once, its role untouched';
end $$;
rollback;
