-- A pack's version follows commits. It was the newest change id among a pack's tables, an id
-- taken as the row changed: an edit that took its id first and committed after a later one left
-- the newest id where it was, so one version could name two contents. Each content table now
-- carries a revision, raised once in the transaction that changes it. The raise holds the
-- table's revision row until that transaction ends, so a second writer to the table raises it
-- only after the first commits, and every commit that changes a pack moves its version.

create table public.content_revisions (
  table_name text primary key,
  revision bigint not null default 0
);
alter table public.content_revisions enable row level security;
revoke all on public.content_revisions from anon, authenticated;
comment on table public.content_revisions is 'Each content table''s revision, raised once per transaction that changes it (`raise_content_revision`); the offline packs are versioned by it.';

-- Once per table per transaction, on the first changed row: a setting local to the transaction
-- marks the table raised. It raises with the change log paused too (`ws.audit` off, a load), since
-- the bytes a pack sends change all the same.
create function public.raise_content_revision()
  returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  mark text := 'ws_revision.' || tg_table_name;
begin
  if current_setting(mark, true) is distinct from 'raised' then
    insert into public.content_revisions as r (table_name, revision) values (tg_table_name, 1)
    on conflict (table_name) do update set revision = r.revision + 1;
    perform set_config(mark, 'raised', true);
  end if;
  return null;
end
$$;
revoke all on function public.raise_content_revision() from public, anon, authenticated;

-- Every table the change log watches.
do $$
declare
  t text;
begin
  for t in
    select c.relname from pg_trigger tr
    join pg_class c on c.oid = tr.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where tr.tgfoid = 'public.record_content_change()'::regprocedure and n.nspname = 'public'
  loop
    execute format(
      'create trigger %I after insert or delete or update on public.%I for each row execute function public.raise_content_revision()',
      t || '_raise_revision', t);
    insert into public.content_revisions (table_name) values (t) on conflict do nothing;
  end loop;
end
$$;

-- Each table's revision and its newest change id. The id stays in the version beside the sum of
-- the revisions: a database restored from a snapshot takes its revisions back with it, and the
-- id of the first change made after is one no version has named.
create function public.content_revisions(p_tables text[])
  returns table (table_name text, revision bigint, changed uuid)
  language sql stable security definer set search_path = '' as $$
  select t.name,
    coalesce((select r.revision from public.content_revisions r where r.table_name = t.name), 0),
    (select c.id from public.content_changes c where c.table_name = t.name order by c.id desc limit 1)
  from unnest(p_tables[1:64]) as t(name)
$$;
revoke all on function public.content_revisions(text[]) from public;
grant execute on function public.content_revisions(text[]) to anon, authenticated, service_role;
comment on function public.content_revisions(text[]) is 'Each named content table''s revision and the id of its newest change; the apps'' offline packs are versioned by them.';
