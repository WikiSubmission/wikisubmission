#!/usr/bin/env sh
# pnpm db quran:pdf <edition,...|all> [--prod] [--translator "Name"] [--force] [--tags] [--out <dir>]
#   the Quran as a PDF by edition (english, english+arabic; all is every language alone and with
#   the Arabic), from the local stack's text, or production's with --prod, read with the anon
#   key. Leaves the files, uploads.json and quran-pdf.sql in .written/quran/pdf
#   (scripts/quran-pdf.mjs); then pnpm db library:upload .written/quran/pdf and prod:run the SQL.
. "$(dirname "$0")/lib.sh"
prod=false
for arg in "$@"; do [ "$arg" = '--prod' ] && prod=true; done
if [ "$prod" = true ]; then
  : "${PROD_SUPABASE_URL:?PROD_SUPABASE_URL is required}"
  : "${PROD_SUPABASE_ANON_KEY:?PROD_SUPABASE_ANON_KEY is required}"
  pdf_url=$PROD_SUPABASE_URL
  pdf_key=$PROD_SUPABASE_ANON_KEY
else
  eval "$(supabase status -o env 2>/dev/null)"
  [ -n "${ANON_KEY:-}" ] || {
    echo "The local stack is not running. Start it with pnpm db start, or read production with --prod." >&2
    exit 1
  }
  pdf_url=$API_URL
  pdf_key=$ANON_KEY
fi
drop_prod_env
QURAN_PDF_URL="$pdf_url" QURAN_PDF_KEY="$pdf_key" exec node scripts/quran-pdf.mjs "$@"
