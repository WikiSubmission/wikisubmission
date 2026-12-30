#!/usr/bin/env sh
# Runs the built web app against the local stack and asks it the questions a reader would, plus
# the ones a malformed URL asks. Every line is a path and the status it must answer with. Then the
# same as a signed-in member and each staff role, on throwaway accounts in the local stack. Used
# by CI after the build; usable locally with the stack up and `pnpm build` done. Build as CI does,
# without the AI service (`NEXT_PUBLIC_AI_URL= pnpm build`): with it, the site's search and the
# Quran's stage their results in the browser, and two probes here read the server's page.
set -eu
cd "$(dirname "$0")/.."
PORT="${SMOKE_PORT:-3100}"
BASE="http://localhost:$PORT"

# A server already on the port would answer the probes in this build's place, and a stale one
# once did, so the suite refuses rather than reads another build as its own.
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "smoke: something already listens on port $PORT; stop it, or set SMOKE_PORT" >&2
  exit 1
fi

# The server the image runs (apps/web/Dockerfile), laid out the same way, rather than `next start`,
# which serves from the whole checkout: a file the build's trace leaves out fails here as it would
# in production.
APP=apps/web/.next/standalone/apps/web
[ -f "$APP/server.js" ] || { echo "no standalone build at $APP: run pnpm build"; exit 1; }
rm -rf "$APP/.next/static" "$APP/public"
cp -R apps/web/.next/static "$APP/.next/static"
cp -R apps/web/public "$APP/public"

# A template with X's: GNU mktemp requires one, and macOS accepts it.
LOG=$(mktemp "${TMPDIR:-/tmp}/ws-smoke.XXXXXX")
# The revalidate probes need a secret to refuse and to accept; one exported in the shell wins.
SECRET="${REVALIDATE_SECRET:-smoke-only}"
# No Stripe key, whatever the shell holds: the Apple Pay route then refuses every request before
# it reads a body, so no probe here can charge a card. On `localhost`: loopback only, and a host
# the Quran's rewrites stay on, which a literal 127.0.0.1 is not (apps/web/proxy.ts).
REVALIDATE_SECRET="$SECRET" STRIPE_SECRET_KEY="" HOSTNAME=localhost PORT=$PORT \
  node "$APP/server.js" >"$LOG" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true; rm -f "$LOG" "$LOG.page"' EXIT

for _ in $(seq 1 60); do
  if curl -sf "$BASE/health" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -sf "$BASE/health" >/dev/null || { echo "the server never answered /health"; tail -20 "$LOG"; exit 1; }

failed=0
expect() {
  want="$1"; shift
  path="$1"; shift
  output=/dev/null
  if [ "${1:-}" = --link ]; then
    shift
    link=$1; shift
    output="$LOG.page"
  fi
  got=$(curl -s -o "$output" -w "%{http_code}" "$@" "$BASE$path")
  if [ "$output" != /dev/null ] && ! node scripts/main-link.mjs "$output" "$link"; then
    echo "FAIL $path lacks a link to $link in its main content"
    failed=1
    return
  fi
  if [ "$got" = "$want" ]; then
    echo "ok   $got $path"
  else
    echo "FAIL $got (wanted $want) $path"
    failed=1
  fi
}

