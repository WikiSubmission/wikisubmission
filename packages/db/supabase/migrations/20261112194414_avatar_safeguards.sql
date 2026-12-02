-- Avatar uploads are bounded per account. Retired files stay queued until Storage removes them.
create table public.avatar_removals (
  path text primary key,
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
alter table public.avatar_removals enable row level security;
revoke all on public.avatar_removals from public, anon, authenticated;
grant all on public.avatar_removals to service_role;

create function public.limit_avatar_uploads() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  folder text := split_part(new.name, '/', 1);
begin
  if new.bucket_id <> 'avatars' then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('avatar:' || folder, 0));
  if not exists (select 1 from public.profiles where id::text = folder) then
    raise exception 'no such account' using errcode = '42501';
  end if;
  if exists (select 1 from public.avatar_removals where path = new.name) then
    raise exception 'Upload the picture with a new name.' using errcode = '22023';
  end if;
  if (select count(*) from storage.objects where bucket_id = 'avatars'
      and split_part(name, '/', 1) = folder and id is distinct from new.id) >= 20 then
    raise exception 'Remove an unused picture before uploading another.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_avatar_uploads() from public, anon, authenticated;
create trigger limit_avatar_uploads before insert or update of name, bucket_id on storage.objects
  for each row execute function public.limit_avatar_uploads();

create or replace function public.set_avatar(p_path text, p_style jsonb default null) returns text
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
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('avatar:' || me::text, 0));
  if exists (select 1 from public.avatar_removals where path = p_path) then
    raise exception 'Upload a new picture before choosing it.' using errcode = '22023';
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

-- A profile change queues the old object in the same transaction, including account deletion.
create function public.retire_profile_avatar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.avatar_path is not null and (tg_op = 'DELETE' or old.avatar_path is distinct from new.avatar_path) then
    insert into public.avatar_removals(path) values (old.avatar_path) on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function public.retire_profile_avatar() from public, anon, authenticated;
create trigger retire_profile_avatar after delete or update of avatar_path on public.profiles
  for each row execute function public.retire_profile_avatar();

-- Abandoned uploads get a day to be attached. Deleted accounts need no grace period.
-- The same account lock as set_avatar prevents a queued object from being attached afterward.
create function public.retire_unused_avatars() returns void
language plpgsql security definer set search_path = '' as $$
declare
  candidate record;
begin
  for candidate in
    select o.name from storage.objects o
    where o.bucket_id = 'avatars'
      and not exists (select 1 from public.avatar_removals r where r.path = o.name)
      and not exists (select 1 from public.profiles p where p.avatar_path = o.name)
      and (o.created_at < now() - interval '1 day'
        or not exists (select 1 from public.profiles p where p.id::text = split_part(o.name, '/', 1)))
    order by o.name limit 100
  loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('avatar:' || split_part(candidate.name, '/', 1), 0));
    if not exists (select 1 from public.profiles where avatar_path = candidate.name) then
      insert into public.avatar_removals(path) values (candidate.name) on conflict do nothing;
    end if;
  end loop;
  delete from public.avatar_removals where removed_at < now() - interval '90 days';
end;
$$;
revoke all on function public.retire_unused_avatars() from public, anon, authenticated;
grant execute on function public.retire_unused_avatars() to service_role;

-- A provider picture must belong to Google, never a host chosen in editable account metadata.
create or replace function public.provider_picture(p_user uuid, p_meta jsonb) returns text
language sql stable security definer set search_path = '' as $$
  select regexp_replace(coalesce(i.identity_data ->> 'avatar_url', i.identity_data ->> 'picture'), '=s[0-9]+(-c)?$', '=s256-c')
  from auth.identities i
  where i.user_id = p_user and i.provider = 'google'
    and length(coalesce(i.identity_data ->> 'avatar_url', i.identity_data ->> 'picture')) <= 2048
    and coalesce(i.identity_data ->> 'avatar_url', i.identity_data ->> 'picture') ~ '^https://lh[0-9]+\.googleusercontent\.com/[^[:space:]]+$'
  order by i.last_sign_in_at desc nulls last limit 1
$$;
comment on function public.provider_picture(uuid, jsonb) is
  'A Google identity picture on a Google image host; editable user metadata is ignored.';
update public.profiles p set avatar_url = public.provider_picture(p.id, null);
