#!/usr/bin/env sh
# Copy the library bucket into a directory, adding what is new and never deleting a copy.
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
directory=${1:?Supply a directory to copy the bucket into}
mkdir -p "$directory"
drop_prod_env
LIBRARY_URL="$library_url" LIBRARY_KEY="$library_key" \
  exec node "$(dirname "$0")/library-backup.mjs" "$(cd "$directory" && pwd)"