expect 200 /
expect 200 /quran
expect 200 /quran/2
expect 200 "/quran/2?verse=255&t=french&also=turkish,german&arabic=1"
expect 200 /quran/chapters
expect 200 /quran/appendices
expect 200 /quran/appendices/1
expect 200 /topics
expect 200 /topics/sitemap.xml
expect 200 /quran/bookmarks
expect 200 /quran/history
expect 404 /topics/nope
expect 200 /quran/introduction
# The book: a key that names no edition a reader is offered is not found, never a server error.
expect 404 /quran/book/nope.pdf
expect 404 /quran/book/english+turkish.pdf
expect 404 /quran/book/english
expect 200 "/quran/search?q=mercy"
expect 200 "/quran/search?q=1:3"
expect 200 "/quran/search?q=2:3,%208:4-5"
expect 200 /quran/daily
expect 200 "/quran/daily?cards"
expect 200 /quran/daily/2026-11-18
expect 404 /quran/daily/2026-02-30
expect 404 /quran/daily/2999-01-01
expect 404 /quran/daily/nope
expect 200 /practices
expect 200 /practices/prayer-times
expect 200 /practices/fasting
expect 200 /api/practices/prayer-times -X POST -H 'content-type: application/json' --data '{"latitude":0,"longitude":0,"timeZone":"UTC","date":"2026-10-12","days":2}'
expect 400 /api/practices/prayer-times -X POST -H 'content-type: application/json' --data '{"latitude":0,"longitude":0,"timeZone":"UTC","date":"2026-10-12","days":1000}'
expect 401 /api/chats/export
expect 400 /api/notifications/devices -X POST -H 'content-type: application/json' --data '{}'
expect 200 /api/chat-openings
expect 200 /api/packs
# A pack answers only at the version the manifest names; any other, or none, is refused.
expect 409 /api/packs/communities
version=$(curl -s "$BASE/api/packs" | node -e 'let s = ""; process.stdin.on("data", (d) => { s += d; }).on("end", () => console.log(JSON.parse(s).packs.find((p) => p.id === "communities")?.version ?? "missing"))')
expect 200 "/api/packs/communities?v=$version"
# The pack reaches a client as lines it can read, whatever the framework did to its headers.
case "$(curl -s --compressed "$BASE/api/packs/communities?v=$version" | head -c 10)" in
  '{"format":'*) echo "ok   a pack arrives as lines of JSON" ;;
  *) echo "FAIL a pack does not arrive as lines of JSON"; failed=1 ;;
