-- Fails (raises) when a name is not kept as the account's own rules have it.

-- A provider's name is trimmed and cut at 60, as set_member keeps one. A picture in the account's
-- editable details is never taken, even a Google one: only a Google identity gives one
-- (check-pictures).
begin;
do $$
declare
  c record;
  u uuid;
  p public.profiles;
begin
  for c in select * from (values
    (jsonb_build_object('full_name', '  ' || repeat('n', 200) || '  ', 'avatar_url', 'https://lh3.googleusercontent.com/a/x=s96-c'),
      repeat('n', 60), null),
    (jsonb_build_object('name', 'Amina', 'picture', 'javascript:alert(1)'), 'Amina', null),
    (jsonb_build_object('name', 'Amina', 'picture', 'http://example.com/a.png'), 'Amina', null),
    (jsonb_build_object('name', 'Amina', 'picture', 'https://'), 'Amina', null),
    (jsonb_build_object('name', 'Amina', 'picture', 'https://example.com/' || repeat('a', 2100)), 'Amina', null)
  ) as t(meta, name, picture) loop
    u := gen_random_uuid();
    insert into auth.users (id, email, aud, role, raw_user_meta_data)
      values (u, u::text || '@check.local', 'authenticated', 'authenticated', c.meta);
    select * into p from public.profiles where profiles.id = u;
    if p.display_name is distinct from c.name or p.avatar_url is distinct from c.picture then
      raise exception 'a provider gave % and the profile kept % and %', c.meta, p.display_name, p.avatar_url;
    end if;
  end loop;
  raise notice 'a provider''s name is cut at 60 and no picture is taken from its editable details';
end
$$;
rollback;
