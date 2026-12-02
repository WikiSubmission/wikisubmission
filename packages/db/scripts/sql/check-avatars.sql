-- Fails (raises) when a chosen picture stops working as the clients count on: set_avatar takes a
-- file in the caller's own folder of the avatars bucket that exists, with the editor's style or
-- none, and answers the path it replaced; every other path or style is refused and changes
-- nothing; a provider's picture changing leaves the chosen one; clear_avatar takes it away and
-- answers its path; the team reads it; and, where Storage runs, a person reads and adds files in
-- their own folder alone.
-- Its own rows only; everything is rolled back.
begin;
do $$
declare
  a constant uuid := '00000000-0000-4000-8000-000000000091';
  b constant uuid := '00000000-0000-4000-8000-000000000092';
  instance constant uuid := '00000000-0000-0000-0000-000000000000';
  a_png constant text := '00000000-0000-4000-8000-000000000091/first.png';
  a_jpg constant text := '00000000-0000-4000-8000-000000000091/second.jpg';
  b_png constant text := '00000000-0000-4000-8000-000000000092/theirs.png';
  storage_runs constant boolean := to_regclass('storage.objects') is not null;
  answer text;
  bad jsonb;
  refused boolean;
  p public.profiles;
  n integer;
begin
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id, raw_user_meta_data)
    values
      (a, 'avatars-a@check.local', now(), 'authenticated', 'authenticated', instance,
        '{"name": "A Person", "picture": "https://lh3.googleusercontent.com/a/one=s96-c"}'),
      (b, 'avatars-b@check.local', now(), 'authenticated', 'authenticated', instance, '{"name": "B Person"}');
  update public.profiles set role = 'contributor' where id = a;

  if not storage_runs then
    raise notice 'Storage is not running here; the avatars check is left out.';
    return;
  end if;
  insert into storage.objects (bucket_id, name, owner) values
    ('avatars', a_png, a), ('avatars', a_jpg, a), ('avatars', b_png, b);

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- A picture made in the editor: its path and its style stand, and nothing was there before.
  answer := public.set_avatar(a_png, '{"tone": "teal", "letters": "two"}');
  if answer is not null then raise exception 'a first picture replaced %', answer; end if;
  select * into p from public.profiles where id = a;
  if p.avatar_path is distinct from a_png or p.avatar_style is distinct from '{"tone": "teal", "letters": "two"}'::jsonb then
    raise exception 'a chosen picture left % and %', p.avatar_path, p.avatar_style;
  end if;

  -- A photo after it: no style, and the made one's path comes back for the client to remove.
  answer := public.set_avatar(a_jpg);
  if answer is distinct from a_png then raise exception 'a second picture answered %, not the first', answer; end if;
  select * into p from public.profiles where id = a;
  if p.avatar_path is distinct from a_jpg or p.avatar_style is not null then
    raise exception 'a photo left % and %', p.avatar_path, p.avatar_style;
  end if;

  -- Another's file, a missing one, a path outside the folder's pattern: each refused, nothing changed.
  foreach answer in array array[
    b_png, a::text || '/missing.png', a::text || '/../first.png', a::text || '/first.gif',
    a::text || '/a/first.png', 'first.png', ''
  ] loop
    refused := false;
    begin perform public.set_avatar(answer);
    exception when sqlstate '22023' then refused := true; end;
    if not refused then raise exception 'set_avatar took %', answer; end if;
  end loop;

  -- A style the editor could not have made: refused, nothing changed.
  foreach bad in array array[
    '{"tone": "teal"}', '{"tone": "teal", "letters": "one", "size": 2}', '{"tone": "red", "letters": "one"}',
    '{"tone": "teal", "letters": "none"}', '{"tone": "teal", "letters": "three"}',
    '{"tone": "teal", "pattern": "rings", "letters": "one"}', '{"tone": "teal", "mark": "moon"}',
    '["teal", "one"]', '"teal"', '{"tone": ["teal"], "letters": "one"}'
  ]::jsonb[] loop
    refused := false;
    begin perform public.set_avatar(a_png, bad);
    exception when sqlstate '22023' then refused := true; end;
    if not refused then raise exception 'set_avatar took the style %', bad; end if;
  end loop;
  select * into p from public.profiles where id = a;
  if p.avatar_path is distinct from a_jpg or p.avatar_style is not null then
    raise exception 'a refused picture changed the profile to % and %', p.avatar_path, p.avatar_style;
  end if;

  -- The team reads the chosen picture beside the provider's.
  select t.avatar_path into answer from public.team() t where t.id = a;
  if answer is distinct from a_jpg then raise exception 'the team read % for a chosen picture', answer; end if;

  -- Storage: a person sees and adds files in their own folder alone.
  select count(*) into n from storage.objects where bucket_id = 'avatars';
  if n <> 2 then raise exception 'a person read % files of the avatars bucket, not their own 2', n; end if;
  foreach answer in array array[b::text || '/mine.png', a::text || '/a/nested.png'] loop
    refused := false;
    begin insert into storage.objects (bucket_id, name, owner) values ('avatars', answer, a);
    exception when insufficient_privilege then refused := true; end;
    if not refused then raise exception 'a person added % to the avatars bucket', answer; end if;
  end loop;

  -- The provider's picture changes: the chosen one stays.
  execute 'reset role';
  update auth.users set raw_user_meta_data = raw_user_meta_data || '{"picture": "https://lh3.googleusercontent.com/a/two=s96-c"}'
    where id = a;
  select * into p from public.profiles where id = a;
  if p.avatar_path is distinct from a_jpg or p.avatar_url <> 'https://lh3.googleusercontent.com/a/two=s256-c' then
    raise exception 'a provider''s new picture left % over %', p.avatar_path, p.avatar_url;
  end if;

  -- Taken away: both columns empty, the path answered once, then nothing.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  answer := public.clear_avatar();
  if answer is distinct from a_jpg then raise exception 'clear_avatar answered %', answer; end if;
  answer := public.clear_avatar();
  if answer is not null then raise exception 'a second clear_avatar answered %', answer; end if;
  select * into p from public.profiles where id = a;
  if p.avatar_path is not null or p.avatar_style is not null then
    raise exception 'clear_avatar left % and %', p.avatar_path, p.avatar_style;
  end if;

  -- A stranger has neither.
  execute 'reset role';
  if has_function_privilege('anon', 'public.set_avatar(text, jsonb)', 'execute')
    or has_function_privilege('anon', 'public.clear_avatar()', 'execute') then
    raise exception 'a stranger may choose a picture';
  end if;
  raise notice 'a chosen picture is the caller''s own file, replaced, refused and taken away as the clients expect';
end $$;
rollback;