esac
expect 404 /api/packs/profiles
expect 401 /api/account/delete -X POST
expect 401 /api/account/delete -X POST -H "Authorization: Bearer not-a-token"
# The app's Apple Pay contribution is a POST alone, and without a Stripe key (the server above has
# none) it takes no contribution: 503 with a reason, never 502.
expect 405 /api/donations/apple-pay
expect 503 /api/donations/apple-pay -X POST
expect 200 /communities
expect 200 /communities/online
expect 404 /communities/nope
expect 200 /communities/areas/united-states
expect 404 /communities/areas/atlantis
expect 200 /communities/sitemap.xml
expect 200 /music
expect 200 /music/tracks
expect 404 /music/nope
expect 404 /music/artist/nope
expect 404 /music/track/nope
expect 200 /music/sitemap.xml
expect 200 /studio
expect 200 /studio/photos
expect 200 /studio/recent
expect 404 /studio/nope
expect 404 /studio/file/nope
expect 404 /studio/collection/nope
expect 404 /studio/collection/nope/download
expect 404 /studio/raw/nope
expect 200 /studio/sitemap.xml
expect 200 /library --link /library/work/
expect 200 "/library?q=nine"
expect 200 /library/sitemap.xml
expect 404 /library/work/nope
# A kept file: a malformed id, and one that names nothing, are not found, never a server error.
expect 404 /library/file/nope
expect 404 /library/file/M4X7QTB
expect 404 /library/file/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
expect 404 /library/file/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b -I
expect 200 /scripture --link /quran
expect 200 /nonprofit
expect 200 /apps
expect 200 /contact
expect 200 /donate
expect 200 /.well-known/apple-app-site-association
expect 200 /.well-known/assetlinks.json
# The chat's own page, the conversation its sheet holds; a shared chat that is not one is a 404.
expect 200 /chat
expect 404 /chat/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
expect 404 /chat/nope
expect 200 /email/preferences
expect 200 "/email/unsubscribe/one-click?token=nope" -X POST
expect 200 /pdfjs/openjpeg.wasm
expect 404 /pdfjs/nope.wasm
expect 404 /library/captions/nope
expect 200 /library/captions/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
# Signing out is a POST, so a link can never do it.
expect 405 /auth/signout
expect 308 /legal
expect 200 /bylaws
expect 200 /listing-standard
expect 200 /brand
expect 308 /legal/bylaws
expect 308 /legal/listings
expect 308 /legal/transparency
expect 200 /legal/privacy
expect 200 /legal/rights
expect 200 /legal/terms
expect 200 /transparency
expect 200 /signin
expect 200 /auth/me
# The dashboard turns a stranger to sign in at every level: the front, a section, a tool, a record.
# A record is addressed by its code, and by its UUID from before codes; a community and a source by a short id.
# The signed-in gates are at the end; the policy checks in packages/db cover what each role may read.
expect 307 /dashboard
expect 307 /dashboard/member/profile
expect 307 /dashboard/member/settings
expect 307 /dashboard/contributor/communities
expect 307 /dashboard/contributor/communities/physical
# The tool was Local once; its old address moves for good.
expect 307 /dashboard/contributor/communities/physical/addresses
expect 307 /dashboard/contributor/communities/physical/contacts
expect 307 /dashboard/contributor/communities/physical/la
expect 307 /dashboard/contributor/communities/physical/la/changes
expect 307 /dashboard/contributor/library/positions
expect 307 /dashboard/contributor/music
expect 307 /dashboard/contributor/music/artists
expect 307 /dashboard/contributor/music/genres
expect 307 /dashboard/contributor/studio
expect 307 /dashboard/contributor/communities/physical/la/contacts
expect 307 /dashboard/contributor/communities/physical/la/locations
expect 307 /dashboard/contributor/communities/physical/la/contacts/M4X7QT
expect 307 /dashboard/contributor/communities/physical/la/contacts/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
expect 307 /dashboard/contributor/communities/physical/la/locations/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
expect 307 /dashboard/contributor/communities/online
expect 307 /dashboard/contributor/communities/online/sd
expect 307 /dashboard/contributor/communities/online/sd/contacts/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
expect 307 /dashboard/organization/team
# Team was Overview once; its old address moves for good, and a person opens as a
# card on the page rather than at an address of their own.
expect 307 /dashboard/organization/members
expect 307 /dashboard/organization/members/6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f
expect 307 /dashboard/developer/ai
expect 307 /dashboard/developer/ai/external
expect 307 /dashboard/developer/ai/submissionai
expect 307 /dashboard/developer/ai/submissionai/shelves
expect 307 /dashboard/developer/ai/submissionai/usage
expect 307 /dashboard/developer/ai/submissionai/indexing
expect 307 /dashboard/developer/ai/submissionai/prompts
expect 307 /dashboard/developer/ai/submissionai/sources/quran
expect 307 /dashboard/developer/ai/submissionai/sources/quran/documents/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
expect 307 /dashboard/developer/ai/submissionai/runs/0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b
expect 307 /dashboard/developer/ai/submissionai/limits
expect 200 /sitemap.xml
expect 200 /sitemap-pages.xml
expect 200 /manifest.webmanifest
expect 200 /robots.txt
expect 200 /quran/sitemap.xml
expect 200 /llms.txt
expect 200 /favicon.ico
expect 200 /logo.png
expect 200 /apple-touch-icon.png
# The card's design version, as the code names it, so a new design never leaves this stale.
rev=$(sed -n 's/^const CARD_VERSION = "\([0-9][0-9]*\)";/\1/p' apps/web/lib/meta/card-spec.ts)
expect 200 "/og?k=default&rev=$rev"
expect 200 "/og?k=verse&c=2&v=255&rev=$rev"
# The card route draws only what the site links.
expect 200 "/og?k=studio-shelf&s=graphic&rev=$rev"
expect 404 "/og?k=studio-shelf&s=nope"
expect 404 "/og?k=text&title=anything"
expect 404 "/og?k=verse&c=1&v=8"
# A preview is made only for a track or a clip that is live.
expect 404 /music/track/nothing-by-this-name/preview.mp4
expect 404 /studio/file/nope/preview.mp4
# A card has one address: an older design version or a stray parameter is sent to it.
expect 301 "/og?k=verse&c=2&v=255&rev=$((rev - 1))"
expect 301 "/og?k=default&rev=$rev&x=1"
# Malformed input reads as its first or nearest sensible value, never as a server error.
expect 200 "/quran/search?q=mercy&q=justice"
expect 200 "/quran/1?t=constructor"
expect 200 "/quran/1?t=__proto__&also=constructor,toString"
expect 200 "/quran/search?q=$(printf 'a%.0s' $(seq 1 400))"
expect 307 "/search?q=a&q=b"
expect 200 "/quran/search?q=mercy&n=500"
expect 200 "/quran/search?q=mercy&n=abc"
expect 200 /health
expect 404 /health/quran
expect 404 /quran/115
expect 404 /quran/appendices/39
expect 404 /quran/appendices/1e1
expect 404 /quran/figures/nothing
# A Quran page's kept and live forms (lib/reader/page-cache.ts) are no addresses of their own.
expect 404 "/quran/2/~/dD1mcmVuY2g"
expect 404 "/quran/~/dD1mcmVuY2g"
expect 404 "/quran/2/~live"
# Nor is a made-up path that ends as a file does: the proxy sees it and no page is kept for it. In a
# chapter's place it goes to search, as any word there does.
expect 308 /quran/nothing.png
expect 404 /quran/appendices/nothing.xml
expect 404 "/quran/2/~/nothing.txt"
expect 404 "/quran/figures/~/nothing"
# The day card's verse is read only for a day some calendar is on now.
expect 404 "/api/verse?day=1999-01-01"
expect 404 "/api/verse?day=nope"
# Sections not yet built are text in the site map, not pages.
expect 404 /bible
expect 404 /newsletters
# The cache refresh is closed to strangers and open to the secret.
expect 403 /revalidate -X POST -H "Authorization: Bearer wrong"
case "$(curl -s -X POST -H "Authorization: Bearer $SECRET" "$BASE/revalidate")" in
  '{"revalidated":true}') echo "ok   /revalidate says it revalidated" ;;
  *) echo "FAIL /revalidate did not answer {\"revalidated\":true}"; failed=1 ;;
