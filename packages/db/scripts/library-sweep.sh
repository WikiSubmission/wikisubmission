#!/usr/bin/env sh
# pnpm db library:sweep [--local] [--dry]   removes the kept files no resource and no edition of
#   the Quran names any more (a rebuilt PDF's old copy, a removed work's file); --dry only counts.
#   Production unless --local.
. "$(dirname "$0")/lib.sh"
if [ "${1:-}" = '--local' ]; then
  shift
  eval "$(supabase status -o env 2>/dev/null)"
  sweep_url=$API_URL
  sweep_key=$SERVICE_ROLE_KEY
else
  : "${PROD_SUPABASE_URL:?PROD_SUPABASE_URL is required}"
  : "${PROD_SUPABASE_SERVICE_ROLE_KEY:?PROD_SUPABASE_SERVICE_ROLE_KEY is required}"
  sweep_url=$PROD_SUPABASE_URL
  sweep_key=$PROD_SUPABASE_SERVICE_ROLE_KEY
fi
drop_prod_env
cd supabase/functions
SUPABASE_URL="$sweep_url" SUPABASE_SERVICE_ROLE_KEY="$sweep_key" \
  exec deno run --frozen --allow-net --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY ai/library/sweep-run.ts "$@"
