#!/usr/bin/env sh
# pnpm secrets run pnpm db quran:publish [--translator bengali=Name,...]
#   the Quran's PDF editions, rebuilt from production's text and published: built into
#   .written/quran/pdf-prod (quran-pdf.sh --prod), uploaded (library-upload.sh), recorded
#   (prod.sh run on the SQL the build left), the site's cached reads refreshed and the replaced
#   files swept from Storage (library-sweep.sh). Run it when
#   the text has changed; a translator's credit comes from the Library, so it needs no option.
set -e
. "$(dirname "$0")/lib.sh"
: "${PROD_SUPABASE_SERVICE_ROLE_KEY:?PROD_SUPABASE_SERVICE_ROLE_KEY is required: run under pnpm secrets run}"
out=.written/quran/pdf-prod
sh scripts/quran-pdf.sh all --prod --out "$out" "$@"
sh scripts/library-upload.sh "$out"
sh scripts/prod.sh run "$(pwd)/$out/quran-pdf.sql"
sh scripts/prod.sh revalidate
sh scripts/library-sweep.sh