esac

# Every response says it may not be framed or sniffed.
case "$(curl -sI "$BASE/")" in
  *"X-Frame-Options: DENY"*|*"x-frame-options: DENY"*) echo "ok   frames are refused" ;;
  *) echo "FAIL no X-Frame-Options header"; failed=1 ;;
esac

# A stranger sent to sign in comes back to where they were going.
location=$(curl -s -o /dev/null -w "%{redirect_url}" "$BASE/dashboard")
case "$location" in
  *"/signin?next=%2Fdashboard") echo "ok   the dashboard sends a stranger to sign in and back" ;;
  *) echo "FAIL the dashboard redirects to $location"; failed=1 ;;
esac

# Probes a redirect: its status and where it sends the browser.
redirects() {
  want="$1"; shift
  path="$1"; shift
  to="$1"; shift
  got=$(curl -s -o /dev/null -w "%{http_code} %{redirect_url}" "$@" "$BASE$path")
  case "$got" in
    "$want $to") echo "ok   $want $path -> $to" ;;
    *) echo "FAIL $path answered $got (wanted $want $to)"; failed=1 ;;
  esac
}

# The site is the bare domain (site.url in packages/site): it serves every path, and www. and
# web., the hosts it was once served from, send theirs there (lib/redirects.ts), but for the paths
# they keep: the association files, and the API paths, files and figures an iOS build or a sent
# link names.
expect 200 /quran -H "Host: wikisubmission.org"
expect 200 /.well-known/apple-app-site-association -H "Host: wikisubmission.org"
expect 200 /.well-known/assetlinks.json -H "Host: wikisubmission.org"
redirects 308 "/quran/2?verse=255" "https://wikisubmission.org/quran/2?verse=255" -H "Host: www.wikisubmission.org"
redirects 308 /quran "https://wikisubmission.org/quran" -H "Host: web.wikisubmission.org"
expect 200 /.well-known/apple-app-site-association -H "Host: www.wikisubmission.org"
expect 200 /.well-known/assetlinks.json -H "Host: www.wikisubmission.org"
expect 200 /api/packs -H "Host: www.wikisubmission.org"
expect 200 "/email/unsubscribe/one-click?token=nope" -X POST -H "Host: www.wikisubmission.org"
expect 200 /.well-known/apple-app-site-association -H "Host: web.wikisubmission.org"
expect 200 /.well-known/assetlinks.json -H "Host: web.wikisubmission.org"
expect 200 /api/packs -H "Host: web.wikisubmission.org"
expect 404 /library/file/nope -H "Host: web.wikisubmission.org"
expect 404 /quran/figures/nothing -H "Host: web.wikisubmission.org"
expect 200 "/email/unsubscribe/one-click?token=nope" -X POST -H "Host: web.wikisubmission.org"

