#!/usr/bin/env sh
# Production, through Cloudflare Access (prod_tunnel) with TLS required.
#   pnpm db prod:status                which migrations production has applied (read-only)
#   pnpm db prod:migrate               applies the pending migrations
#   pnpm db prod:run <file.sql>        runs a content edit in one transaction
#   pnpm db prod:revert <version...>   marks abandoned migrations reverted in production's history
#                                      (their schema must already be gone); changes no schema
#   pnpm db prod:fold <version>        records a baseline that replaced the history: every other
#                                      version reverted, this one applied; changes no schema
#   pnpm db prod:drift [--history]     fails when production's schema is not the migrations';
#                                      --history asks only whether production has applied every
#                                      migration here, and passes when it holds one more
#   pnpm db prod:role <email> <role>   gives an account that has signed in once a role
#   pnpm db prod:revalidate            tells the production site to refresh its cached reads
. "$(dirname "$0")/lib.sh"

command=${1:-}
[ $# -gt 0 ] && shift

# The address is resolved once, as an assignment, so a refused PROD_DATABASE_URL stops the script
# here. A failing $(prod_url) inside a command's arguments would not: psql would get an empty
# address and connect wherever libpq's defaults point.
case "$command" in
  status|migrate|run|revert|fold|drift|role) prod_tunnel && url=$(prod_url) ;;
esac

# Say where a write is going before it goes.
case "$command" in
  migrate|run|revert|fold|role)
    host=$(prod_host)
    echo "prod: $command on $host" >&2
    ;;
esac

# Who an edit is by, for the change logs (content_changes and role_changes keep it as
# actor_label), since every prod: command signs in as the same database role. Kept to the
# characters an email address uses, so it passes through PGOPTIONS as one value.
case "$command" in
  run|role)
    actor=$({ git config user.email 2>/dev/null || whoami; } | tr -cd 'A-Za-z0-9@._+-')
    [ -z "$actor" ] || { PGOPTIONS="${PGOPTIONS:-} -c ws.actor=$actor"; export PGOPTIONS; }
    ;;
esac

