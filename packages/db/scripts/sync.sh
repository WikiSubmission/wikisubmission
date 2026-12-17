#!/usr/bin/env sh
# pnpm db sync   copies production's content (CONTENT_TABLES) into .snapshot/content.sql.gz on this
#                machine. It only reads production, and writes nothing to git or to the local
#                database; `pnpm db load` (or `pnpm db reset`) puts the snapshot in. The read-only
#                PROD_DATABASE_URL (drift_reader) is enough, and CI uses that one.
. "$(dirname "$0")/lib.sh"

prod_tunnel
url=$(prod_url)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

prod_psql() { psql "$url" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
us=$(printf '\037')
names=$(for t in $CONTENT_TABLES; do printf "'%s'," "$t"; done | sed 's/,$//')
blanked=$(for c in $BLANKED_COLUMNS; do printf "'%s'," "$c"; done | sed 's/,$//')

# A line per table in key order: its name, the columns to copy (generated ones left out), the
# columns an upsert may set (an identity column that is always generated cannot be set, even to
# itself) and the same as excluded.<column>, its identity columns, whose sequences the load moves
# past production's ids so a row made afterwards takes a free one, its primary key, and what
# happens to the rows outside CONTENT_TABLES that point at one that is gone, as their own foreign key
# says: the reference cleared where it is `on delete set null` (a person's profile keeps everything but
# a community production no longer has), the row deleted otherwise, and last what to read from production, the
# columns again with each of BLANKED_COLUMNS read as null. A table with such rows (the AI index hangs off ai_sources, the
# Graphics runs off graphics_prompts) is merged rather than emptied, so they survive a load.
prod_psql -F "$us" > "$tmp/tables" <<SQL
with content as (
  select t.name, t.n, ('public.' || t.name)::regclass as rel
  from unnest(array[$names]) with ordinality t(name, n)
),
cols as (
  select attrelid as rel,
    string_agg(quote_ident(attname), ', ' order by attnum) as list,
    string_agg(quote_ident(attname), ', ' order by attnum) filter (where attidentity <> 'a') as settable,
    string_agg('excluded.' || quote_ident(attname), ', ' order by attnum) filter (where attidentity <> 'a') as excluded,
    string_agg(quote_ident(attname), ' ' order by attnum) filter (where attidentity <> '') as idents,
    string_agg(case when (select relname from pg_class where oid = attrelid) || '.' || attname = any(array[$blanked]::text[])
      then 'null' else quote_ident(attname) end, ', ' order by attnum) as read
  from pg_attribute
  where attrelid in (select rel from content) and attnum > 0 and not attisdropped and attgenerated = ''
  group by attrelid
),
keys as (
  select i.indrelid as rel,
    string_agg(quote_ident(a.attname), ', ' order by array_position(i.indkey::int2[], a.attnum)) as list
  from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
  where i.indisprimary and i.indrelid in (select rel from content)
  group by i.indrelid
),
fk as (
  select f.confrelid as rel,
    (select format('%I.%I', ns.nspname, cl.relname) from pg_class cl
      join pg_namespace ns on ns.oid = cl.relnamespace where cl.oid = f.conrelid) as child,
    (select string_agg(quote_ident(a.attname), ', ' order by k.n) from unnest(f.conkey) with ordinality k(num, n)
      join pg_attribute a on a.attrelid = f.conrelid and a.attnum = k.num) as child_cols,
    (select string_agg(quote_ident(a.attname), ', ' order by k.n) from unnest(f.confkey) with ordinality k(num, n)
      join pg_attribute a on a.attrelid = f.confrelid and a.attnum = k.num) as parent_cols,
    case when f.confdeltype = 'n' then
      (select string_agg(quote_ident(a.attname) || ' = null', ', ' order by a.attnum) from pg_attribute a
        where a.attrelid = f.conrelid and a.attnum = any(coalesce(f.confdelsetcols, f.conkey)))
    end as cleared
  from pg_constraint f
  where f.contype = 'f' and f.confrelid in (select rel from content)
    and f.conrelid not in (select rel from content)
)
select c.name, cols.list, cols.settable, cols.excluded, coalesce(cols.idents, ''), coalesce(keys.list, ''),
  -- A child table a local migration has dropped is skipped, so a snapshot of the deployed schema
  -- still loads into the proposed one.
  coalesce((select string_agg(format('DO \$d\$ BEGIN IF to_regclass(%L) IS NOT NULL THEN %s WHERE (%s) NOT IN (SELECT %s FROM snapshot_%s); END IF; END \$d\$;',
    fk.child, coalesce('UPDATE ' || fk.child || ' SET ' || fk.cleared, 'DELETE FROM ' || fk.child), fk.child_cols, fk.parent_cols, c.name), ' ') from fk where fk.rel = c.rel), ''),
  cols.read
from content c join cols on cols.rel = c.rel left join keys on keys.rel = c.rel
order by c.n;
SQL

# Every table in one read-only transaction, so the snapshot is one moment of production even while
# someone edits two tables at once in Studio.
{
  echo "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;"
  while IFS=$us read -r t _ _ _ _ keys _ read; do
    printf '%s\n' "\\copy (select $read from public.$t order by ${keys:-1}) to '$tmp/$t.copy'"
  done < "$tmp/tables"
  echo "COMMIT;"
} | prod_psql

# The load turns the change log off and empties the other tables first, so the snapshot replaces
# whatever rows a migration inserted. A merged table has production's rows written over it first,
# with the touch trigger off so updated_at stays production's; only then do the rows production
# no longer has go, with whatever on this machine pointed at them, since a kept row may have
# pointed at one of them until the write.
emptied=$(while IFS=$us read -r t _ _ _ _ _ deps _; do [ -n "$deps" ] || printf 'public.%s, ' "$t"; done < "$tmp/tables" | sed 's/, $//')
{
  echo "-- Production's content tables, copied by pnpm db sync on $(date -u +%Y-%m-%dT%H:%MZ)."
  echo "SET client_encoding = 'UTF8';"
  echo "SET standard_conforming_strings = on;"
  echo "SET client_min_messages = warning;"
  # Loaded anywhere else, this would write over a live database's content with the change log off.
  echo "DO \$\$ BEGIN IF current_setting('ws.load', true) IS DISTINCT FROM 'local' THEN RAISE EXCEPTION 'This snapshot replaces every content table with the change log off. Load it with pnpm db load, or into an empty database after SET LOCAL ws.load = ''local''.'; END IF; END \$\$;"
  echo "SET LOCAL ws.audit = off;"
  [ -z "$emptied" ] || echo "TRUNCATE $emptied CASCADE;"
  while IFS=$us read -r t cols settable excluded idents keys deps _; do
    echo
    if [ -z "$deps" ]; then
      echo "COPY public.$t ($cols) FROM stdin;"
      cat "$tmp/$t.copy"
      printf '%s\n' '\.'
    else
      [ -n "$keys" ] || { echo "sync: public.$t has rows pointing at it but no primary key to merge on." >&2; exit 1; }
      echo "CREATE TEMP TABLE snapshot_$t ON COMMIT DROP AS SELECT $cols FROM public.$t WITH NO DATA;"
      echo "COPY snapshot_$t ($cols) FROM stdin;"
      cat "$tmp/$t.copy"
      printf '%s\n' '\.'
      echo "ALTER TABLE public.$t DISABLE TRIGGER USER;"
      echo "INSERT INTO public.$t ($cols) OVERRIDING SYSTEM VALUE SELECT $cols FROM snapshot_$t"
      echo "  ON CONFLICT ($keys) DO UPDATE SET ($settable) = ROW($excluded);"
      echo "ALTER TABLE public.$t ENABLE TRIGGER USER;"
      echo "$deps"
      echo "DELETE FROM public.$t WHERE ($keys) NOT IN (SELECT $keys FROM snapshot_$t);"
    fi
    # Rows copied with production's ids leave the identity's sequence where it was; move it past them.
    for col in $idents; do
      echo "SELECT setval(pg_get_serial_sequence('public.$t', '$col'), coalesce(max($col), 1), max($col) IS NOT NULL) FROM public.$t;"
    done
    echo "sync: $t" >&2
  done < "$tmp/tables"
} > "$tmp/snapshot.sql"

mkdir -p "$(dirname "$SNAPSHOT")"
gzip -9n < "$tmp/snapshot.sql" > "$SNAPSHOT"
echo "sync: wrote packages/db/$SNAPSHOT. Load it with pnpm db load, or pnpm db reset."
