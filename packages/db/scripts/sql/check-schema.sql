-- Every application table has a primary key and every foreign key has an index on its leading
-- columns. Partial indexes leave some parent-row changes scanning the whole referencing table.
begin;
do $$
declare
  bad text;
begin
  select string_agg(t.relname, ', ' order by t.relname) into bad
  from pg_class t join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public' and t.relkind in ('r', 'p')
    and not exists (select 1 from pg_index i where i.indrelid = t.oid and i.indisprimary);
  if bad is not null then raise exception 'Tables without a primary key: %', bad; end if;

  select string_agg(t.relname || '.' || c.conname, ', ' order by t.relname, c.conname) into bad
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public' and c.contype = 'f'
    and not exists (
      select 1 from pg_index i join pg_class ix on ix.oid = i.indexrelid
      join pg_am am on am.oid = ix.relam
      where i.indrelid = c.conrelid and i.indisvalid and i.indisready
        and i.indpred is null and am.amname = 'btree'
        and (i.indkey::smallint[])[0:cardinality(c.conkey)-1] @> c.conkey
    );
  if bad is not null then raise exception 'Foreign keys without an index: %', bad; end if;
end $$;
rollback;