# The old site's addresses land on their homes here (`apps/web/lib/old-site/`); one with none is
# a 404, above.
redirects 308 /support "$BASE/contact"
# Media's address is kept for the archive, and leads to Music until then.
redirects 307 /media "$BASE/music"
redirects 308 /appendices/1 "$BASE/quran/appendices/1"
# Asked on www., an old address lands on its home in one step, not two.
redirects 308 /appendices/1 "https://wikisubmission.org/quran/appendices/1" -H "Host: www.wikisubmission.org"
redirects 308 /quran/words "$BASE/quran"
expect 404 /quran/games
redirects 308 /appendix/0 "$BASE/quran/introduction"
redirects 308 /introduction "$BASE/quran/introduction"
redirects 308 /legal/privacy-policy "$BASE/legal/privacy"
redirects 308 /privacy-policy "$BASE/legal/privacy"
redirects 308 /me/bookmarks "$BASE/quran/bookmarks"
redirects 308 "/quran/index?letter=A" "$BASE/topics?letter=A"
redirects 308 /quran/topics "$BASE/topics"
redirects 308 "/quran/topics/abraham?view=works" "$BASE/topics/abraham?view=works"
redirects 308 /quran/2:62 "$BASE/quran/2?verse=62"
redirects 308 "/quran/2%20255" "$BASE/quran/2?verse=255"
redirects 308 /quran/2/255 "$BASE/quran/2?verse=255"
# A sura's address landing on a verse it lacks loses the verse and keeps the rest (proxy.ts).
redirects 307 "/quran/1?verse=99&t=french" "$BASE/quran/1?t=french"
# The Quran's pages, in their kept set, are rendered once and kept, and say the edge may keep
# them too; any other query they read renders per request and is never kept.
for path in /quran /quran/2 "/quran/2?t=french&mode=reading" /quran/introduction /quran/appendices/1; do
  case "$(curl -s -D - -o /dev/null "$BASE$path" | tr -d '\r' | grep -i '^cache-control:')" in
    *s-maxage=*) echo "ok   $path may be kept" ;;
    *) echo "FAIL $path answered without s-maxage"; failed=1 ;;
  esac
done
for path in "/quran/2?verse=255" "/quran?also=german" "/quran/appendices/1?block=3" /quran/115; do
  case "$(curl -s -D - -o /dev/null "$BASE$path" | tr -d '\r' | grep -i '^cache-control:')" in
    *no-store*) echo "ok   $path is never kept" ;;
    *) echo "FAIL $path may be kept"; failed=1 ;;
  esac
done
redirects 308 /quran/9:130 "$BASE/quran/9"
redirects 308 /quran/2:255-257 "$BASE/quran/search?q=2%3A255-257"
redirects 308 "/quran?q=god" "$BASE/quran/search?q=god"
# The chat is a sheet over the reader, with no address of its own; a word there is the old
# reader's search.
redirects 308 /quran/chat "$BASE/quran/search?q=chat"

# A sign-in link may only lead back to this site: a backslash reads as a slash to a browser.
location=$(curl -s -o /dev/null -w "%{redirect_url}" "$BASE/auth/callback?code=x&next=%2F%5Cevil.com")
case "$location" in
  *evil.com*) echo "FAIL the callback follows a foreign next: $location"; failed=1 ;;
  *) echo "ok   the callback stays on the site" ;;
esac

# A provider that sends the person back without a code lands them on sign-in, asked to retry.
location=$(curl -s -o /dev/null -w "%{redirect_url}" "$BASE/auth/callback?error=access_denied")
case "$location" in
  *"/signin?error=link"*) echo "ok   a refused sign-in returns to sign in" ;;
  *) echo "FAIL a refused sign-in went to: $location"; failed=1 ;;
esac

# A page that is not here is ours, not the framework's.
case "$(curl -s "$BASE/nope")" in
  *"That page is not here"*) echo "ok   the 404 is the site's own" ;;
  *) echo "FAIL the 404 is not the site's own"; failed=1 ;;
esac

# A search for a word finds verses.
body=$(curl -s "$BASE/quran/search?q=mercy")
case "$body" in
  *"Verses"*) echo "ok   results carry a Verses group" ;;
  *) echo "FAIL no Verses group in the mercy results"; failed=1 ;;
esac

# The appendices are searched too, and a match links its appendix. The link, not the title, so a
# title corrected in production does not fail the build.
case "$(curl -s "$BASE/quran/search?q=intercession")" in
  *"/quran/appendices/8?"*) echo "ok   results carry the appendices" ;;
  *) echo "FAIL no link to Appendix 8 in the intercession results"; failed=1 ;;
esac

# A community's own page renders per request, so the build never proves it: the first one the
# list links must answer, not only a malformed id.
community=$(curl -s "$BASE/communities" | grep -o 'href="/communities/[a-z][a-z0-9]*"' \
  | grep -v '/communities/online"' | head -1 | sed 's/^href="//; s/"$//' || true)
if [ -z "$community" ]; then
  echo "FAIL /communities links no community"; failed=1
else
  expect 200 "$community"
fi

# A picture in an appendix is served from the database, as an image.
figure=$(curl -s "$BASE/quran/appendices/1" | grep -o '/quran/figures/[A-Za-z0-9_-]*' | head -1 || true)
if [ -z "$figure" ]; then
  echo "FAIL appendix 1 links no figure"; failed=1
