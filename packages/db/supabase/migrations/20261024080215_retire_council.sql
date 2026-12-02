-- Council is retired (docs/Runbooks/people.md): no one held it, and a rung nothing opens is a
-- rung to explain forever. Postgres cannot drop an enum value, so app_role is made again without
-- it. A council profile, role change or staged account becomes a contributor.
--
-- Everything bound to the old type goes and comes back on the new one: the policies that ask a
-- role (read from the catalog, so none is missed), the five functions that take or answer one,
-- the triggers on profiles.role, and the staged accounts' cap.

-- The policies, written out fully qualified, then dropped.
create temporary table retired_council_policies (statement text not null);

do $$
declare
  p record;
  path text := current_setting('search_path');
begin
  perform set_config('search_path', '', true);
  for p in
    select distinct pol.oid, n.nspname, c.relname, pol.polname
    from pg_catalog.pg_policy pol
    join pg_catalog.pg_class c on c.oid = pol.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_depend d on d.classid = 'pg_catalog.pg_policy'::regclass and d.objid = pol.oid
    where d.refobjid in (
      'public.app_role'::regtype::oid,
      'public.has_role(public.app_role)'::regprocedure::oid,
      'public.role_rank(public.app_role)'::regprocedure::oid,
      'public.viewer_role()'::regprocedure::oid)
  loop
    insert into retired_council_policies
    select format('create policy %I on %I.%I as %s for %s to %s%s%s',
      s.policyname, s.schemaname, s.tablename, s.permissive, s.cmd,
      (select string_agg(case when r = 'public' then 'public' else quote_ident(r) end, ', ')
        from unnest(s.roles) r),
      coalesce(' using (' || s.qual || ')', ''),
      coalesce(' with check (' || s.with_check || ')', ''))
    from pg_catalog.pg_policies s
    where s.schemaname = p.nspname and s.tablename = p.relname and s.policyname = p.polname;
    execute format('drop policy %I on %I.%I', p.polname, p.nspname, p.relname);
  end loop;
  perform set_config('search_path', path, true);
end;
$$;

drop trigger profiles_guard_role_rank on public.profiles;
drop trigger profiles_keep_an_admin on public.profiles;
drop trigger profiles_record_role_changes on public.profiles;
alter table public.legacy_accounts drop constraint legacy_accounts_role_check;

drop function public.has_role(public.app_role);
drop function public.role_rank(public.app_role);
drop function public.viewer_role();
drop function public.team();
drop function public.set_role(text, public.app_role);

alter type public.app_role rename to app_role_retired;
create type public.app_role as enum ('member', 'contributor', 'developer', 'admin', 'board');
comment on type public.app_role is 'Ordered: each role holds every right of the ones before it. Add new roles in rank order.';

alter table public.profiles alter column role drop default;
alter table public.profiles alter column role type public.app_role
  using (case role::text when 'council' then 'contributor' else role::text end)::public.app_role;
alter table public.profiles alter column role set default 'member'::public.app_role;
alter table public.role_changes
  alter column old_role type public.app_role
    using (case old_role::text when 'council' then 'contributor' else old_role::text end)::public.app_role,
  alter column new_role type public.app_role
    using (case new_role::text when 'council' then 'contributor' else new_role::text end)::public.app_role;
alter table public.legacy_accounts alter column role type public.app_role
  using (case role::text when 'council' then 'contributor' else role::text end)::public.app_role;
alter table public.legacy_accounts add constraint legacy_accounts_role_check
  check (role <= 'contributor'::public.app_role);

drop type public.app_role_retired;

create function public.role_rank(r public.app_role) returns integer
  language sql immutable set search_path = '' as $$
  select array_position(enum_range(null::public.app_role), r);
$$;

create function public.viewer_role() returns public.app_role
  language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid();
$$;

create function public.has_role(minimum public.app_role) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce(public.role_rank(public.viewer_role()) >= public.role_rank(minimum), false);
$$;

