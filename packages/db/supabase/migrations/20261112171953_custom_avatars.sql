-- A picture a person chooses for themselves, on the site or in the app: a photo of their own or
-- one made in the editor, a tile tone with their initials or a glyph. It is a file in the public
-- `avatars` bucket under the person's own folder, named anew each time so no cache keeps the one
-- before. `avatar_url` stays the sign-in provider's, which the triggers of migration
-- 20261106053459 rewrite whenever the provider's data changes; the chosen picture is beside it,
-- never in it, so a provider's change never takes it away. Every surface shows the chosen picture,
-- else the provider's, else the monogram.

alter table public.profiles
  -- `<id>/<name>.<png|jpg|webp>` in the avatars bucket, the person's own folder; null when none
  -- is chosen.
  add column avatar_path text,
  -- The editor's settings for a picture made in it, so the editor reopens on them; nothing is
  -- drawn from it. Null for a photo and for none.
  add column avatar_style jsonb;

alter table public.profiles
  add constraint profiles_avatar_path_own check (
    avatar_path is null
    or avatar_path ~ ('^' || id::text || '/[A-Za-z0-9_-]{1,64}\.(png|jpg|webp)$')
  ),
  add constraint profiles_avatar_style_shape check (
    avatar_style is null or (
      avatar_path is not null
      and jsonb_typeof(avatar_style) = 'object'
      and avatar_style ?& array['tone', 'mark']
      and avatar_style - 'tone' - 'mark' = '{}'::jsonb
      and avatar_style ->> 'tone' in ('amber', 'indigo', 'plum', 'rose', 'sage', 'teal')
      and avatar_style ->> 'mark' in (
        'initials', 'moon', 'sun', 'star', 'book', 'leaf', 'heart', 'music', 'globe', 'sparkle'
      )
    )
  );

comment on column public.profiles.avatar_url is
  'The sign-in provider''s picture, kept in step with the provider by triggers. A chosen picture (avatar_path) shows over it.';
comment on column public.profiles.avatar_path is
  'The picture the person chose, as <id>/<name>.<png|jpg|webp> in the public avatars bucket; null for none. Shown over avatar_url.';
comment on column public.profiles.avatar_style is
  'The editor''s settings for a picture made in it, {"tone", "mark"}, so the editor reopens on them; null for a photo or none.';

/*
 * The signed-in person's chosen picture: a file they have put in their own folder of the bucket,
 * with the editor's settings when they made it there. Answers the path it replaces, or null, so
 * the client removes that file once this one stands.
 */
create function public.set_avatar(p_path text, p_style jsonb default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  previous text;
begin
  if me is null then
    raise exception 'Sign in to choose a picture.' using errcode = '42501';
  end if;
  if p_path is null or p_path !~ ('^' || me::text || '/[A-Za-z0-9_-]{1,64}\.(png|jpg|webp)$') then
    raise exception 'not a picture in your own folder' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = p_path) then
    raise exception 'no such picture' using errcode = '22023';
  end if;
  select p.avatar_path into previous from public.profiles p where p.id = me for update;
  if not found then
    raise exception 'no such account';
  end if;
  -- The style's shape is the column's check, held in one place.
  begin
    update public.profiles set avatar_path = p_path, avatar_style = p_style where id = me;
  exception when check_violation then
    raise exception 'not a picture''s style' using errcode = '22023';
  end;
  return nullif(previous, p_path);
end;
$$;
comment on function public.set_avatar(text, jsonb) is
  'The signed-in person''s chosen picture, a file in their own folder of the avatars bucket, with the editor''s settings when made there. Returns the path it replaced, for the client to remove.';

/* The chosen picture taken away: the provider's shows again, else the monogram. */
create function public.clear_avatar() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  previous text;
begin
  if me is null then
    raise exception 'Sign in to choose a picture.' using errcode = '42501';
  end if;
  select p.avatar_path into previous from public.profiles p where p.id = me for update;
  update public.profiles set avatar_path = null, avatar_style = null
    where id = me and avatar_path is not null;
  return previous;
end;
$$;
comment on function public.clear_avatar() is
  'Takes away the signed-in person''s chosen picture. Returns the path it held, for the client to remove.';

revoke all on function public.set_avatar(text, jsonb), public.clear_avatar()
  from public, anon, authenticated;
grant execute on function public.set_avatar(text, jsonb), public.clear_avatar()
  to authenticated, service_role;

-- The team shows the chosen picture as every other surface does, so team() answers its path too.
drop function public.team();
create function public.team()
  returns table(
    id uuid, name text, avatar_url text, avatar_path text, bio text, role public.app_role,
    community_id text, created_at timestamptz
  )
  language sql stable security definer set search_path = '' as $$
    select p.id, public.account_name(p), p.avatar_url, p.avatar_path, p.bio, p.role, p.community_id,
      p.created_at
    from public.profiles p
    where public.has_role('contributor') and public.role_rank(p.role) > public.role_rank('member');
$$;
revoke all on function public.team() from public, anon, authenticated;
grant execute on function public.team() to authenticated, service_role;

-- The bucket, where the Storage service runs: public, so every surface shows a picture by its
-- address with no session; a person reads, adds, replaces and removes the files in their own
-- folder alone, named as set_avatar takes them. Clients send a 512 square, well under the limit.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Storage is not running here; the avatars bucket is left out.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
  on conflict (id) do update set public = excluded.public,
    file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "Members read their own avatars" on storage.objects;
  drop policy if exists "Members add their own avatars" on storage.objects;
  drop policy if exists "Members replace their own avatars" on storage.objects;
  drop policy if exists "Members remove their own avatars" on storage.objects;
  create policy "Members read their own avatars" on storage.objects
    for select to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
  create policy "Members add their own avatars" on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
      and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(png|jpg|webp)$'
    );
  create policy "Members replace their own avatars" on storage.objects
    for update to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (
      bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
      and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(png|jpg|webp)$'
    );
  create policy "Members remove their own avatars" on storage.objects
    for delete to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
end
$$;
