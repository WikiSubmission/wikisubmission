#!/usr/bin/env sh
# pnpm db ai:index [args]   embeds new and changed AI library passages into the local database.
. "$(dirname "$0")/lib.sh"

eval "$(supabase status -o env 2>/dev/null)"
[ -n "${SERVICE_ROLE_KEY:-}" ] || {
  echo "The local stack is not running. Start it with pnpm db start." >&2
  exit 1
}
drop_prod_env
cd supabase/functions
SUPABASE_URL="$API_URL" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
  exec deno run --allow-net --allow-env ai/library/run.ts "$@"
