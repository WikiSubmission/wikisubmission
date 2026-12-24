-- Who may add to a collection is one of three: every Studio contributor (`open`), its keeper
-- alone, or the contributors its keeper invites. Developers and above keep every collection, so
-- none of this stops them.
alter table public.studio_albums add column invite_only boolean not null default false;

create table public.studio_album_invites (
  album uuid not null references public.studio_albums on delete cascade,
  member uuid not null references public.profiles on delete cascade,
  primary key (album, member)
);
create index on public.studio_album_invites (member);
-- Read and written through the functions below alone.
alter table public.studio_album_invites enable row level security;
revoke all on public.studio_album_invites from anon, authenticated;

create function public.studio_invited(p_album uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.studio_album_invites i
    join public.studio_albums al on al.id = i.album
    where i.album = p_album and al.invite_only and i.member = (select auth.uid()))
$$;

create or replace function public.studio_admits(p_album uuid, p_medium text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  al public.studio_albums;
begin
  select * into al from public.studio_albums where id = p_album;
  if not public.can_contribute('studio') or al.id is null
    or not (al.open or public.studio_keeps(p_album) or public.studio_invited(p_album)) then
    raise insufficient_privilege;
  end if;
  if al.shelf <> 'archives' and al.shelf <> p_medium then
    raise exception 'It is of another category' using errcode = '23514';
  end if;
end $$;

drop function public.studio_collections(text[], text, text);
create function public.studio_collections(p_states text[] default array['draft', 'review'], p_shelf text default null, p_query text default '')
returns table(id uuid, title text, shelf text, open boolean, credit text, source text, rights text, terms text, keeper text, mine boolean, keeps boolean, adds boolean, pieces bigint, firsts uuid[], newest timestamptz, ai_label boolean, invite_only boolean, invited boolean)
language sql stable security definer set search_path = '' as $$
  select al.id, al.title, al.shelf, al.open, al.credit, al.source, al.rights, al.terms,
    coalesce(p.display_name, ''), coalesce(al.owner = (select auth.uid()), false), k.keeps,
    k.keeps or ((al.open or k.invited) and (select public.can_contribute('studio'))),
    coalesce(f.pieces, 0), coalesce(f.firsts, '{}'), greatest(al.created_at, f.newest), al.ai_label,
    al.invite_only, k.invited
  from public.studio_albums al
  cross join lateral (select public.studio_keeps(al.id) as keeps, public.studio_invited(al.id) as invited) k
  left join public.profiles p on p.id = al.owner
  left join public.studio_fold(p_states, null, p_query) f on f.album = al.id
  where public.has_role('contributor') and (p_shelf is null or al.shelf = p_shelf)
    and (f.pieces > 0 or (p_states @> array['draft','review']
      and (btrim(p_query) = '' or strpos(lower(al.title), lower(btrim(p_query))) > 0)))
$$;

create function public.set_studio_access(p_id uuid, p_access text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.studio_keeps(p_id) then raise insufficient_privilege; end if;
  if p_access not in ('all', 'closed', 'invited') then
    raise exception 'No such access' using errcode = '23514';
  end if;
  -- Invitations stay through the other two, for when it is set back.
  update public.studio_albums set open = p_access = 'all', invite_only = p_access = 'invited'
    where id = p_id;
end $$;

-- Those a keeper may invite: whoever may edit in Studio and could not already add as they please,
-- and whoever is invited already.
create function public.studio_invitees(p_id uuid)
returns table(member uuid, name text, invited boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, public.account_name(p), i.member is not null
  from public.profiles p
  join public.studio_albums al on al.id = p_id
  left join public.studio_album_invites i on i.album = al.id and i.member = p.id
  where public.studio_keeps(p_id) and (i.member is not null or (
    p.id is distinct from al.owner
    and public.role_rank(p.role) < public.role_rank('developer')
    and exists (select from public.contribution_grants g where g.profile_id = p.id and g.concern = 'studio')))
  order by 2, 1
$$;

create function public.set_studio_invite(p_id uuid, p_member uuid, p_invited boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  said text;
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
  -- One invited is named among the collaborators on its page, by the name they chose to go by
  -- and never one taken from their address.
  select left(btrim(display_name), 120) into said from public.profiles where id = p_member;
  if coalesce(said, '') <> '' then
    update public.studio_albums set contributors = array_append(contributors, said)
      where id = p_id and cardinality(contributors) < 40
        and not exists (select from unnest(contributors) c where lower(c) = lower(said));
  end if;
end $$;

revoke all on function public.studio_invited(uuid), public.studio_collections(text[], text, text),
  public.set_studio_access(uuid, text), public.studio_invitees(uuid),
  public.set_studio_invite(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.studio_collections(text[], text, text),
  public.set_studio_access(uuid, text), public.studio_invitees(uuid),
  public.set_studio_invite(uuid, uuid, boolean) to authenticated;
