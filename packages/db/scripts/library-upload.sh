#!/usr/bin/env sh
# Upload reviewed, prepared file copies. Never replace an existing file.
. "$(dirname "$0")/lib.sh"
if [ "${1:-}" = '--local' ]; then
  shift
  eval "$(supabase status -o env 2>/dev/null)"
  library_url=$API_URL
  library_key=$SERVICE_ROLE_KEY
else
  : "${PROD_SUPABASE_URL:?PROD_SUPABASE_URL is required}"
  : "${PROD_SUPABASE_SERVICE_ROLE_KEY:?PROD_SUPABASE_SERVICE_ROLE_KEY is required}"
  library_url=$PROD_SUPABASE_URL
  library_key=$PROD_SUPABASE_SERVICE_ROLE_KEY
fi
library_directory=$(cd "${1:?Supply a prepared directory}" && pwd)
drop_prod_env
cd supabase/functions
SUPABASE_URL="$library_url" SUPABASE_SERVICE_ROLE_KEY="$library_key" \
  exec deno run --frozen --allow-net --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY \
  --allow-read=../../.written --allow-write=../../.written ai/library/upload-run.ts "$library_directory"