else
  case "$(curl -s -o /dev/null -w "%{http_code} %{content_type}" "$BASE$figure")" in
    "200 image/"*) echo "ok   $figure is a picture" ;;
    *) echo "FAIL $figure is not a picture"; failed=1 ;;
  esac
fi

# Signed in. Each role gets a throwaway account on the local stack, made with the Auth admin API,
# its role set in SQL as the database checks set one, and signed in through a magic link Auth
# verifies without sending mail; @supabase/ssr writes its cookies (scripts/smoke-session.mjs).
# Every account is named for this run and goes when the script ends. Every dashboard edit is a
# server action, which only the browser can call by its action id, so none is probed here.
status=$(pnpm --silent --filter @ws/db exec supabase status -o env 2>/dev/null || true)
stack() { printf '%s\n' "$status" | sed -n "s/^$1=//p" | tr -d '"'; }
SMOKE_SUPABASE_URL=$(stack API_URL)
case "$SMOKE_SUPABASE_URL" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "FAIL the signed-in probes need the local stack; supabase status gave '$SMOKE_SUPABASE_URL'"; exit 1 ;;
esac
# A session made here is one the site accepts only when the build reads this same stack.
grep -rqF "$SMOKE_SUPABASE_URL" "$APP/.next/server" || {
  echo "FAIL the build does not read the local stack at $SMOKE_SUPABASE_URL"; exit 1
}
SMOKE_ANON_KEY=$(stack ANON_KEY)
SMOKE_SERVICE_ROLE_KEY=$(stack SERVICE_ROLE_KEY)
SMOKE_JWT_SECRET=$(stack JWT_SECRET)
export SMOKE_SUPABASE_URL SMOKE_ANON_KEY SMOKE_SERVICE_ROLE_KEY SMOKE_JWT_SECRET

db="supabase_db_$(sed -n 's/^project_id = "\(.*\)"$/\1/p' packages/db/supabase/config.toml)"
sql() { docker exec -i "$db" psql -U postgres -d postgres -q -At -v ON_ERROR_STOP=1 -c "$1"; }
TAG="smoke-$$"
SESSIONS=$(mktemp -d "${TMPDIR:-/tmp}/ws-smoke-sessions.XXXXXX")
forget() { sql "delete from auth.users where email like '$TAG-%@example.com'" >/dev/null || true; }
trap 'kill $SERVER 2>/dev/null || true; rm -f "$LOG" "$LOG.page"; rm -rf "$SESSIONS"; forget; unkeep' EXIT

# A kept recording seeks through the built server as a player asks it to: HEAD answers its whole
# length, a first range 206 with its Content-Range, a range from the middle exactly those bytes
# (the seek), and one past the end 416. The file and its row are this run's own, on a published
# public work, and go when the script ends. A framework that drops the route's length, as Next
# does from 16.4.5 on without patches/next.patch, fails here (lib/library/files.test.ts reads its
# source for the same).
MEDIA_ID=$(node -e 'console.log(crypto.randomUUID())')
MEDIA_PATH="smoke/$TAG.mp3"
MEDIA_SIZE=65536
storage() {
  curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $SMOKE_SERVICE_ROLE_KEY" \
    -H "apikey: $SMOKE_SERVICE_ROLE_KEY" "$@"
}
unkeep() {
  sql "delete from public.library_resources where id = '$MEDIA_ID'" >/dev/null 2>&1 || true
  storage -X DELETE "$SMOKE_SUPABASE_URL/storage/v1/object/library/$MEDIA_PATH" >/dev/null 2>&1 || true
}
node -e 'const b = Buffer.alloc(Number(process.argv[1])); for (let i = 0; i < b.length; i++) b[i] = (i * 7 + (i >> 8)) & 255; process.stdout.write(b)' \
  "$MEDIA_SIZE" >"$SESSIONS/recording"
media_work=$(sql "select id from public.library_works where status = 'published' and access = 'public' order by id limit 1")
if [ -z "$media_work" ]; then
  echo "FAIL no published public work to keep a recording on"; failed=1
elif [ "$(storage -X POST -H 'content-type: audio/mpeg' --data-binary @"$SESSIONS/recording" \
  "$SMOKE_SUPABASE_URL/storage/v1/object/library/$MEDIA_PATH")" != 200 ]; then
  echo "FAIL the recording could not be kept in local Storage"; failed=1
