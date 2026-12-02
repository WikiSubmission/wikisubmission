#!/usr/bin/env sh
# pnpm db quran:audio <dir> [--local]   uploads a directory of reciters' folders
#                                       (<language>-<name>/<chapter>-<verse>.mp3) to the
#                                       quran-audio bucket, skipping what is there, and writes
#                                       <dir>/reciters.sql for prod:run. Production unless --local.
. "$(dirname "$0")/lib.sh"
audio_directory=$(cd "${1:?Supply the directory of reciters folders}" && pwd)
if [ "${2:-}" = '--local' ]; then
  eval "$(supabase status -o env 2>/dev/null)"
  audio_url=$API_URL
  audio_key=$SERVICE_ROLE_KEY
else
  : "${PROD_SUPABASE_URL:?PROD_SUPABASE_URL is required}"
  : "${PROD_SUPABASE_SERVICE_ROLE_KEY:?PROD_SUPABASE_SERVICE_ROLE_KEY is required}"
  audio_url=$PROD_SUPABASE_URL
  audio_key=$PROD_SUPABASE_SERVICE_ROLE_KEY
fi
drop_prod_env
cd supabase/functions
SUPABASE_URL="$audio_url" SUPABASE_SERVICE_ROLE_KEY="$audio_key" \
  exec deno run --frozen --allow-net --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY \
  --allow-read="$audio_directory" --allow-write="$audio_directory" quran/audio-run.ts "$audio_directory"
