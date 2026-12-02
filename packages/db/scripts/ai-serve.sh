#!/usr/bin/env sh
# pnpm db ai:serve   runs the ai function as its own Deno service, as production does, against
# the local stack. The stack's edge runtime caps a worker's CPU time at two seconds, which a
# streamed chat with thinking runs past, so the chat fails there; this has no cap. The web app
# reaches it through NEXT_PUBLIC_AI_URL=http://127.0.0.1:54330 in the root .env. The writers stay
# off unless AI_WRITERS=on is set, so a local server never spends on the schedule.
. "$(dirname "$0")/lib.sh"

eval "$(supabase status -o env 2>/dev/null)"
[ -n "${SERVICE_ROLE_KEY:-}" ] || {
  echo "The local stack is not running. Start it with pnpm db start." >&2
  exit 1
}
drop_prod_env
cd supabase/functions
PORT="${AI_PORT:-54330}" AI_WRITERS="${AI_WRITERS:-off}" SUPABASE_URL="$API_URL" SUPABASE_ANON_KEY="$ANON_KEY" \
  SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
  exec deno run --allow-net --allow-env ai/index.ts "$@"
