-- Edit access for everyone with an account, one way on every surface, told and kept on record.
--
-- Until now only a contributor could ask to edit, and only a concern or an area of it, so the
-- person who runs a community had no way in but an email. Now:
--
-- - A scope has kinds. The whole concern is ''; the concern's own unit is written bare as before
--   (an area, a language), so the rows a shipped app build reads keep their meaning; a narrower
--   unit is 'kind:id' (community:tucson). A grant covers its scope and every scope inside it
--   (`contribution_within`), so Australia covers Melbourne. A concern lists its kinds and the
--   kinds a member may ask for (`contribution_kinds`, `contribution_member_kinds`); a new kind or
--   a concern opened to members is a line in each.
-- - Access is a grant, not a role. A member may ask for a kind the concern opens to members (one
--   community), and an approval grants it without making them a contributor, so they read the
--   contacts and drafts of the communities they keep (`kept_communities`) and nobody else's. A
--   contributor asks for anything, as before. A role change ends what the new role may not hold.
-- - A request may be withdrawn by its maker, and a decision carries a note to them (`answer`).
-- - Every step is kept in `contribution_events`, whoever took it: asked, note changed,
--   withdrawn, approved, declined, closed by a role change, granted, revoked, left, ended by a
--   role change. A revoke used to leave no trace.
-- - Each step that concerns someone else sends them a message (`notification_messages`), which
--   the notify worker delivers by push and email on the `account` stream: deciders hear of a new
--   request, and the person who asked hears the decision.
--
-- It also puts back the grant check `save_location` lost when 20261113010448 redefined it with
-- the plain contributor check, so a contributor could change any community's places.

