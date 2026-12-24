-- Collaborators on anything that has them, named by email, or picked as an account. An address is
-- private: whoever typed it in reads it, an account picked by someone never shows theirs, and a
-- public page shows only the name and picture of an account, found when the page is read, so one
-- who signs up later appears by themselves. Studio's collections are
-- the first; another area joins by naming its kind in `keeps_collaborators` and
-- `shows_collaborators` and putting `forget_collaborators` on its table
-- (docs/Features/collaborators.md).

create table public.collaborators (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z]+(_[a-z]+)*$'),
  -- The thing's own id, as text, whatever its type.
  subject text not null,
  email text check (email = lower(btrim(email)) and length(email) <= 254
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  member uuid references public.profiles on delete cascade,
  added_at timestamptz not null default now(),
  check (num_nonnulls(email, member) = 1),
  unique (kind, subject, email),
  unique (kind, subject, member)
);
create index on public.collaborators (email);
create index on public.collaborators (member);
-- Read and written through the functions below alone.
alter table public.collaborators enable row level security;
revoke all on public.collaborators from anon, authenticated;

-- Whether the viewer says who collaborates on it. A kind not named here is nobody's.
create function public.keeps_collaborators(p_kind text, p_subject text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case p_kind
    when 'studio_album' then public.studio_keeps(p_subject::uuid)
  end, false)
$$;

-- Whether a guest may see it, and so who worked on it.
create function public.shows_collaborators(p_kind text, p_subject text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case p_kind
    when 'studio_album' then exists (select from public.studio_albums al
      join public.studio_assets a on a.album = al.id
      where al.id = p_subject::uuid and (a.state = 'review'
        or public.link_opens(a.id::text, a.code) or public.link_opens(al.id::text, al.code)))
  end, false)
$$;

-- The account an address belongs to. Only a confirmed address counts, so nobody stands in for one
-- that is not theirs.
create function public.account_of(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u where lower(u.email) = p_email and u.email_confirmed_at is not null
  order by u.created_at limit 1
$$;

-- For whoever keeps it: each one, their address where it was typed in, and their account, or nulls
-- while the address has none.
create function public.collaborators_of(p_kind text, p_subject text)
returns table(id uuid, member uuid, email text, name text, avatar_url text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.member, c.email, case when p.id is null then null else public.account_name(p) end,
    p.avatar_url, p.avatar_path
  from public.collaborators c
  left join public.profiles p on p.id = coalesce(c.member, public.account_of(c.email))
  where c.kind = p_kind and c.subject = p_subject and public.keeps_collaborators(p_kind, p_subject)
  order by c.added_at, c.email
$$;

-- For its public page: those with an account and a name they chose to go by. No address, and no
-- name taken from one.
create function public.public_collaborators(p_kind text, p_subject text)
returns table(name text, avatar_url text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select left(btrim(p.display_name), 120), p.avatar_url, p.avatar_path
  from public.collaborators c
  join public.profiles p on p.id = coalesce(c.member, public.account_of(c.email))
  where c.kind = p_kind and c.subject = p_subject and btrim(p.display_name) <> ''
    and public.shows_collaborators(p_kind, p_subject)
  group by p.id
  order by min(c.added_at), 1
$$;

create function public.add_collaborators(p_kind text, p_subject text, p_emails text[],
  p_members uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.keeps_collaborators(p_kind, p_subject) then raise insufficient_privilege; end if;
  -- One already here as an account is not added again by address, nor the other way.
  insert into public.collaborators (kind, subject, email)
    select p_kind, p_subject, lower(btrim(e)) from unnest(p_emails) as e
    where not exists (select from public.collaborators c where c.kind = p_kind
      and c.subject = p_subject and c.member = public.account_of(lower(btrim(e))))
    on conflict do nothing;
  insert into public.collaborators (kind, subject, member)
    select p_kind, p_subject, m from unnest(p_members) as m
    where not exists (select from public.collaborators c where c.kind = p_kind
      and c.subject = p_subject and public.account_of(c.email) = m)
    on conflict do nothing;
  if (select count(*) from public.collaborators where kind = p_kind and subject = p_subject) > 40 then
    raise exception 'At most 40 collaborators' using errcode = '23514';
  end if;
end $$;

create function public.remove_collaborator(p_kind text, p_subject text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.keeps_collaborators(p_kind, p_subject) then raise insufficient_privilege; end if;
  delete from public.collaborators where id = p_id and kind = p_kind and subject = p_subject;
end $$;

-- On a kind's table, with the kind as its argument: a thing that goes takes its collaborators.
create function public.forget_collaborators() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.collaborators where kind = tg_argv[0] and subject = old.id::text;
  return old;
end $$;
create trigger forget_collaborators after delete on public.studio_albums
  for each row execute function public.forget_collaborators('studio_album');

-- An account that is deleted takes its address off everything, as its own rows go with it.
create function public.forget_collaborator_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.collaborators where email = lower(old.email);
  return old;
end $$;
create trigger forget_collaborator_account after delete on public.profiles
  for each row when (old.email is not null) execute function public.forget_collaborator_account();

-- One invited to add to a collection is a collaborator as their account, which shows their name only
-- where they chose one, and never their address to whoever invited them.
create or replace function public.set_studio_invite(p_id uuid, p_member uuid, p_invited boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  if not p_invited then
    delete from public.studio_album_invites where album = p_id and member = p_member;
    return;
  end if;
  if not exists (select from public.contribution_grants g where g.profile_id = p_member and g.concern = 'studio') then
    raise exception 'They have no Studio editing' using errcode = '23514';
  end if;
  insert into public.studio_album_invites (album, member) values (p_id, p_member) on conflict do nothing;
  if (select count(*) from public.collaborators
      where kind = 'studio_album' and subject = p_id::text) < 40 then
    perform public.add_collaborators('studio_album', p_id::text, '{}', array[p_member]);
  end if;
end $$;

revoke all on function public.keeps_collaborators(text, text), public.shows_collaborators(text, text),
  public.account_of(text), public.collaborators_of(text, text), public.public_collaborators(text, text),
  public.add_collaborators(text, text, text[], uuid[]), public.remove_collaborator(text, text, uuid),
  public.forget_collaborators(), public.forget_collaborator_account()
  from public, anon, authenticated;
grant execute on function public.public_collaborators(text, text) to anon, authenticated;
grant execute on function public.collaborators_of(text, text),
  public.add_collaborators(text, text, text[], uuid[]), public.remove_collaborator(text, text, uuid)
  to authenticated;
