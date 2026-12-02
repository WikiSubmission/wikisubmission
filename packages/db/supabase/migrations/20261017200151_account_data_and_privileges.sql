-- What an account keeps and who may read what (docs/Audits/2026-10-17-launch-audit.md, findings 19,
-- 43, 45, 46 and 47).

-- Deleting an account takes what has no foreign key to it as well: its overview counts (keyed
-- `user:<id>`), Auth's sign-in log and its pending sign-in flows, and its name on the change logs.
-- Everything else goes by cascade from auth.users and profiles.
create or replace function public.delete_account() returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then raise exception 'no such account'; end if;
  if exists (
    select 1 from public.profiles
    where id = me and public.role_rank(role) >= public.role_rank('admin')
  ) then
    perform pg_advisory_xact_lock(hashtext('public.profiles.keep_an_admin'));
    if not exists (
      select 1 from public.profiles
      where public.role_rank(role) >= public.role_rank('admin') and id <> me
    ) then
      raise exception 'the last admin cannot delete their account';
    end if;
  end if;
  delete from public.role_changes where profile_id = me;
  update public.role_changes set actor = null where actor = me;
  update public.content_changes set actor = null where actor = me;
  delete from public.ai_overview_usage where subject = 'user:' || me::text;
  delete from auth.audit_log_entries where payload ->> 'actor_id' = me::text;
  delete from auth.flow_state where user_id = me;
  delete from auth.users where id = me;
end;
$$;

-- A bookmark belongs to an account's profile, as every other member table does.
alter table public.bookmarks drop constraint bookmarks_user_id_fkey;
alter table public.bookmarks add constraint bookmarks_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;

-- At most 5,000 bookmarks an account. A note changed on one already kept is not a new one.
create or replace function public.set_bookmark(
  p_kind text,
  p_ref text,
  p_note text default null,
  p_created_at timestamptz default null
) returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in to keep bookmarks.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.bookmarks where user_id = me and kind = p_kind and ref = p_ref) then
    perform pg_advisory_xact_lock(hashtext('set_bookmark:' || me::text));
    if (select count(*) from public.bookmarks where user_id = me) >= 5000 then
      raise exception 'five thousand bookmarks' using errcode = '54000';
    end if;
  end if;
  insert into public.bookmarks as b (user_id, kind, ref, note, created_at, updated_at)
    values (me, p_kind, p_ref, coalesce(p_note, ''),
      least(coalesce(p_created_at, now()), now()), now())
    on conflict (user_id, kind, ref) do update set note = excluded.note, updated_at = now()
      where p_note is not null and b.note is distinct from p_note;
end;
$$;

-- drift_reader's URL sits in CI, where third-party code runs. It reads a contact's name and
-- handles for the sync, never the email or the phone, which pnpm db sync blanks anyway.
do $$
declare cols text;
begin
  if not exists (select 1 from pg_roles where rolname = 'drift_reader') then return; end if;
  select string_agg(quote_ident(attname), ', ' order by attnum) into cols
  from pg_attribute
  where attrelid = 'public.contacts'::regclass and attnum > 0 and not attisdropped
    and attname not in ('email', 'phone');
  revoke select on public.contacts from drift_reader;
  execute format('grant select (%s) on public.contacts to drift_reader', cols);
end
$$;

-- Nothing reads GraphQL: PostgREST serves public alone (config.toml, and PGRST_DB_SCHEMAS on
-- Railway), and the browser roles lose its schemas. The default privileges of supabase_admin, the
-- role the stack's own tools create objects as, stop granting the browser roles every new table,
-- sequence and function in public. Both belong to supabase_admin, so they change only where the
-- session may act as it (production, where migrations run in a supabase_admin session as
-- postgres); elsewhere they are left as they are, as the baseline leaves them.
do $$
declare was text := current_user;
begin
  begin
    execute 'set local role supabase_admin';
  exception when insufficient_privilege or undefined_object then
    raise notice 'GraphQL and supabase_admin''s defaults left as they are: % may not act as supabase_admin', session_user;
    return;
  end;
  drop extension if exists pg_graphql;
  if exists (select 1 from pg_namespace where nspname = 'graphql_public') then
    revoke usage on schema graphql_public from anon, authenticated;
    revoke execute on all functions in schema graphql_public from public, anon, authenticated;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'graphql') then
    revoke usage on schema graphql from anon, authenticated;
    revoke execute on all functions in schema graphql from public, anon, authenticated;
  end if;
  alter default privileges for role supabase_admin in schema public
    revoke all on tables from anon, authenticated;
  alter default privileges for role supabase_admin in schema public
    revoke all on sequences from anon, authenticated;
  alter default privileges for role supabase_admin in schema public
    revoke all on functions from public, anon, authenticated;
  execute format('set local role %I', was);
end
$$;
