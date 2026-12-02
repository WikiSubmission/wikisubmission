-- The newest change to each content table, which the apps' offline packs are versioned by
-- (docs/Features/offline.md): a pack's version is the newest change among its tables, so a pack is
-- built again only when something in it changed. The change log itself stays a developer's to
-- read; this answers with the id of a table's newest change and nothing of what changed.

create index content_changes_table_latest on public.content_changes (table_name, id desc);

create function public.content_versions(tables text[]) returns table (table_name text, changed uuid)
  language sql stable security definer
  set search_path to ''
  as $$
  select t.name, (
    select c.id from public.content_changes c
    where c.table_name = t.name
    order by c.id desc
    limit 1
  )
  from unnest(tables[1:64]) as t(name)
$$;

comment on function public.content_versions(text[]) is
  'The id of the newest change to each named content table, null for one never changed; the apps'' offline packs are versioned by it.';

revoke all on function public.content_versions(text[]) from public;
grant execute on function public.content_versions(text[]) to anon, authenticated, service_role;