else
  sql "insert into public.library_resources (id, work_id, kind, label, storage_path, media_type, size_bytes)
    values ('$MEDIA_ID', '$media_work', 'audio', 'Smoke', '$MEDIA_PATH', 'audio/mpeg', $MEDIA_SIZE)" >/dev/null
  # By its code, as the site links it; what follows asks by its id, as the apps do.
  media_code=$(sql "select code from public.library_resources where id = '$MEDIA_ID'")
  expect 200 "/library/file/$media_code/smoke.mp3"
  media="$BASE/library/file/$MEDIA_ID/smoke.mp3"
  head=$(curl -s -I "$media" | tr -d '\r')
  case "$head" in
    "HTTP/1.1 200"*) ;;
    *) echo "FAIL HEAD of a kept recording: $(printf '%s' "$head" | head -1)"; failed=1 ;;
  esac
  printf '%s\n' "$head" | grep -qix "content-length: $MEDIA_SIZE" \
    && printf '%s\n' "$head" | grep -qix "accept-ranges: bytes" \
    && echo "ok   HEAD of a kept recording gives its length and takes ranges" \
    || { echo "FAIL HEAD of a kept recording lacks its length or ranges"; failed=1; }
  first=$(curl -s -o /dev/null -D - -H "Range: bytes=0-1" "$media" | tr -d '\r')
  printf '%s\n' "$first" | grep -q "^HTTP/1.1 206" \
    && printf '%s\n' "$first" | grep -qix "content-range: bytes 0-1/$MEDIA_SIZE" \
    && printf '%s\n' "$first" | grep -qix "content-length: 2" \
    && echo "ok   a first range is 206 with its Content-Range" \
    || { echo "FAIL a first range: $(printf '%s' "$first" | head -1)"; failed=1; }
  curl -s -H "Range: bytes=40000-40099" "$media" >"$SESSIONS/seek"
  dd if="$SESSIONS/recording" of="$SESSIONS/expected" bs=1 skip=40000 count=100 2>/dev/null
  cmp -s "$SESSIONS/seek" "$SESSIONS/expected" \
    && echo "ok   a seek into a recording reads exactly its bytes" \
    || { echo "FAIL a seek into a recording read other bytes"; failed=1; }
  expect 416 "/library/file/$MEDIA_ID/smoke.mp3" -H "Range: bytes=$MEDIA_SIZE-"
fi

# The account by this name, made at its role (the name, unless a role follows) on first use: its
# id, access token and Cookie header, a line each.
account() {
  [ -s "$SESSIONS/$1" ] && return
  node scripts/smoke-session.mjs session "$TAG-$1@example.com" >"$SESSIONS/$1.new" || return 1
  sql "update public.profiles set role = '${2:-$1}' where id = '$(sed -n 1p "$SESSIONS/$1.new")'" >/dev/null
  mv "$SESSIONS/$1.new" "$SESSIONS/$1"
}
cookie() { account "$@" && sed -n 3p "$SESSIONS/$1"; }

# The roles in rank order and the dashboard's tools as "id minimum changes href", from their sources.
roles=$(node -e 'import("./packages/db/src/roles.ts").then((m) => console.log(m.ROLES.join(" ")))')
node -e 'import("./apps/web/lib/dashboard/tools.ts").then((m) => {
  for (const t of m.TOOLS) console.log(t.id, t.minimum, t.changes ?? "-", t.href);
})' >"$SESSIONS/tools"
member=${roles%% *}
tool() { awk -v id="$1" '$1 == id { print $4 }' "$SESSIONS/tools"; }

# A role below a section is refused it. A gate refuses after the dashboard's loading boundary has
# begun the stream, so a refusal answers 200 with the site's not-found page in Next's marker,
# where a page the role opens has none.
NOT_FOUND='data-dgst="NEXT_HTTP_ERROR_FALLBACK;404"'
gate() {
  want="$1"; role="$2"; path="$3"
  code=$(curl -s -o "$SESSIONS/body" -w "%{http_code}" -H "Cookie: $(cookie "$role")" "$BASE$path")
  if grep -qF "$NOT_FOUND" "$SESSIONS/body"; then got=refused; else got=opens; fi
  if [ "$code" = 200 ] && [ "$got" = "$want" ]; then
    echo "ok   $role $want $path"
  else
    echo "FAIL $role at $path: $code, $got (wanted 200, $want)"; failed=1
  fi
}

