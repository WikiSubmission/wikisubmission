-- Fails (raises) when a provider's picture stops reaching the profile: taken at sign-up, from
-- an identity added later when the metadata has none, following the metadata when it changes,
-- refused unless an https address, Google's asked at a size worth a large avatar, and back to the
-- monogram once no provider holds one.
-- Its own rows only; everything is rolled back.
begin;
do $$
declare
  a constant uuid := '00000000-0000-4000-8000-000000000081';
  b constant uuid := '00000000-0000-4000-8000-000000000082';
  instance constant uuid := '00000000-0000-0000-0000-000000000000';
  shown text;
begin
  -- Google at sign-up: the picture is on the profile as the account is made.
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id, raw_user_meta_data)
    values (a, 'pictures-a@check.local', now(), 'authenticated', 'authenticated', instance,
      '{"name": "A Person", "picture": "https://lh3.googleusercontent.com/a/one=s96-c"}');
  select avatar_url into shown from public.profiles where id = a;
  if shown <> 'https://lh3.googleusercontent.com/a/one=s256-c' then
    raise exception 'sign-up with a picture left the profile with %', shown;
  end if;

  -- The picture changes with the account: the profile follows.
  update auth.users set raw_user_meta_data = raw_user_meta_data || '{"picture": "https://lh3.googleusercontent.com/a/two=s96-c"}' where id = a;
  select avatar_url into shown from public.profiles where id = a;
  if shown <> 'https://lh3.googleusercontent.com/a/two=s256-c' then
    raise exception 'a changed picture left the profile with %', shown;
  end if;

  -- One that is not an https address is refused: the monogram, not a bad link.
  update auth.users set raw_user_meta_data = raw_user_meta_data || '{"picture": "http://example.com/x.png"}' where id = a;
  if (select avatar_url from public.profiles where id = a) is not null then
    raise exception 'an http picture reached the profile';
  end if;

  -- Apple first, no picture; Google linked later with one: the identity fills the profile.
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id, raw_user_meta_data)
    values (b, 'pictures-b@check.local', now(), 'authenticated', 'authenticated', instance, '{"name": "B Person"}');
  if (select avatar_url from public.profiles where id = b) is not null then
    raise exception 'a sign-up without a picture got one';
  end if;
  insert into auth.identities (id, user_id, provider, provider_id, identity_data, last_sign_in_at)
    values (gen_random_uuid(), b, 'google', 'google-sub-pictures-b',
      '{"sub": "google-sub-pictures-b", "picture": "https://lh3.googleusercontent.com/a/three=s96-c"}', now());
  select avatar_url into shown from public.profiles where id = b;
  if shown <> 'https://lh3.googleusercontent.com/a/three=s256-c' then
    raise exception 'a linked identity''s picture left the profile with %', shown;
  end if;

  -- The identity unlinked and the metadata without one: back to the monogram.
  delete from auth.identities where user_id = b;
  if (select avatar_url from public.profiles where id = b) is not null then
    raise exception 'a profile kept a picture no provider holds';
  end if;

  -- The function is the service's: no browser role runs it.
  if has_function_privilege('authenticated', 'public.provider_picture(uuid, jsonb)', 'execute')
    or has_function_privilege('anon', 'public.provider_picture(uuid, jsonb)', 'execute') then
    raise exception 'a browser role may run provider_picture';
  end if;
end $$;
rollback;
