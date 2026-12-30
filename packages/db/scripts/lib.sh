# Shared by the database scripts. Sourced, never run: `. "$(dirname "$0")/lib.sh"`.
# Each script runs from packages/db, with the repository .env already in its environment
# (package.json runs it through scripts/with-env.mjs).
set -eu
cd "$(dirname "$0")/.."

# Production is the self-hosted stack on Hetzner; a hosted Supabase project is never in play
# (AGENTS.md). A link pins the local stack to that project's images and points the CLI at it.
[ ! -f supabase/.temp/project-ref ] || {
  echo "packages/db is linked to a hosted Supabase project. Run: cd packages/db && pnpm exec supabase unlink" >&2
  exit 1
}

# The local stack's database container, named by the Supabase CLI after config.toml's project_id.
# The restore drill points the checks at its own container, database and login instead
# (LOCAL_DB_CONTAINER, LOCAL_DB_NAME, LOCAL_DB_USER, LOCAL_DB_HOST).
project_id=$(sed -n 's/^project_id = "\(.*\)"$/\1/p' supabase/config.toml)
stack_container="supabase_db_${project_id}"
db_container=${LOCAL_DB_CONTAINER:-$stack_container}

# The content tables: edited only in production, watched by the content_changes trigger, copied
# into a local snapshot by `pnpm db sync`, and never written by a migration (scripts/check-
# migrations.mjs). Named rather than excluded, so a new table stays out until someone decides it
# is content. Runtime data (accounts, runs, shelves, the AI index) never belongs here. In load
# order: a table comes after the tables its foreign keys point at.
CONTENT_TABLES="quran_chapters quran_verses quran_footnotes quran_subtitles quran_words
quran_documents quran_document_blocks quran_document_figures quran_overviews quran_verse_notes quran_reciters search_overviews media newsletters
music_artists music_genres music_tracks music_track_artists music_sounds music_studio studio_order studio_albums studio_assets studio_featured
ai_sources graphics_prompts ai_prompts ai_limits community_areas community_meetup_kinds community_vicinities communities locations community_locations community_meetups contacts
community_contacts online_communities online_community_contacts
library_shelves library_works library_resources library_text_parts library_topics library_topic_passages library_work_topics
library_authors library_work_authors ai_positions ai_position_evidence ai_position_topics ai_topic_entries
notification_templates notification_announcements notices whats_new_editions whats_new_features quran_days writer_settings"

# Columns of the content tables that `pnpm db sync` copies as null: how to reach real people, which
# a laptop never needs. As table.column.
BLANKED_COLUMNS="contacts.email contacts.phone"

# Every check `pnpm db check` runs, in order (scripts/check.sh).
ALL_CHECKS="privileges policies communities names audit revisions search suggestions content ai schema library practices bookmarks history legacy-accounts notifications jobs notices whats-new contributions delete-account member-activity app-activity quran-data music music-studio studio unlisted codes ai-chats pictures avatars admins prayers writers signatures"

# Production's content as of the last `pnpm db sync`, on this machine only (gitignored).
SNAPSHOT=".snapshot/content.sql.gz"

# The Database type, twice: src/types.gen.ts for the TypeScript packages, and the copy the Deno
# functions read, since the edge runtime can only read from supabase/functions.
TYPE_OUTPUTS="src/types.gen.ts supabase/functions/_shared/types.gen.ts"

# Stops with what to run when the local database is not up, in place of Docker's own error.
require_stack() {
  [ "$(docker inspect -f '{{.State.Running}}' "$db_container" 2>/dev/null)" = "true" ] || {
    echo "The local stack is not running. Start it with pnpm db start." >&2
    exit 1
  }
}

# psql inside the local database container, stopping at the first error.
local_psql() {
  docker exec -i "$db_container" psql ${LOCAL_DB_HOST:+-h "$LOCAL_DB_HOST"} \
    -U "${LOCAL_DB_USER:-postgres}" -d "${LOCAL_DB_NAME:-postgres}" -q -v ON_ERROR_STOP=1 "$@"
}

# The production database URL with TLS required. The URL may be a URI (postgresql://...) or
# libpq's key=value form; sslmode is added the way each form takes it. require, or a mode that
# verifies the server, is kept; a weaker one a pasted URL carries (disable, allow, prefer) becomes
# require. After prod_tunnel, the host and port are its local end instead, and TLS still runs end
# to end inside the tunnel.
prod_url() {
  url=$(raw_prod_url) || exit 1
  if [ -n "${PROD_TUNNEL_PORT:-}" ]; then
    case "$url" in
      postgres://*|postgresql://*)
        url=$(printf '%s\n' "$url" | sed -E "s#^([a-z]+://.*@)[^/?@]+#\\1127.0.0.1:$PROD_TUNNEL_PORT#") ;;
      *)
        url="$(printf '%s\n' "$url" | sed -E 's/(^| )port=[^ ]*//; s/(^| )host=[^ ]*/\1host=127.0.0.1/') port=$PROD_TUNNEL_PORT" ;;
    esac
  fi
  case "$url" in
    *sslmode=require*|*sslmode=verify-ca*|*sslmode=verify-full*) echo "$url" ;;
    *sslmode=*) printf '%s\n' "$url" | sed -E 's/sslmode=[^&[:space:]]*/sslmode=require/g' ;;
    postgres://*\?*|postgresql://*\?*) echo "$url&sslmode=require" ;;
    postgres://*|postgresql://*) echo "$url?sslmode=require" ;;
    *) echo "$url sslmode=require" ;;
  esac
}