create function public.team()
  returns table(id uuid, name text, avatar_url text, bio text, role public.app_role, community_id text, created_at timestamptz)
  language sql stable security definer set search_path = '' as $$
    select p.id, public.account_name(p), p.avatar_url, p.bio, p.role, p.community_id,
      p.created_at
    from public.profiles p
    where public.has_role('contributor') and public.role_rank(p.role) > public.role_rank('member');
$$;

create function public.set_role(p_email text, p_role public.app_role) returns public.profiles
  language plpgsql security definer set search_path = '' as $$
declare
  updated public.profiles;
begin
  update public.profiles set role = p_role
  where lower(email) = lower(p_email)
  returning * into updated;
  if updated.id is null then
    raise exception 'no account has signed in as %', p_email;
  end if;
  return updated;
end
$$;

revoke all on function
  public.role_rank(public.app_role),
  public.viewer_role(),
  public.has_role(public.app_role),
  public.team(),
  public.set_role(text, public.app_role)
from public, anon, authenticated;
grant execute on function public.role_rank(public.app_role) to anon, authenticated, service_role;
grant execute on function
  public.viewer_role(),
  public.has_role(public.app_role),
  public.team()
to authenticated, service_role;
grant execute on function public.set_role(text, public.app_role) to service_role;

create trigger profiles_guard_role_rank before update of role on public.profiles
  for each row when (old.role is distinct from new.role) execute function public.guard_role_rank();
create trigger profiles_keep_an_admin before update of role on public.profiles
  for each row execute function public.keep_an_admin();
create trigger profiles_record_role_changes after update of role on public.profiles
  for each row when (old.role is distinct from new.role) execute function public.record_role_change();

do $$
declare s text;
begin
  for s in select statement from retired_council_policies loop
    execute s;
  end loop;
end;
$$;
drop table retired_council_policies;

-- A notice's audience takes the roles the type holds, so the list is not written twice.
create or replace function public.notice_audience(audience jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  a jsonb := coalesce(audience, '{}'::jsonb);
  key text;
  v text;
begin
  if jsonb_typeof(a) <> 'object' then
    raise exception 'an audience is an object' using errcode = '23514';
  end if;
  for key in select jsonb_object_keys(a) loop
    if key not in ('who', 'role', 'platforms', 'versions') then
      raise exception 'an audience has no %', key using errcode = '23514';
    end if;
  end loop;
  if a ? 'who' and (jsonb_typeof(a->'who') <> 'string' or a->>'who' not in ('everyone', 'members', 'guests')) then
    raise exception 'no such audience' using errcode = '23514';
  end if;
  if a ? 'role' and jsonb_typeof(a->'role') <> 'null' then
    if not (a->>'role' = any (enum_range(null::public.app_role)::text[])) then
      raise exception 'no such role' using errcode = '23514';
    end if;
    if a->>'who' = 'guests' then
      raise exception 'guests hold no role' using errcode = '23514';
    end if;
  end if;
  if a ? 'platforms' and (jsonb_typeof(a->'platforms') <> 'array' or exists (
    select 1 from jsonb_array_elements(a->'platforms') p
    where jsonb_typeof(p) <> 'string' or p #>> '{}' not in ('ios', 'web')
  )) then
    raise exception 'no such platform' using errcode = '23514';
  end if;
  if a ? 'versions' then
    if jsonb_typeof(a->'versions') <> 'object' or exists (
      select 1 from jsonb_object_keys(a->'versions') k where k not in ('min', 'max')
    ) then
      raise exception 'versions are a min and a max' using errcode = '23514';
    end if;
    foreach v in array array[a->'versions'->>'min', a->'versions'->>'max'] loop
      if v is not null and v !~ '^\d{1,6}(\.\d{1,6}){0,2}$' then
        raise exception 'a version is numbers between dots' using errcode = '23514';
      end if;
    end loop;
    if public.version_parts(a->'versions'->>'min') > public.version_parts(a->'versions'->>'max', 999999) then
      raise exception 'the least version is above the greatest' using errcode = '23514';
    end if;
  end if;
  return a;
end;
$$;
