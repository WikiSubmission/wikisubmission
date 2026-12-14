#!/usr/bin/env sh
# pnpm db notify:serve   runs the notify worker against the local stack, as production runs it,
# logging what it would send rather than sending (NOTIFY_DRY_RUN=disposable: the dry run marks
# each delivery sent, which only the local queue may take). With the browser's VAPID keys
# in the root .env and NOTIFY_DRY_RUN left blank there, `NOTIFY_SEND=1 pnpm db notify:serve` sends
# for real to the browsers that turned notifications on against the local stack.
. "$(dirname "$0")/lib.sh"

eval "$(supabase status -o env 2>/dev/null)"
[ -n "${SERVICE_ROLE_KEY:-}" ] || {
  echo "The local stack is not running. Start it with pnpm db start." >&2
  exit 1
}
drop_prod_env
[ "${NOTIFY_SEND:-}" = "1" ] || NOTIFY_DRY_RUN=disposable
cd supabase/functions
SUPABASE_URL="$API_URL" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" NOTIFY_DRY_RUN="${NOTIFY_DRY_RUN:-}" \
  exec deno run --allow-net --allow-env notify/run.ts "$@"
