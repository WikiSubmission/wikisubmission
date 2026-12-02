#!/usr/bin/env sh
# pnpm db role <email> <role>   gives a local account that has signed in once a role. A reset
#                               wipes local accounts, so sign in again, then run this.
#                               `pnpm db prod:role` is the same for production.
. "$(dirname "$0")/lib.sh"

[ -n "${1:-}" ] && [ -n "${2:-}" ] || {
  echo "usage: pnpm db role <email> <member|contributor|developer|admin|board>" >&2
  exit 2
}
require_stack
# On stdin, not -c: psql substitutes :'variables' only in statements it reads.
echo "select email || ' is now ' || role from public.set_role(:'email', :'role');" |
  local_psql -v email="$1" -v role="$2" -At