-- The concerns and their scope kinds: the one place the database names them
-- (apps/web/lib/dashboard/contributions.ts names the same). The first kind is written bare.
create function public.contribution_kinds(p_concern text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_concern
    when 'communities' then array['area', 'community']
    when 'quran-translations' then array['language']
    when 'library' then '{}'::text[]
    when 'library-positions' then '{}'::text[]
    when 'quran-recitations' then '{}'::text[]
    when 'music' then '{}'::text[]
    when 'online-communities' then '{}'::text[]
  end;
$$;
comment on function public.contribution_kinds(text) is 'The kinds of scope a concern is granted in below the whole of it, the bare one first; null for no such concern.';

-- The kinds a member may ask for and hold. Every other grant is a contributor's.
create function public.contribution_member_kinds(p_concern text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_concern when 'communities' then array['community'] else '{}'::text[] end;
$$;
comment on function public.contribution_member_kinds(text) is 'The kinds of scope a member may ask for and hold in a concern: one community. The rest are a contributor''s.';

-- A scope's kind: '' for the whole concern, the concern's own kind for a bare scope, else its prefix.
create function public.contribution_scope_kind(p_concern text, p_scope text) returns text
language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_scope, '') = '' then ''
    when position(':' in p_scope) = 0 then (public.contribution_kinds(p_concern))[1]
    else split_part(p_scope, ':', 1)
  end;
$$;

alter table public.contribution_grants drop constraint contribution_grants_concern_check;
alter table public.contribution_grants drop constraint contribution_grants_scope_check;
alter table public.contribution_grants
  add constraint contribution_grants_concern_check check (public.contribution_kinds(concern) is not null),
  add constraint contribution_grants_scope_check check (length(scope) <= 80 and scope !~ '[[:cntrl:]]');
alter table public.contribution_requests drop constraint contribution_requests_concern_check;
alter table public.contribution_requests drop constraint contribution_requests_scope_check;
alter table public.contribution_requests drop constraint contribution_requests_status_check;
alter table public.contribution_requests
  add constraint contribution_requests_concern_check check (public.contribution_kinds(concern) is not null),
  add constraint contribution_requests_scope_check check (length(scope) <= 80 and scope !~ '[[:cntrl:]]'),
  add constraint contribution_requests_status_check
    check (status in ('pending', 'approved', 'declined', 'withdrawn', 'closed')),
  add column answer text not null default '' check (length(answer) <= 500);
comment on column public.contribution_requests.answer is 'The decider''s note to the person who asked, sent with the decision; empty for none.';
comment on column public.contribution_requests.status is 'pending until decided; approved or declined by a developer or above, withdrawn by its maker, or closed when a role change left it nothing to grant.';
comment on table public.contribution_requests is 'Someone asking to edit a concern, or an area, a language or a community of it, pending until a developer or above decides it or its maker withdraws it. Written only through request_contribution, withdraw_contribution_request and decide_contribution_request.';
comment on table public.contribution_grants is 'What each person may edit beyond their role: a concern, or within it an area, a language or one community, or the whole of it where scope is empty. A member holds only the kinds contribution_member_kinds names. Written only through the contribution functions.';

-- What a scope may be for its concern.
create or replace function public.contribution_scope_ok(p_concern text, p_scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when public.contribution_kinds(p_concern) is null then false
    when coalesce(p_scope, '') = '' then true
    else case public.contribution_scope_kind(p_concern, p_scope)
      when 'area' then position(':' in p_scope) = 0
        and exists (select 1 from public.community_areas a where a.id = p_scope)
      when 'language' then position(':' in p_scope) = 0 and exists (
        select 1 from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = 'quran_verses' and c.column_name = p_scope
          and c.data_type = 'text' and c.column_name not in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
      )
      when 'community' then p_concern = 'communities'
        and exists (select 1 from public.communities c where c.id = substr(p_scope, 11))
      else false
    end
  end;
$$;

-- The scopes a grant may hold to cover a scope: the whole concern, the scope itself, and for a
-- community the area it is listed under.
create function public.contribution_within(p_concern text, p_scope text) returns text[]
language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(p_scope, '') = '' then array['']
    when p_concern = 'communities' and p_scope like 'community:%' then array['', p_scope]
      || coalesce((select array[c.area] from public.communities c where c.id = substr(p_scope, 11)), '{}')
    else array['', p_scope]
  end;
$$;
revoke execute on function public.contribution_within(text, text) from public, anon, authenticated;

-- Whether the reader may edit a concern, or a scope of it: a developer or above always; anyone
-- holding a grant that covers it. Who may hold what is kept at the writes and by the role trigger.
create or replace function public.can_contribute(p_concern text, p_scope text default '') returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('developer') or exists (
    select 1 from public.contribution_grants g
    where g.profile_id = (select auth.uid()) and g.concern = p_concern
      and g.scope = any(public.contribution_within(p_concern, coalesce(p_scope, '')))
  );
$$;
comment on function public.can_contribute(text, text) is 'Whether the reader may edit a concern, or a scope of it: developers and above always, anyone holding a grant of the whole concern, of that scope, or of one that contains it.';

-- A community by its own grant or its area's; one that does not exist yet needs the whole concern.
create or replace function public.can_keep_community(p_community text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.communities c where c.id = p_community)
      then public.can_contribute('communities', 'community:' || p_community)
    else public.can_contribute('communities')
  end;
$$;

-- Saving a community: one that exists by its keeper, and moved to another area only by someone
-- who holds that area; a new one by the area it is given.
create or replace function public.can_save_community(p_id text, p_patch jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  was text;
begin
  select c.area into was from public.communities c where c.id = p_id;
  if not found then
    return public.can_contribute('communities', coalesce(p_patch->>'area', ''));
  end if;
  if not public.can_keep_community(p_id) then return false; end if;
  return not (p_patch ? 'area') or coalesce(p_patch->>'area', '') = coalesce(was, '')
    or public.can_contribute('communities', coalesce(p_patch->>'area', ''));
end;
$$;

-- A contact or a place is shared between communities: changing one needs every community it
-- serves, and an online group it answers for needs the online concern; one that serves none needs
-- the whole concern.
create or replace function public.can_keep_contact(p_community text, p_contact uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (nullif(p_community, '') is null or public.can_keep_community(p_community))
    and (p_contact is null or not exists (
      select 1 from public.community_contacts cc
      where cc.contact_id = p_contact and not public.can_keep_community(cc.community_id)
    ))
    and (p_contact is null or public.can_contribute('online-communities') or not exists (
      select 1 from public.online_community_contacts oc where oc.contact_id = p_contact
    ))
    and (nullif(p_community, '') is not null or public.can_contribute('communities') or exists (
      select 1 from public.community_contacts cc where cc.contact_id = p_contact
    ));
$$;

create or replace function public.can_keep_location(p_community text, p_location uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (nullif(p_community, '') is null or public.can_keep_community(p_community))
    and (p_location is null or not exists (
      select 1 from public.community_locations cl
      where cl.location_id = p_location and not public.can_keep_community(cl.community_id)
    ))
    and (nullif(p_community, '') is not null or public.can_contribute('communities') or exists (
      select 1 from public.community_locations cl where cl.location_id = p_location
    ));
$$;

-- The communities the reader keeps by a grant: the reads below let a keeper who is not a
-- contributor see theirs whole, drafts and contacts with them. Contributors read everything already.
create function public.kept_communities() returns setof text
language sql stable security definer set search_path = '' as $$
  select c.id from public.communities c
  where exists (
    select 1 from public.contribution_grants g
    where g.profile_id = (select auth.uid()) and g.concern = 'communities'
      and (g.scope = '' or g.scope = c.area or g.scope = 'community:' || c.id)
  );
$$;
comment on function public.kept_communities() is 'The ids of the communities the reader keeps by a grant, for the read policies.';
revoke execute on function public.kept_communities() from public, anon;
grant execute on function public.kept_communities() to authenticated;

create policy "Keepers read the communities they keep" on public.communities
  for select to authenticated using (id in (select public.kept_communities()));
create policy "Keepers read their gatherings" on public.community_meetups
  for select to authenticated using (community_id in (select public.kept_communities()));
create policy "Keepers read their communities' contacts" on public.community_contacts
  for select to authenticated using (community_id in (select public.kept_communities()));
create policy "Keepers read their communities' places" on public.community_locations
  for select to authenticated using (community_id in (select public.kept_communities()));
create policy "Keepers read the people of their communities" on public.contacts
  for select to authenticated using (id in (
    select cc.contact_id from public.community_contacts cc
    where cc.community_id in (select public.kept_communities())
  ));
create policy "Keepers read the places of their communities" on public.locations
  for select to authenticated using (id in (
    select cl.location_id from public.community_locations cl
    where cl.community_id in (select public.kept_communities())
  ));

-- A community's history is read by contributors and by its keepers; a location's save asks its
-- grant again. Each is rewritten from its own definition, so the rest of its body stays.
do $$
declare
  def text;
begin
  select pg_get_functiondef('public.community_history'::regproc) into def;
  if position('if not public.has_role(''contributor'') then' in def) = 0 then
    raise exception 'community_history has no contributor check to widen';
  end if;
  execute replace(def, 'if not public.has_role(''contributor'') then',
    'if not (public.has_role(''contributor'') or public.can_keep_community(p_community)) then');
  select pg_get_functiondef('public.save_location'::regproc) into def;
  if position('public.has_role(''contributor'')' in def) = 0 then
    raise exception 'save_location has no contributor check to replace';
  end if;
  execute replace(def, 'public.has_role(''contributor'')', 'public.can_keep_location(p_community, p_id)');
end;
$$;

-- Every step of a person's access, whoever took it. Kept when the grant or the request it names
-- is gone; it goes with the person's account.
create table public.contribution_events (
  id uuid primary key default public.uuid7(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  concern text not null check (public.contribution_kinds(concern) is not null),
  scope text not null default '' check (length(scope) <= 80),
  kind text not null check (kind in (
    'asked', 'renoted', 'withdrawn', 'approved', 'declined', 'closed',
    'granted', 'revoked', 'left', 'ended'
  )),
  note text not null default '' check (length(note) <= 500),
  request_id uuid references public.contribution_requests (id) on delete set null,
  actor uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.contribution_events is 'Every step of a person''s edit access, newest last: asked, renoted (a note changed), withdrawn, approved, declined, closed (a request a role change ended), granted (by an admin directly), revoked, left (given up by its holder), ended (by a role change). actor is who took it; null for the database itself. Written only by the contribution functions.';
create index contribution_events_profile on public.contribution_events (profile_id, created_at desc);
create index contribution_events_request on public.contribution_events (request_id);
create index contribution_events_actor on public.contribution_events (actor);
create index contribution_events_recent on public.contribution_events (created_at desc);
alter table public.contribution_events enable row level security;
create policy "Their own steps, or everyone's for developers"
  on public.contribution_events for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.has_role('developer')));
grant select on public.contribution_events to authenticated;

-- What was kept before the log, as it can be told now: each request's asking and its decision,
-- and each grant no request explains as granted when it was made.
insert into public.contribution_events (profile_id, concern, scope, kind, note, request_id, actor, created_at)
select r.profile_id, r.concern, r.scope, 'asked', r.note, r.id, r.profile_id, r.created_at
from public.contribution_requests r;
insert into public.contribution_events (profile_id, concern, scope, kind, request_id, actor, created_at)
select r.profile_id, r.concern, r.scope, r.status, r.id, r.decided_by, coalesce(r.decided_at, r.created_at)
from public.contribution_requests r where r.status in ('approved', 'declined');
insert into public.contribution_events (profile_id, concern, scope, kind, actor, created_at)
select g.profile_id, g.concern, g.scope, 'granted', g.granted_by, g.created_at
from public.contribution_grants g
where not exists (
  select 1 from public.contribution_requests r
  where r.profile_id = g.profile_id and r.concern = g.concern and r.scope = g.scope and r.status = 'approved'
);

-- A message for one person, sent by the notify worker on its stream by push to their devices and
-- by email, each as their choices for the stream say. The pages that show access are the record;
-- a message is only the news of it.
create table public.notification_messages (
  id uuid primary key default public.uuid7(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  stream text not null check (stream in ('account')),
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 600),
  path text check (path is null or path ~ '^/[^/]'),
  created_at timestamptz not null default now()
);
comment on table public.notification_messages is 'A notification for one person on a stream (account: their edit access, and for deciders the requests to decide), sent by push and email by the notify worker while fresh. Written only by the database''s functions; the janitor removes old ones.';
create index notification_messages_recent on public.notification_messages (created_at);
create index notification_messages_user on public.notification_messages (user_id, created_at desc);
alter table public.notification_messages enable row level security;
create policy "Their own messages" on public.notification_messages
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.notification_messages to authenticated;

alter table public.notification_emails
  add column message_id uuid references public.notification_messages (id) on delete cascade,
  drop constraint notification_emails_one_source,
  add constraint notification_emails_one_source check (num_nonnulls(announcement_id, day, key, message_id) = 1),
  add constraint notification_emails_message_once unique (message_id, user_id);

-- A person as a message or a page names them: their name, else their address before the @.
create function public.person_name(p_profile uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select coalesce(nullif(btrim(p.display_name), ''), split_part(p.email, '@', 1))
     from public.profiles p where p.id = p_profile),
    'A removed account'
  );
$$;
revoke execute on function public.person_name(uuid) from public, anon, authenticated;

-- What a grant or a request covers, as a person reads it: a community by its city, an area or a
-- language after its concern ("Communities, Australia"), the concern alone for the whole of it.
create function public.contribution_title(p_concern text, p_scope text) returns text
language sql stable security definer set search_path = '' as $$
  with named as (
    select case p_concern
      when 'library' then 'Library'
      when 'library-positions' then 'Library positions'
      when 'quran-translations' then 'Quran translations'
      when 'quran-recitations' then 'Quran recitations'
      when 'music' then 'Music'
      when 'communities' then 'Communities'
      when 'online-communities' then 'Online communities'
      else p_concern
    end as concern
  )
  select case public.contribution_scope_kind(p_concern, p_scope)
    when '' then named.concern
    when 'community' then coalesce(
      (select coalesce(nullif(c.locality, ''), c.name) from public.communities c
       where c.id = substr(p_scope, 11)),
      substr(p_scope, 11))
    when 'area' then named.concern || ', '
      || coalesce((select a.title from public.community_areas a where a.id = p_scope), p_scope)
    when 'language' then named.concern || ', ' || initcap(replace(p_scope, '_', ' '))
    else named.concern || ', ' || p_scope
  end
  from named;
$$;
revoke execute on function public.contribution_title(text, text) from public, anon, authenticated;

-- Internal: a step on the record, taken by the reader (null where the database took it).
create function public.log_contribution(
  p_profile uuid, p_concern text, p_scope text, p_kind text, p_note text default '',
  p_request uuid default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.contribution_events (profile_id, concern, scope, kind, note, request_id, actor)
  values (p_profile, p_concern, coalesce(p_scope, ''), p_kind, left(coalesce(p_note, ''), 500), p_request,
    (select auth.uid()));
$$;
revoke execute on function public.log_contribution(uuid, text, text, text, text, uuid) from public, anon, authenticated;

-- Internal: a message on the account stream for one person.
create function public.message_account(p_user uuid, p_title text, p_body text, p_path text)
returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_messages (user_id, stream, title, body, path)
  values (p_user, 'account', left(btrim(p_title), 120), left(btrim(coalesce(p_body, '')), 600), p_path);
$$;
revoke execute on function public.message_account(uuid, text, text, text) from public, anon, authenticated;

-- Where the person who holds or asked for a scope goes to see it: a community's own page, where
-- its Edit stands, else their access on the dashboard.
create function public.contribution_path(p_concern text, p_scope text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_concern = 'communities' and p_scope like 'community:%' then '/communities/' || substr(p_scope, 11)
    else '/dashboard/member/access'
  end;
$$;
revoke execute on function public.contribution_path(text, text) from public, anon, authenticated;

-- Whether a person may hold a scope by their role: a contributor any, a member the kinds the
-- concern opens to members, a developer and above none (they edit everything).
create function public.contribution_holdable(p_profile uuid, p_concern text, p_scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case p.role
      when 'contributor' then true
      when 'member' then public.contribution_scope_kind(p_concern, p_scope)
        = any(public.contribution_member_kinds(p_concern))
      else false
    end
    from public.profiles p where p.id = p_profile
  ), false);
$$;
revoke execute on function public.contribution_holdable(uuid, text, text) from public, anon, authenticated;

-- How many requests a member may have open at once; a contributor is not counted.
create function public.contribution_open_limit() returns integer
language sql immutable set search_path = '' as $$ select 3 $$;

-- Anyone signed in asks to edit what their role may hold, with a note for whoever decides. Asking
-- again while one is open rewrites its note. Someone who may already edit it is told so. A new
-- request is news to every developer and above, by what it covers alone: a push passes through
-- Apple and Google, so it names neither the person nor their note, which the requests page shows.
create or replace function public.request_contribution(p_concern text, p_scope text default '', p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  v_scope text := btrim(coalesce(p_scope, ''));
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  out_id uuid;
  made boolean;
  title text;
  decider uuid;
begin
  if me is null then
    raise exception 'sign in to ask' using errcode = '42501';
  end if;
  if public.contribution_kinds(p_concern) is null then
    raise exception 'no such concern' using errcode = '23514';
  end if;
  if not public.contribution_scope_ok(p_concern, v_scope) then
    raise exception 'no such scope for this concern' using errcode = '23514';
  end if;
  if public.can_contribute(p_concern, v_scope) then
    raise exception 'you may already edit this' using errcode = '23514';
  end if;
  if not public.contribution_holdable(me, p_concern, v_scope) then
    raise exception 'not open to members' using errcode = '42501';
  end if;
  if not public.has_role('contributor') and (
    select count(*) from public.contribution_requests r
    where r.profile_id = me and r.status = 'pending'
      and not (r.concern = p_concern and r.scope = v_scope)
  ) >= public.contribution_open_limit() then
    raise exception 'too many open requests' using errcode = '23514';
  end if;
  insert into public.contribution_requests (profile_id, concern, scope, note)
    values (me, p_concern, v_scope, v_note)
  on conflict (profile_id, concern, scope) where status = 'pending'
    do update set note = excluded.note
  returning id, (xmax = 0) into out_id, made;
  perform public.log_contribution(me, p_concern, v_scope, case when made then 'asked' else 'renoted' end,
    v_note, out_id);
  if made then
    title := public.contribution_title(p_concern, v_scope);
    for decider in
      select p.id from public.profiles p
      where public.role_rank(p.role) >= public.role_rank('developer')
    loop
      perform public.message_account(decider, 'Edit request',
        'A request to edit ' || title || ' is waiting.', '/dashboard/organization/requests');
    end loop;
  end if;
  return out_id;
end;
$$;

-- The person who asked takes an open request back.
create function public.withdraw_contribution_request(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  req public.contribution_requests;
begin
  update public.contribution_requests r set status = 'withdrawn', decided_at = now()
  where r.id = p_id and r.profile_id = (select auth.uid()) and r.status = 'pending'
  returning r.* into req;
  if not found then raise exception 'no open request' using errcode = 'P0002'; end if;
  perform public.log_contribution(req.profile_id, req.concern, req.scope, 'withdrawn', '', req.id);
end;
$$;

-- A developer or above approves a request, which grants it, or declines it, with a note to the
-- person who asked; they are told either way. A request is approved only while its maker's role
-- may hold what it asks for.
drop function public.decide_contribution_request(uuid, boolean);
create function public.decide_contribution_request(p_id uuid, p_approve boolean, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  req public.contribution_requests;
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  title text;
  who text;
begin
  if not public.has_role('developer') then
    raise exception 'only a developer or above decides requests' using errcode = '42501';
  end if;
  select * into req from public.contribution_requests r where r.id = p_id and r.status = 'pending' for update;
  if not found then raise exception 'no open request' using errcode = 'P0002'; end if;
  if p_approve and not public.contribution_holdable(req.profile_id, req.concern, req.scope) then
    raise exception 'grants are for contributors; developers and above edit everything' using errcode = '23514';
  end if;
  update public.contribution_requests r set
    status = case when p_approve then 'approved' else 'declined' end,
    answer = v_note, decided_by = (select auth.uid()), decided_at = now()
  where r.id = req.id;
  title := public.contribution_title(req.concern, req.scope);
  who := public.person_name((select auth.uid()));
  if p_approve then
    insert into public.contribution_grants (profile_id, concern, scope, granted_by)
      values (req.profile_id, req.concern, req.scope, (select auth.uid()))
    on conflict do nothing;
    perform public.log_contribution(req.profile_id, req.concern, req.scope, 'approved', v_note, req.id);
    perform public.message_account(req.profile_id, 'You can edit ' || title,
      case when v_note <> '' then v_note else 'Approved by ' || who || '.' end,
      public.contribution_path(req.concern, req.scope));
  else
    perform public.log_contribution(req.profile_id, req.concern, req.scope, 'declined', v_note, req.id);
    perform public.message_account(req.profile_id, 'Your request to edit ' || title,
      'Declined' || case when v_note <> '' then ': ' || v_note else ' by ' || who || '.' end,
      '/dashboard/member/access');
  end if;
end;
$$;

-- An admin grants someone a scope their role may hold, from their page; it answers any request
-- for it that was still open, and they are told.
create or replace function public.grant_contribution(p_profile uuid, p_concern text, p_scope text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_scope text := btrim(coalesce(p_scope, ''));
  opened uuid;
begin
  if not public.has_role('admin') then
    raise exception 'only an admin grants' using errcode = '42501';
  end if;
  if public.contribution_kinds(p_concern) is null then
    raise exception 'no such concern' using errcode = '23514';
  end if;
  if not public.contribution_scope_ok(p_concern, v_scope) then
    raise exception 'no such scope for this concern' using errcode = '23514';
  end if;
  if not public.contribution_holdable(p_profile, p_concern, v_scope) then
    raise exception 'grants are for contributors; developers and above edit everything' using errcode = '23514';
  end if;
  insert into public.contribution_grants (profile_id, concern, scope, granted_by)
    values (p_profile, p_concern, v_scope, (select auth.uid()))
  on conflict do nothing;
  if not found then return; end if;
  update public.contribution_requests r set status = 'approved', decided_by = (select auth.uid()), decided_at = now()
    where r.profile_id = p_profile and r.concern = p_concern and r.scope = v_scope and r.status = 'pending'
    returning r.id into opened;
  perform public.log_contribution(p_profile, p_concern, v_scope, 'granted', '', opened);
  perform public.message_account(p_profile, 'You can edit ' || public.contribution_title(p_concern, v_scope),
    'Granted by ' || public.person_name((select auth.uid())) || '.', public.contribution_path(p_concern, v_scope));
end;
$$;

-- A developer or above takes a grant back, with a note to its holder, who is told. Developers
-- approve requests, so they may undo one; granting by hand stays an admin's.
drop function public.revoke_contribution(uuid, text, text);
create function public.revoke_contribution(p_profile uuid, p_concern text, p_scope text default '', p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_scope text := btrim(coalesce(p_scope, ''));
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if not public.has_role('developer') then
    raise exception 'only a developer or above takes a grant back' using errcode = '42501';
  end if;
  delete from public.contribution_grants g
    where g.profile_id = p_profile and g.concern = p_concern and g.scope = v_scope;
  if not found then raise exception 'no such grant' using errcode = 'P0002'; end if;
  perform public.log_contribution(p_profile, p_concern, v_scope, 'revoked', v_note);
  perform public.message_account(p_profile,
    'You no longer edit ' || public.contribution_title(p_concern, v_scope),
    case when v_note <> '' then v_note else 'Taken back by ' || public.person_name((select auth.uid())) || '.' end,
    '/dashboard/member/access');
end;
$$;

-- Someone gives up a grant of their own.
create function public.leave_contribution(p_concern text, p_scope text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  v_scope text := btrim(coalesce(p_scope, ''));
begin
  delete from public.contribution_grants g
    where g.profile_id = me and g.concern = p_concern and g.scope = v_scope;
  if not found then raise exception 'no such grant' using errcode = 'P0002'; end if;
  perform public.log_contribution(me, p_concern, v_scope, 'left');
end;
$$;

-- A role change ends what the new role may not hold: everything for a developer and above, who
-- edit everything; for a member, every grant and open request a member may not hold. Each end is
-- on the record, taken by whoever changed the role.
create or replace function public.end_contributions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with gone as (
    delete from public.contribution_grants g
    where g.profile_id = new.id and not public.contribution_holdable(new.id, g.concern, g.scope)
    returning g.profile_id, g.concern, g.scope
  )
  insert into public.contribution_events (profile_id, concern, scope, kind, actor)
  select gone.profile_id, gone.concern, gone.scope, 'ended', (select auth.uid()) from gone;
  with closed as (
    update public.contribution_requests r set status = 'closed', decided_at = now()
    where r.profile_id = new.id and r.status = 'pending'
      and not public.contribution_holdable(new.id, r.concern, r.scope)
    returning r.id, r.profile_id, r.concern, r.scope
  )
  insert into public.contribution_events (profile_id, concern, scope, kind, request_id, actor)
  select closed.profile_id, closed.concern, closed.scope, 'closed', closed.id, (select auth.uid()) from closed;
  return null;
end
$$;
drop trigger profiles_end_contributions on public.profiles;
create trigger profiles_end_contributions after update of role on public.profiles
  for each row when (old.role is distinct from new.role)
  execute function public.end_contributions();

-- What someone may edit beyond their role, as their page and the app list it: the reader's own,
-- or for a developer and above anyone's.
create function public.contribution_access(p_profile uuid default null)
returns table (concern text, scope text, title text, community text, granted_by text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  whose uuid := coalesce(p_profile, (select auth.uid()));
begin
  if whose is distinct from (select auth.uid()) and not public.has_role('developer') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return query
  select g.concern, g.scope, public.contribution_title(g.concern, g.scope),
    case when g.scope like 'community:%' then substr(g.scope, 11) end,
    case when g.granted_by is not null then public.person_name(g.granted_by) end,
    g.created_at
  from public.contribution_grants g
  where g.profile_id = whose
  order by g.created_at;
end;
$$;

-- Requests with what they cover, who asked and who decided: the reader's own, someone's for a
-- developer, or everyone's for a developer (`p_everyone`), open ones first and then the newest
-- decided, at most p_limit of those.
create function public.contribution_request_list(
  p_profile uuid default null, p_everyone boolean default false, p_limit integer default 200
)
returns table (
  id uuid, profile_id uuid, person text, concern text, scope text, title text, community text,
  note text, answer text, status text, created_at timestamptz, decided_at timestamptz, decided_by text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  whose uuid := coalesce(p_profile, (select auth.uid()));
begin
  if (p_everyone or whose is distinct from (select auth.uid())) and not public.has_role('developer') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return query
  select r.id, r.profile_id, public.person_name(r.profile_id), r.concern, r.scope,
    public.contribution_title(r.concern, r.scope),
    case when r.scope like 'community:%' then substr(r.scope, 11) end,
    r.note, r.answer, r.status, r.created_at, r.decided_at,
    case when r.decided_by is not null then public.person_name(r.decided_by) end
  from public.contribution_requests r
  where (p_everyone or r.profile_id = whose)
    and (r.status = 'pending' or r.id in (
      select d.id from public.contribution_requests d
      where d.status <> 'pending' and (p_everyone or d.profile_id = whose)
      order by coalesce(d.decided_at, d.created_at) desc
      limit greatest(1, least(coalesce(p_limit, 200), 1000))
    ))
  order by r.status <> 'pending', coalesce(r.decided_at, r.created_at) desc;
end;
$$;

-- The record of someone's access, newest first: the reader's own, or anyone's for a developer.
create function public.contribution_history(p_profile uuid default null, p_limit integer default 100)
returns table (
  id uuid, kind text, concern text, scope text, title text, note text, actor text,
  request_id uuid, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  whose uuid := coalesce(p_profile, (select auth.uid()));
begin
  if whose is distinct from (select auth.uid()) and not public.has_role('developer') then
    raise exception 'not yours to read' using errcode = '42501';
  end if;
  return query
  select e.id, e.kind, e.concern, e.scope, public.contribution_title(e.concern, e.scope), e.note,
    case when e.actor is null then null
      when e.actor = e.profile_id then 'You'
      else public.person_name(e.actor) end,
    e.request_id, e.created_at
  from public.contribution_events e
  where e.profile_id = whose
  order by e.created_at desc, e.id desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
end;
$$;

revoke execute on function public.contribution_kinds(text), public.contribution_member_kinds(text), public.contribution_scope_kind(text, text), public.contribution_open_limit() from public, anon, authenticated;
revoke execute on function public.contribution_scope_ok(text, text) from public, anon, authenticated;
revoke execute on function public.contribution_holdable(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.end_contributions() from public, anon, authenticated;
revoke execute on function public.can_keep_community(text) from public, anon, authenticated;
revoke execute on function public.can_save_community(text, jsonb) from public, anon, authenticated;
revoke execute on function public.can_keep_contact(text, uuid) from public, anon, authenticated;
revoke execute on function public.can_keep_location(text, uuid) from public, anon, authenticated;
revoke execute on function public.withdraw_contribution_request(uuid) from public, anon;
revoke execute on function public.decide_contribution_request(uuid, boolean, text) from public, anon;
revoke execute on function public.revoke_contribution(uuid, text, text, text) from public, anon;
revoke execute on function public.leave_contribution(text, text) from public, anon;
revoke execute on function public.contribution_access(uuid) from public, anon;
revoke execute on function public.contribution_request_list(uuid, boolean, integer) from public, anon;
revoke execute on function public.contribution_history(uuid, integer) from public, anon;
grant execute on function public.withdraw_contribution_request(uuid) to authenticated;
grant execute on function public.decide_contribution_request(uuid, boolean, text) to authenticated;
grant execute on function public.revoke_contribution(uuid, text, text, text) to authenticated;
grant execute on function public.leave_contribution(text, text) to authenticated;
grant execute on function public.contribution_access(uuid) to authenticated;
grant execute on function public.contribution_request_list(uuid, boolean, integer) to authenticated;
grant execute on function public.contribution_history(uuid, integer) to authenticated;

-- The account stream, for the messages: a planned delivery may name it, and its email is a kind a
-- member chooses, on until turned off, whose one-click unsubscribe turns off that kind alone.
alter table public.notification_deliveries drop constraint notification_deliveries_stream_check;
alter table public.notification_deliveries add constraint notification_deliveries_stream_check check (
  case when test then stream ~ '^[a-z]+(\.[a-z]+)*$' and length(stream) <= 40
  else stream in ('prayer.dawn', 'sunrise', 'prayer.noon', 'prayer.afternoon', 'prayer.sunset',
    'prayer.night', 'fasting.month', 'fasting.begin', 'fasting.break', 'fasting.destiny', 'day.verse',
    'day.reminder', 'announcements', 'account') end
);

do $$
declare
  fn text;
  def text;
begin
  foreach fn in array array['public.email_choices', 'public.set_email_choice'] loop
    select pg_get_functiondef(fn::regproc) into def;
    if position('''email.day.verse'', ''email.day.reminder'')' in def) = 0 then
      raise exception '% does not list the email kinds as expected', fn;
    end if;
    execute replace(def, '''email.day.verse'', ''email.day.reminder'')',
      '''email.day.verse'', ''email.day.reminder'', ''email.account'')');
  end loop;
  select pg_get_functiondef('public.unsubscribe_email'::regproc) into def;
  if position('when sent.announcement_id is not null' in def) = 0 then
    raise exception 'unsubscribe_email does not name its kinds as expected';
  end if;
  execute replace(def, 'when sent.announcement_id is not null',
    'when sent.message_id is not null then array[''email.account'']
    when sent.announcement_id is not null');
end;
$$;