# Sign-in: the account page is a member's own and a stranger's way to sign in.
settings=$(tool settings)
redirects 307 "$settings" "$BASE/signin?next=$(printf '%s' "$settings" | sed 's#/#%2F#g')"
gate opens "$member" "$settings"
if grep -qF "$TAG-$member@example.com" "$SESSIONS/body"; then
  echo "ok   the account page names the member signed in"
else
  echo "FAIL the account page does not name $TAG-$member@example.com"; failed=1
fi
case "$(curl -s -H "Cookie: $(cookie "$member")" "$BASE/auth/me")" in
  *"\"id\":\"$(sed -n 1p "$SESSIONS/$member")\""*"\"role\":\"$member\""*) echo "ok   /auth/me knows the member" ;;
  *) echo "FAIL /auth/me does not know the member"; failed=1 ;;
esac

# Roles: a member is refused every staff tool. Each role with tools of its own opens the first,
# and the role beneath it is refused there.
while read -r _ minimum _ path; do
  [ "$minimum" = "$member" ] || gate refused "$member" "$path"
done <"$SESSIONS/tools"
below=""
for role in $roles; do
  first=$(awk -v role="$role" '$2 == role { print $4; exit }' "$SESSIONS/tools")
  if [ -n "$first" ] && [ "$role" != "$member" ]; then
    gate opens "$role" "$first"
    [ "$below" = "$member" ] || gate refused "$below" "$first"
  fi
  below=$role
done
# The admin's own tools (Writers) each open for an admin and are refused a developer.
while read -r _ minimum _ path; do
  [ "$minimum" = admin ] || continue
  gate opens admin "$path"
  gate refused developer "$path"
done <"$SESSIONS/tools"
# An admin's rank is also the changes a tool reserves above its own role. Notices shows it:
# + Notice, the link to the composer, is on the page for that role alone, not for the role that
# only opens it.
read -r _ opens changes notices <<EOF
$(awk '$1 == "notices"' "$SESSIONS/tools")
EOF
for role in "$opens" "$changes"; do
  gate opens "$role" "$notices"
  if grep -qF "$notices/new" "$SESSIONS/body"; then adds=yes; else adds=no; fi
  case "$role:$adds" in
    "$changes:yes"|"$opens:no") echo "ok   $role adds a notice: $adds" ;;
    *) echo "FAIL $role adds a notice: $adds"; failed=1 ;;
  esac
done

# A record opens at its code, and an address from before codes is sent there before anything renders.
record=$(sql "select id || ' ' || code from public.library_works order by id limit 1")
works=$(tool library-works)
gate opens contributor "$works/${record#* }"
led=$(curl -s -m 20 -o /dev/null -w "%{http_code} %{redirect_url}" -H "Cookie: $(cookie contributor)" "$BASE$works/${record% *}")
if [ "$led" = "308 $BASE$works/${record#* }" ]; then
  echo "ok   a work's id leads to its code"
else
  echo "FAIL a work's id answered $led"; failed=1
fi

# Renewal: a session whose access token ran out an hour ago but whose refresh token holds is
# renewed by the proxy, which writes the new session into the response, and the page renders it.
expired=$(node scripts/smoke-session.mjs expire "$(cookie "$member")")
code=$(curl -s -o "$SESSIONS/body" -D "$SESSIONS/headers" -w "%{http_code}" -H "Cookie: $expired" "$BASE$settings")
if [ "$code" = 200 ] && grep -qF "$TAG-$member@example.com" "$SESSIONS/body" &&
  node scripts/smoke-session.mjs renewed "$expired" <"$SESSIONS/headers"; then
  echo "ok   an expired session is renewed, not signed out"
else
  echo "FAIL an expired session answered $code without renewal"; failed=1
fi

# Deletion, as the app asks it: with the access token and a JSON object, empty without an Apple
# code; then neither the token nor the cookies work, and the account is gone from Auth. A request
# without that object is refused first and deletes nothing.
account gone "$member" || failed=1
token=$(sed -n 2p "$SESSIONS/gone")
expect 400 /api/account/delete -X POST -H "Authorization: Bearer $token"
expect 200 /api/account/delete -X POST -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "{}"
expect 401 /api/account/delete -X POST -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "{}"
redirects 307 "$settings" "$BASE/signin?next=$(printf '%s' "$settings" | sed 's#/#%2F#g')" -H "Cookie: $(cookie gone)"
case "$(sql "select count(*) from auth.users where email = '$TAG-gone@example.com'")" in
  0) echo "ok   the deleted account is gone from Auth" ;;
  *) echo "FAIL the deleted account is still in Auth"; failed=1 ;;
esac

exit $failed
