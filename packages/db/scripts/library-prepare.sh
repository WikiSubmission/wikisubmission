#!/usr/bin/env sh
# Prepare catalog candidates from full source text, without model calls or database writes.
. "$(dirname "$0")/lib.sh"
: "${PROD_SUPABASE_URL:?PROD_SUPABASE_URL is required}"
: "${PROD_SUPABASE_SERVICE_ROLE_KEY:?PROD_SUPABASE_SERVICE_ROLE_KEY is required}"
library_url=$PROD_SUPABASE_URL
library_key=$PROD_SUPABASE_SERVICE_ROLE_KEY
drop_prod_env
cd supabase/functions
SUPABASE_URL="$library_url" SUPABASE_SERVICE_ROLE_KEY="$library_key" \
  exec deno run --frozen --allow-net --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY \
  --allow-read=../../.written --allow-write=../../.written ai/library/import-run.ts "$@"
