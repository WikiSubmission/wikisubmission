-- A contributor reads everything a contributor reads, and edits only what they have been granted.
-- Until now the role alone let a contributor change every concern of the dashboard; now edit
-- rights are given a concern at a time, and for communities an area at a time and for the
-- Quran's translations a language at a time: someone keeping Australia's communities asks for
-- the United States' as for any other part of the work, and reads them meanwhile. Developers and
-- above edit everything, as before, and approve or decline the requests; admins grant and take
-- back on a member's page. Contributors start with no grants: an admin gives back what each needs.
--
-- The concerns: the Library (its works, shelves, topics, authors, text and files), its positions
-- (SubmissionAI's statements and their evidence), the Quran's translations (by language), its
-- recitations, music, the communities (by area, the area each community is listed under) and the
-- online groups. A grant's scope is '' for the whole concern.

create table public.contribution_grants (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  concern text not null check (concern in (
    'library', 'library-positions', 'quran-translations', 'quran-recitations', 'music',
    'communities', 'online-communities'
  )),
  scope text not null default '' check (length(scope) <= 40 and scope !~ '[[:cntrl:]]'),
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (profile_id, concern, scope)
);

create index contribution_grants_granted_by on public.contribution_grants (granted_by);

comment on table public.contribution_grants is 'What each contributor may edit: a concern, and within it an area or a language, or the whole of it where scope is empty. Written only through grant_contribution, revoke_contribution and decide_contribution_request.';

alter table public.contribution_grants enable row level security;
create policy "Their own grants, or every grant for developers"
  on public.contribution_grants for select to authenticated
  using (profile_id = (select auth.uid()) or public.has_role('developer'));
grant select on public.contribution_grants to authenticated;

create table public.contribution_requests (
  id uuid primary key default public.uuid7(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  concern text not null check (concern in (
    'library', 'library-positions', 'quran-translations', 'quran-recitations', 'music',
    'communities', 'online-communities'
  )),
  scope text not null default '' check (length(scope) <= 40 and scope !~ '[[:cntrl:]]'),
  note text not null default '' check (length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.contribution_requests is 'A contributor asking to edit a concern (and an area or a language of it), pending until a developer or above approves or declines it. Written only through request_contribution and decide_contribution_request.';

-- One open request a person, concern and scope: asking again rewrites its note.
create unique index contribution_requests_open
  on public.contribution_requests (profile_id, concern, scope) where status = 'pending';
create index contribution_requests_by_status on public.contribution_requests (status, created_at desc);
create index contribution_requests_profile_id on public.contribution_requests (profile_id);
create index contribution_requests_decided_by on public.contribution_requests (decided_by);

alter table public.contribution_requests enable row level security;
create policy "Their own requests, or every request for developers"
  on public.contribution_requests for select to authenticated
  using (profile_id = (select auth.uid()) or public.has_role('developer'));
grant select on public.contribution_requests to authenticated;

-- Whether the reader may edit a concern, or the given area or language of it: a developer or
-- above always; a contributor with a grant of the whole concern or of that scope.
create function public.can_contribute(p_concern text, p_scope text default '') returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('developer') or (
    public.has_role('contributor') and exists (
      select 1 from public.contribution_grants g
      where g.profile_id = (select auth.uid()) and g.concern = p_concern
        and (g.scope = '' or g.scope = coalesce(p_scope, ''))
    )
  );
$$;
comment on function public.can_contribute(text, text) is 'Whether the reader may edit a concern, or an area or a language of it: developers and above always, a contributor with a grant of the whole concern or of that scope.';

-- A community by the area it is listed under; one that does not exist yet needs the whole concern.
create function public.can_keep_community(p_community text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_contribute(
    'communities', coalesce((select c.area from public.communities c where c.id = p_community), '')
  );
$$;

-- Saving a community: its area as it is, and as the change would make it; a new one by the area
-- it is given.
create function public.can_save_community(p_id text, p_patch jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  was text;
begin
  select c.area into was from public.communities c where c.id = p_id;
  if not found then
    return public.can_contribute('communities', coalesce(p_patch->>'area', ''));
  end if;
  if not public.can_contribute('communities', was) then return false; end if;
  return not (p_patch ? 'area') or public.can_contribute('communities', coalesce(p_patch->>'area', ''));
end;
$$;

-- A contact or a place is shared between communities: changing one needs every area it serves,
-- and the community it is added through; one that serves none needs the whole concern.
create function public.can_keep_contact(p_community text, p_contact uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_community is null or public.can_keep_community(p_community))
    and (p_contact is null or not exists (
      select 1 from public.community_contacts cc join public.communities c on c.id = cc.community_id
      where cc.contact_id = p_contact and not public.can_contribute('communities', c.area)
    ))
    and (p_community is not null or public.can_contribute('communities') or exists (
      select 1 from public.community_contacts cc where cc.contact_id = p_contact
    ));
$$;

create function public.can_keep_location(p_community text, p_location uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_community is null or public.can_keep_community(p_community))
    and (p_location is null or not exists (
      select 1 from public.community_locations cl join public.communities c on c.id = cl.community_id
      where cl.location_id = p_location and not public.can_contribute('communities', c.area)
    ))
    and (p_community is not null or public.can_contribute('communities') or exists (
      select 1 from public.community_locations cl where cl.location_id = p_location
    ));
$$;

-- The dashboard asks can_contribute; the rest are asked only inside the functions that write.
revoke execute on function public.can_contribute(text, text) from public, anon;
revoke execute on function public.can_keep_community(text) from public, anon, authenticated;
revoke execute on function public.can_save_community(text, jsonb) from public, anon, authenticated;
revoke execute on function public.can_keep_contact(text, uuid) from public, anon, authenticated;
revoke execute on function public.can_keep_location(text, uuid) from public, anon, authenticated;
grant execute on function public.can_contribute(text, text) to authenticated;

-- Every function that let any contributor write now asks the concern, and the scope where the
-- change has one. Each is rewritten from its own definition with its role check swapped, so its
-- body and grants stay as they were; one that lacks the check stops the migration. The checks
-- that only read (a community's history, the team, a chat's protected words, a member choosing a
-- community) keep the role.
do $$
declare
  r record;
  def text;
  n integer;
begin
  for r in select * from (values
    ('add_library_resource', 'public.can_contribute(''library'')'),
    ('remove_library_author', 'public.can_contribute(''library'')'),
    ('remove_library_part', 'public.can_contribute(''library'')'),
    ('remove_library_resource', 'public.can_contribute(''library'')'),
    ('remove_library_shelf', 'public.can_contribute(''library'')'),
    ('remove_library_topic', 'public.can_contribute(''library'')'),
    ('reorder_library_shelves', 'public.can_contribute(''library'')'),
    ('reorder_library_works', 'public.can_contribute(''library'')'),
    ('replace_library_text', 'public.can_contribute(''library'')'),
    ('request_library_hosting', 'public.can_contribute(''library'')'),
    ('save_library_author', 'public.can_contribute(''library'')'),
    ('save_library_part', 'public.can_contribute(''library'')'),
    ('save_library_shelf', 'public.can_contribute(''library'')'),
    ('save_library_topic', 'public.can_contribute(''library'')'),
    ('save_library_work', 'public.can_contribute(''library'')'),
    ('set_library_author', 'public.can_contribute(''library'')'),
    ('set_library_author_role', 'public.can_contribute(''library'')'),
    ('set_library_publication', 'public.can_contribute(''library'')'),
    ('set_library_topic', 'public.can_contribute(''library'')'),
    ('add_ai_evidence', 'public.can_contribute(''library-positions'')'),
    ('remove_ai_evidence', 'public.can_contribute(''library-positions'')'),
    ('save_ai_position', 'public.can_contribute(''library-positions'')'),
    ('set_ai_position_topic', 'public.can_contribute(''library-positions'')'),
    ('save_quran_text', 'public.can_contribute(''quran-translations'', p_column)'),
    ('save_quran_reciter', 'public.can_contribute(''quran-recitations'')'),
    ('music_patch_check', 'public.can_contribute(''music'')'),
    ('reorder_music', 'public.can_contribute(''music'')'),
    ('save_community', 'public.can_save_community(p_id, p_patch)'),
    ('save_meetup', 'public.can_keep_community(p_community)'),
    ('link_contact', 'public.can_keep_community(p_community)'),
    ('unlink_contact', 'public.can_keep_community(p_community)'),
    ('link_location', 'public.can_keep_community(p_community)'),
    ('unlink_location', 'public.can_keep_community(p_community)'),
    ('save_contact', 'public.can_keep_contact(p_community, p_id)'),
    ('save_location', 'public.can_keep_location(p_community, p_id)'),
    ('save_online_community', 'public.can_contribute(''online-communities'')'),
    ('save_online_contact', 'public.can_contribute(''online-communities'')'),
    ('link_online_contact', 'public.can_contribute(''online-communities'')'),
    ('unlink_online_contact', 'public.can_contribute(''online-communities'')'),
    ('reorder_online_communities', 'public.can_contribute(''online-communities'')')
  ) as m (fn, check_expr)
  loop
    select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.proname = r.fn;
    if n <> 1 then raise exception '% is % functions, not one', r.fn, n; end if;
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.proname = r.fn;
    if position('public.has_role(''contributor'')' in def) = 0 then
      raise exception '% has no contributor check to replace', r.fn;
    end if;
    execute replace(def, 'public.has_role(''contributor'')', r.check_expr);
  end loop;
end;
$$;

-- What a scope may be for its concern: an area for communities, a translation for the Quran's
-- translations, and nothing narrower for the rest.
create function public.contribution_scope_ok(p_concern text, p_scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_scope, '') = '' or case p_concern
    -- The areas communities_area_check allows, as apps/web/lib/areas.ts names them.
    when 'communities' then p_scope = any (array[
      'united_states', 'canada', 'south_america', 'europe', 'middle_east', 'north_africa',
      'sub_saharan_africa', 'central_asia', 'south_asia', 'east_asia', 'australia', 'new_zealand'
    ])
    when 'quran-translations' then exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'quran_verses' and c.column_name = p_scope
        and c.data_type = 'text' and c.column_name not in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
    )
    else false
  end;
$$;
revoke execute on function public.contribution_scope_ok(text, text) from public, anon, authenticated;

-- A contributor asks to edit a concern, or an area or a language of it, with a note for whoever
-- decides. Asking again while one is open rewrites its note. Someone who may already edit it is
-- told so.
create function public.request_contribution(p_concern text, p_scope text default '', p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_scope text := btrim(coalesce(p_scope, ''));
  out_id uuid;
begin
  if not public.has_role('contributor') then
    raise exception 'only a contributor asks to edit' using errcode = '42501';
  end if;
  if p_concern not in ('library', 'library-positions', 'quran-translations', 'quran-recitations', 'music', 'communities', 'online-communities') then
    raise exception 'no such concern' using errcode = '23514';
  end if;
  if not public.contribution_scope_ok(p_concern, v_scope) then
    raise exception 'no such scope for this concern' using errcode = '23514';
  end if;
  if public.can_contribute(p_concern, v_scope) then
    raise exception 'you may already edit this' using errcode = '23514';
  end if;
  insert into public.contribution_requests (profile_id, concern, scope, note)
    values ((select auth.uid()), p_concern, v_scope, left(btrim(coalesce(p_note, '')), 500))
  on conflict (profile_id, concern, scope) where status = 'pending'
    do update set note = excluded.note
  returning id into out_id;
  return out_id;
end;
$$;

-- A developer or above approves a request, which grants it, or declines it.
create function public.decide_contribution_request(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  req public.contribution_requests;
begin
  if not public.has_role('developer') then
    raise exception 'only a developer or above decides requests' using errcode = '42501';
  end if;
  update public.contribution_requests r set
    status = case when p_approve then 'approved' else 'declined' end,
    decided_by = (select auth.uid()), decided_at = now()
  where r.id = p_id and r.status = 'pending'
  returning r.* into req;
  if not found then raise exception 'no open request' using errcode = 'P0002'; end if;
  if p_approve then
    insert into public.contribution_grants (profile_id, concern, scope, granted_by)
      values (req.profile_id, req.concern, req.scope, (select auth.uid()))
    on conflict do nothing;
  end if;
end;
$$;

-- An admin grants a contributor a concern, or an area or a language of it, from their page.
create function public.grant_contribution(p_profile uuid, p_concern text, p_scope text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_scope text := btrim(coalesce(p_scope, ''));
begin
  if not public.has_role('admin') then
    raise exception 'only an admin grants' using errcode = '42501';
  end if;
  if p_concern not in ('library', 'library-positions', 'quran-translations', 'quran-recitations', 'music', 'communities', 'online-communities') then
    raise exception 'no such concern' using errcode = '23514';
  end if;
  if not public.contribution_scope_ok(p_concern, v_scope) then
    raise exception 'no such scope for this concern' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.profiles p where p.id = p_profile and p.role = 'contributor'
  ) then
    raise exception 'grants are for contributors; developers and above edit everything' using errcode = '23514';
  end if;
  insert into public.contribution_grants (profile_id, concern, scope, granted_by)
    values (p_profile, p_concern, v_scope, (select auth.uid()))
  on conflict do nothing;
  -- A grant answers any request for it that was still open.
  update public.contribution_requests r set status = 'approved', decided_by = (select auth.uid()), decided_at = now()
    where r.profile_id = p_profile and r.concern = p_concern and r.scope = v_scope and r.status = 'pending';
end;
$$;

-- An admin takes a grant back.
create function public.revoke_contribution(p_profile uuid, p_concern text, p_scope text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin') then
    raise exception 'only an admin takes a grant back' using errcode = '42501';
  end if;
  delete from public.contribution_grants g
    where g.profile_id = p_profile and g.concern = p_concern and g.scope = btrim(coalesce(p_scope, ''));
  if not found then raise exception 'no such grant' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.request_contribution(text, text, text) from public, anon;
revoke execute on function public.decide_contribution_request(uuid, boolean) from public, anon;
revoke execute on function public.grant_contribution(uuid, text, text) from public, anon;
revoke execute on function public.revoke_contribution(uuid, text, text) from public, anon;
grant execute on function public.request_contribution(text, text, text) to authenticated;
grant execute on function public.decide_contribution_request(uuid, boolean) to authenticated;
grant execute on function public.grant_contribution(uuid, text, text) to authenticated;
grant execute on function public.revoke_contribution(uuid, text, text) to authenticated;
