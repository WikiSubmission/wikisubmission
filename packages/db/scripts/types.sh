#!/usr/bin/env sh
# pnpm db types:gen     writes both copies of the Database type (TYPE_OUTPUTS) from the local
#                       database, which the migrations built; the only source of the types.
# pnpm db types:check   fails when either no longer matches the local database.
. "$(dirname "$0")/lib.sh"

require_stack

# The CLI leaves spaces on empty lines; both copies and the comparison use the same cleanup.
gen() {
  generated_types=$(supabase gen types typescript --local --schema public) || return 1
  printf '%s\n' "$generated_types" | sed 's/[[:blank:]]*$//'
}

case "${1:-}" in
  gen)
    tmp=$(mktemp)
    gen > "$tmp"
    for out in $TYPE_OUTPUTS; do cp "$tmp" "$out"; done
    rm "$tmp"
    ;;
  check)
    tmp=$(mktemp)
    gen > "$tmp"
    stale=""
    for out in $TYPE_OUTPUTS; do diff -q "$tmp" "$out" > /dev/null || stale="$stale $out"; done
    rm "$tmp"
    if [ -n "$stale" ]; then
      echo "stale:$stale. Run pnpm db types:gen"
      exit 1
    fi
    echo "types.gen.ts is current"
    ;;
  *) echo "usage: types.sh gen|check" >&2; exit 2 ;;
esac