case "$command" in
  status) supabase migration list --db-url "$url" ;;
  # db push, not migration up: against a remote URL, migration up reported "up to date" with a
  # migration pending. Push lists what it applies and records each in the history.
  migrate) supabase db push --db-url "$url" --skip-vault --yes "$@" ;;
  run)
    # A content edit too large for Studio (a bulk rewrite, a new set of rows) as one SQL file, run
    # in one transaction. The change log records every row it touches, as it does Studio's edits.
    [ -n "${1:-}" ] || { echo "usage: pnpm db prod:run <file.sql>" >&2; exit 2; }
    case "$1" in /*) file=$1 ;; *) file="${INIT_CWD:-.}/$1" ;; esac
    [ -f "$file" ] || { echo "prod:run: no file at $file" >&2; exit 1; }
    # --echo-errors prints the statement that failed, so a bad row is named, not just a line.
    psql "$url" -X -1 -v ON_ERROR_STOP=1 --echo-errors -f "$file"
    echo "prod:run: done. Refresh the site's cached reads with pnpm secrets run pnpm db prod:revalidate."
    ;;
  revert)
    [ $# -gt 0 ] || { echo "usage: pnpm db prod:revert <version...>" >&2; exit 2; }
    for v in "$@"; do
      case "$v" in *[!0-9]*|"") echo "prod:revert: $v is not a migration version" >&2; exit 2 ;; esac
    done
    supabase migration repair --status reverted "$@" --db-url "$url" --yes
    ;;
  fold)
    # A baseline proved against the history it replaces is recorded, not replayed: production already holds its schema.
    case "${1:-}" in ""|*[!0-9]*) echo "usage: pnpm db prod:fold <version>" >&2; exit 2 ;; esac
    [ "$(ls supabase/migrations)" = "$(ls supabase/migrations | grep "^$1_")" ] || {
      echo "prod:fold: the migrations folder holds more than $1's baseline" >&2; exit 1; }
    old=$(psql "$url" -X -At -v ON_ERROR_STOP=1 -c "select version from supabase_migrations.schema_migrations where version <> '$1' order by version")
    [ -z "$old" ] || supabase migration repair --status reverted $old --db-url "$url" --yes
    supabase migration repair --status applied "$1" --db-url "$url" --yes
    ;;
  drift)
    # Schema moves one way, from the migrations to production. This fails when production has
    # applied a migration git lacks, lacks one git has, or holds a change no migration made (an
    # edit in Studio). It only reads production; the daily workflow runs it as drift_reader.
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    ls supabase/migrations | sed -n 's/^\([0-9]*\)_.*\.sql$/\1/p' | LC_ALL=C sort > "$tmp/local"
    psql "$url" -X -q -At -v ON_ERROR_STOP=1 \
      -c "select version from supabase_migrations.schema_migrations" > "$tmp/prod.raw" || {
      echo "prod:drift: could not read production's migration history; check PROD_DATABASE_URL." >&2
      exit 1
    }
    LC_ALL=C sort "$tmp/prod.raw" > "$tmp/prod"
    missing=$(LC_ALL=C comm -23 "$tmp/local" "$tmp/prod" | tr '\n' ' ' | sed 's/ $//')
    unknown=$(LC_ALL=C comm -13 "$tmp/local" "$tmp/prod" | tr '\n' ' ' | sed 's/ $//')
    # Both are said at once, so fixing one never uncovers the other a run later.
    [ -z "$missing" ] || echo "prod:drift: production has not applied $missing. Run pnpm db prod:migrate." >&2
    [ -z "$unknown" ] || echo "prod:drift: production has applied $unknown, which this checkout lacks. Pull main, or mark an abandoned one reverted with pnpm db prod:revert." >&2
    if [ "${1:-}" = "--history" ]; then
      # A change's check asks only whether production has what the change needs. Production holds
      # another change's migration from the day it is applied until that change merges, which is
      # the order the runbook asks for, so that is said and passes; the daily run fails on it.
      [ -z "$missing" ] || exit 1
      echo "prod:drift: production has applied every migration here"
      exit 0
    fi
    [ -z "$missing$unknown" ] || exit 1
    # The bucket migrations skip their Storage half where Storage is not running yet, and the diff
    # leaves Storage's schema out, so this asks for the library's three policies by name, as
    # scripts/sql/check-privileges.sql does locally. Catalog reads, which drift_reader may make.
    storage=$(psql "$url" -X -q -At -v ON_ERROR_STOP=1 -c "
      select string_agg(p.name, '; ' order by p.n)
      from unnest(array['Contributors read library files', 'Contributors add library files', 'Readers download published Library files']) with ordinality p(name, n)
      where not exists (
        select 1 from pg_catalog.pg_policies
        where schemaname = 'storage' and tablename = 'objects' and policyname = p.name
      )")
    [ -z "$storage" ] || {
      echo "prod:drift: production's Storage lacks the policies $storage. A bucket migration skips its Storage half where Storage was not running; make them again in a migration." >&2
      exit 1
    }
    # A diff is only meaningful once the histories agree.
    supabase db diff --db-url "$url" --use-pg-delta --output-format json 2> "$tmp/diff.log" |
      node -e '
        let s = "";
        process.stdin.on("data", (d) => (s += d)).on("end", () => {
          // A missing field is a changed CLI, never an empty diff, or the check would pass for good.
          const out = JSON.parse(s);
          const sql = out?.diff;
          if (typeof sql !== "string") {
            console.error(`prod:drift: the CLI answered without a diff (fields: ${Object.keys(out ?? {}).join(", ") || "none"}).`);
            process.exit(1);
          }
          if (sql.replace(/^SET local check_function_bodies = off;/i, "").trim()) process.stdout.write(sql);
        });
      ' > "$tmp/schema.sql" || { cat "$tmp/diff.log" >&2; exit 1; }
    if [ -s "$tmp/schema.sql" ]; then
      echo "prod:drift: production has schema no migration made. Write a migration that makes it, or undo it in production:" >&2
      sed 's/^/  /' "$tmp/schema.sql" >&2
      exit 1
    fi
    echo "prod:drift: production's schema is the migrations'"
    ;;
  role)
    [ -n "${1:-}" ] && [ -n "${2:-}" ] || {
      echo "usage: pnpm db prod:role <email> <member|contributor|developer|admin|board>" >&2
      exit 2
    }
    # On stdin, not -c: psql substitutes :'variables' only in statements it reads.
    echo "select email || ' is now ' || role from public.set_role(:'email', :'role');" |
      psql "$url" -v email="$1" -v role="$2" -At -v ON_ERROR_STOP=1
    ;;
  revalidate)
    [ -n "${PROD_WEB_URL:-}" ] && [ -n "${REVALIDATE_SECRET:-}" ] || {
      echo "prod:revalidate needs PROD_WEB_URL and REVALIDATE_SECRET: run it as pnpm secrets run pnpm db prod:revalidate." >&2
      exit 1
    }
    # A redirect or an error page would exit 0 under curl -f, and the edit would stay cached for a
    # day, so this asks for a 200 whose JSON says it revalidated: true, or the list of tags.
    body=$(mktemp)
    trap 'rm -f "$body"' EXIT
    status=$(curl -s -o "$body" -w '%{http_code}' -X POST "$PROD_WEB_URL/revalidate" \
      -H "Authorization: Bearer $REVALIDATE_SECRET") || status=000
    if [ "$status" != 200 ] || ! node -e '
      const out = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
      const r = out?.revalidated;
      process.exit(r === true || (Array.isArray(r) && r.length > 0) ? 0 : 1);
    ' "$body" 2>/dev/null; then
      echo "prod:revalidate: $PROD_WEB_URL/revalidate answered $status, not a revalidation:" >&2
      head -c 300 "$body" >&2
      echo >&2
      exit 1
    fi
    echo "prod:revalidate: $PROD_WEB_URL refreshed its cached reads"
    ;;
  *) echo "usage: prod.sh status|migrate|run|revert|drift|role|revalidate" >&2; exit 2 ;;
esac
