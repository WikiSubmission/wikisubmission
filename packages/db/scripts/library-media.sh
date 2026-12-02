#!/usr/bin/env sh
# Host the recordings the Library only links to: fetch each with yt-dlp, keep it in the library
# bucket, and write media.sql for prod:run. --local works the local stack; --limit N and
# --work <id> narrow a run; --cookies <file> sends YouTube a browser's session (see the runbook). Needs yt-dlp and ffmpeg on PATH. The environment is open to the
# runner because the resumable upload's Node shims read their own variables; production's
# credentials are dropped before it starts, and the two it needs are passed by name.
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
command -v yt-dlp >/dev/null || { echo "yt-dlp is not on PATH (brew install yt-dlp)" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg is not on PATH (brew install ffmpeg)" >&2; exit 1; }
drop_prod_env
mkdir -p .written/library/media
cd supabase/functions
SUPABASE_URL="$library_url" SUPABASE_SERVICE_ROLE_KEY="$library_key" \
  exec deno run --frozen --allow-net --allow-run=yt-dlp --allow-env \
  --allow-read=../../.written --allow-write=../../.written ai/library/media-run.ts "$@"
