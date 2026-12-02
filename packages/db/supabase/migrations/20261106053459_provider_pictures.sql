-- A provider's picture reaches the profile whenever the provider gives one, not only at sign-up.
-- Google sends one; Apple and a passkey send none. Until here the profile took the picture once,
-- as the account row was made, so a person who signed in with Apple first and Google later, or
-- whose Google picture arrived or changed after that, kept the monogram. Now one function picks
-- the picture from what the account holds, the account's metadata first and then its identities
-- by their last sign-in, and three triggers apply it: at sign-up, when the metadata changes and
-- when an identity is added or refreshed. No picture means the monogram, as before. Existing
-- profiles without one are filled from the same source below. Google's address names a size
-- (96 by default); it is asked at 256, enough for the largest avatar on a dense screen.
create or replace function public.provider_picture(p_user uuid, p_meta jsonb)
  returns text
  language sql
  stable
  security definer
  set search_path = ''
as $$
  select case when p like 'https://lh3.googleusercontent.com/%'
    then regexp_replace(p, '=s[0-9]+(-c)?$', '=s256-c') else p end
  from (
    select coalesce(p_meta ->> 'avatar_url', p_meta ->> 'picture') as p, 0 as rank, null::timestamptz as at
    union all
    select coalesce(i.identity_data ->> 'avatar_url', i.identity_data ->> 'picture'), 1, i.last_sign_in_at
      from auth.identities i where i.user_id = p_user
  ) candidates
  where p is not null and length(p) <= 2048
    and p ~ '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$'
  order by rank, at desc nulls last
  limit 1
$$;
comment on function public.provider_picture(uuid, jsonb) is
  'The picture a sign-in provider gave the account, as an https address, Google''s at 256: the metadata''s, else the latest identity''s; null means the monogram.';
revoke all on function public.provider_picture(uuid, jsonb) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url, providers)
  values (
    new.id,
    new.email,
    left(btrim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, ''), '@', 1)
    )), 60),
    public.provider_picture(new.id, new.raw_user_meta_data),
    coalesce(
      (select array_agg(p) from jsonb_array_elements_text(new.raw_app_meta_data -> 'providers') as p),
      '{}'
    )
  )
  on conflict (id) do update set
    email = excluded.email,
    providers = excluded.providers,
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url);
  return new;
end
$$;

-- The account's metadata changed: the provider's picture, as it now stands, onto the profile.
create or replace function public.handle_user_picture() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
    set avatar_url = public.provider_picture(new.id, new.raw_user_meta_data)
    where id = new.id and avatar_url is distinct from public.provider_picture(new.id, new.raw_user_meta_data);
  return new;
end
$$;
revoke all on function public.handle_user_picture() from public, anon, authenticated;
create or replace trigger on_auth_user_picture_changed
  after update of raw_user_meta_data on auth.users
  for each row when (
    coalesce(old.raw_user_meta_data ->> 'avatar_url', old.raw_user_meta_data ->> 'picture')
    is distinct from
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  execute function public.handle_user_picture();

-- An identity added, refreshed or unlinked: the same, for the account it belongs to.
create or replace function public.handle_identity_picture() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  account uuid := coalesce(new.user_id, old.user_id);
  picture text;
begin
  select public.provider_picture(u.id, u.raw_user_meta_data) into picture
    from auth.users u where u.id = account;
  update public.profiles set avatar_url = picture
    where id = account and avatar_url is distinct from picture;
  return null;
end
$$;
revoke all on function public.handle_identity_picture() from public, anon, authenticated;
create or replace trigger on_auth_identity_picture_changed
  after insert or update of identity_data or delete on auth.identities
  for each row execute function public.handle_identity_picture();

-- The profiles made before this, filled where a provider has a picture they never took.
do $$
declare
  filled integer;
begin
  update public.profiles p
    set avatar_url = public.provider_picture(u.id, u.raw_user_meta_data)
    from auth.users u
    where u.id = p.id and p.avatar_url is null
      and public.provider_picture(u.id, u.raw_user_meta_data) is not null;
  get diagnostics filled = row_count;
  raise notice 'provider pictures: % profile(s) filled', filled;
end $$;