# PROD_DATABASE_URL as written, trimmed of what a pasted secret often carries: whitespace, one pair
# of quotes, and the invisible characters a web page copies along (a byte order mark, zero-width
# spaces and joiners, a no-break space), which no address contains. Refuses a value that is neither
# a postgres:// address nor key=value settings, saying what it starts with and never what it is.
raw_prod_url() {
  [ -n "${PROD_DATABASE_URL:-}" ] || {
    echo "PROD_DATABASE_URL is empty. It lives in 1Password, never in .env: run this as pnpm secrets run pnpm db <command>." >&2
    return 1
  }
  bom=$(printf '\357\273\277') zwsp=$(printf '\342\200\213') zwnj=$(printf '\342\200\214')
  zwj=$(printf '\342\200\215') wj=$(printf '\342\201\240') nbsp=$(printf '\302\240')
  url=$(printf '%s' "$PROD_DATABASE_URL" | tr -d '\r\n' \
    | sed -e "s/$bom//g" -e "s/$zwsp//g" -e "s/$zwnj//g" -e "s/$zwj//g" -e "s/$wj//g" -e "s/$nbsp//g" \
    | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/")
  case "$url" in
    postgres://*|postgresql://*|*=*) printf '%s\n' "$url" ;;
    *)
      case "$url" in
        "") start="nothing but whitespace" ;;
        \"*|\'*) start="a quote" ;;
        \$\{\{*) start="a template reference (\${{ }}), not the address it resolves to; paste the resolved value" ;;
        \$*) start="\$, a variable that was never expanded" ;;
        [0-9]*) start="a digit, as a bare host does; write postgresql://user:password@host:port/postgres" ;;
        [a-zA-Z]*) start="a letter, without postgres:// or postgresql://" ;;
        *) start="the byte 0x$(printf '%s' "$url" | od -An -tx1 -N1 | tr -d ' '), where postgres:// belongs" ;;
      esac
      echo "PROD_DATABASE_URL is not a postgres:// address or key=value settings: it starts with $start." >&2
      return 1
      ;;
  esac
}

# The host prod_url connects to, never the password, so a script can say where it is about to write.
# A URL exported in the shell wins over the repository .env; this line is how that shows.
prod_host() {
  url=$(raw_prod_url) || exit 1
  case "$url" in
    postgres://*|postgresql://*) printf '%s\n' "$url" | sed -E 's#^[a-z]+://([^@]*@)?([^:/?]+).*#\2#' ;;
    *) printf '%s\n' "$url" | sed -nE 's/.*host=([^ ]+).*/\1/p' ;;
  esac
}

# Production's database answers only through Cloudflare Access. prod_tunnel opens a local port to it with cloudflared for as long as the calling
# script runs, and prod_url then connects there. A person signs in with Google once a day, in the
# browser cloudflared opens; CI passes its service token as TUNNEL_SERVICE_TOKEN_ID and
# TUNNEL_SERVICE_TOKEN_SECRET. The Access host is the one the URL names, so no address is written
# here; a URL naming this machine (a local stack, a tunnel already open) is left as it is.
prod_tunnel() {
  DB_ACCESS_HOST=$(prod_host) || exit 1
  case "$DB_ACCESS_HOST" in
    ""|localhost|127.*|::1|\[::1\]|host.docker.internal|*.local) return 0 ;;
  esac
  command -v cloudflared >/dev/null || {
    echo "Production's database is reached through cloudflared: brew install cloudflared" >&2
    exit 1
  }
  if [ -z "${TUNNEL_SERVICE_TOKEN_ID:-}" ] &&
    ! cloudflared access token -app="https://$DB_ACCESS_HOST" >/dev/null 2>&1; then
    echo "Signing in to production's database through Cloudflare Access, in your browser." >&2
    cloudflared access login --quiet --auto-close "https://$DB_ACCESS_HOST" >/dev/null || exit 1
  fi
  PROD_TUNNEL_PORT=$(awk 'BEGIN { srand(); print 20000 + int(rand() * 20000) }')
  log=$(mktemp)
  owner=$$
  # The tunnel ends when the script that opened it does, without a trap the script might replace.
  (
    cloudflared access tcp --hostname "$DB_ACCESS_HOST" --url "127.0.0.1:$PROD_TUNNEL_PORT" \
      >"$log" 2>&1 &
    tunnel=$!
    while kill -0 "$owner" 2>/dev/null && kill -0 "$tunnel" 2>/dev/null; do sleep 1; done
    kill "$tunnel" 2>/dev/null
    wait "$tunnel" 2>/dev/null
    rm -f "$log"
  ) 2>/dev/null &
  tries=0
  until nc -z 127.0.0.1 "$PROD_TUNNEL_PORT" 2>/dev/null; do
    tries=$((tries + 1))
    [ "$tries" -lt 40 ] || {
      echo "cloudflared did not open a local port to $DB_ACCESS_HOST in 20 seconds:" >&2
      cat "$log" >&2
      exit 1
    }
    sleep 0.5
  done
}

# Drops production's credentials (every PROD_* variable) from this shell's environment, for a
# script that runs third-party code on this machine and never needs them: the AI services and the
# indexer, which parses PDFs from the open web.
drop_prod_env() {
  for name in $(env | sed -n 's/^\(PROD_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$name"; done
}
