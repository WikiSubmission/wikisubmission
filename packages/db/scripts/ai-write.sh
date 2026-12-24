#!/usr/bin/env sh
# pnpm db ai:write <verses|accounts|overviews|topics|descriptions|contents|entries|passages|positions|compare|today|eval>
# [--trial=<value>] [--max-dollars=<n>]   writes content ahead of time with Claude: the verse notes,
# the page accounts, the stored search overviews, the Library's topics and filing, the works'
# descriptions, the passages a theme's or a figure's page opens with, the AI positions pilot's
# drafts and the days of the Daily reading. It reads production's Quran and library
# (the embedded passages live only there) with the service role, and writes no database: each
# kind leaves packages/db/.written/<kind>/*.sql for pnpm db prod:run.
#
# `--local` reads the local stack instead, with no production credential. `--plan` (today and
# eval), eval's `--recheck` without `--rejudge` and what only reads its kept answers
# (`--against`, `--sheet`, `--marks`) ask no model, so they need no Anthropic or OpenAI key, and
# with `--local` no key at all. `today` searches no library, so it needs no OpenAI key. `eval` asks the test questions of the chat and writes no SQL;
# `--questions=<file>` copies its cases in from wherever they are kept, and `--prompts=<file>` a
# draft of prompts to answer under in place of the database's, each a path read from where pnpm
# was called. A trial of `accounts` or `today` and today's plan take a draft too, so a page's or a
# day's wording is tried without a row of production's being edited.
#
# ANTHROPIC_WRITE_KEY in .env, when set, is the key Claude is billed to here in place of
# ANTHROPIC_API_KEY, which the live service answers under.
called_from=${INIT_CWD:-$PWD}
. "$(dirname "$0")/lib.sh"

local_stack=false
asks_model=true
recheck=false
rejudge=false
questions=
draft=
for arg in "$@"; do
  case "$arg" in
    --local) local_stack=true ;;
    --plan) asks_model=false ;;
    --recheck) recheck=true ;;
    --rejudge) rejudge=true ;;
    --against=* | --sheet | --sheet=* | --marks) asks_model=false ;;
    --questions=*) questions=${arg#--questions=} ;;
    --prompts=*) draft=${arg#--prompts=} ;;
  esac
done
if $recheck && ! $rejudge; then asks_model=false; fi
if [ -n "$questions" ]; then
  case "$questions" in
    /*) ;;
    *) questions="$called_from/$questions" ;;
  esac
  [ -f "$questions" ] || {
    echo "No questions at $questions." >&2
    exit 1
  }
  mkdir -p .written/eval
  cp "$questions" .written/eval/cases.json
fi
if [ -n "$draft" ]; then
  case "$draft" in
    /*) ;;
    *) draft="$called_from/$draft" ;;
  esac
  [ -f "$draft" ] || {
    echo "No draft of the prompts at $draft." >&2
    exit 1
  }
  mkdir -p .written/eval
  cp "$draft" .written/eval/prompts-draft.json
fi

if $local_stack; then
  eval "$(supabase status -o env 2>/dev/null)"
  [ -n "${SERVICE_ROLE_KEY:-}" ] || {
    echo "The local stack is not running. Start it with pnpm db start." >&2
    exit 1
  }
  write_url=$API_URL
  write_anon=${ANON_KEY:-}
  write_key=$SERVICE_ROLE_KEY
else
  : "${PROD_SUPABASE_URL:?PROD_SUPABASE_URL is required}"
  : "${PROD_SUPABASE_SERVICE_ROLE_KEY:?PROD_SUPABASE_SERVICE_ROLE_KEY is required}"
  write_url=$PROD_SUPABASE_URL
  write_anon=${PROD_SUPABASE_ANON_KEY:-}
  write_key=$PROD_SUPABASE_SERVICE_ROLE_KEY
fi
if $asks_model; then
  # A key for this writing alone, when .env names one: the job then spends against that key's
  # limit and cannot take the live service's answers down with it. The secrets catalog does not
  # name it, so the file supplies it under `pnpm secrets run` too, where the catalog's own
  # ANTHROPIC_API_KEY wins over the file's.
  if [ -n "${ANTHROPIC_WRITE_KEY:-}" ]; then
    ANTHROPIC_API_KEY=$ANTHROPIC_WRITE_KEY
    export ANTHROPIC_API_KEY
    echo "Claude is billed to ANTHROPIC_WRITE_KEY, not to the live service's key." >&2
  fi
  : "${ANTHROPIC_API_KEY:?ANTHROPIC_API_KEY is required}"
  # A day is written from the Quran's own text and searches nothing.
  [ "${1:-}" = today ] || : "${OPENAI_API_KEY:?OPENAI_API_KEY is required for the library search}"
fi
# The writer gets only the credentials it uses, under the service's own names.
drop_prod_env
unset ANTHROPIC_WRITE_KEY
mkdir -p .written
cd supabase/functions
write_host="${write_url#*://}"
write_host="${write_host%%/*}"
SUPABASE_URL="$write_url" SUPABASE_ANON_KEY="$write_anon" \
  SUPABASE_SERVICE_ROLE_KEY="$write_key" \
  exec deno run --frozen --allow-net="api.anthropic.com,api.openai.com,$write_host" --allow-env=SUPABASE_URL,SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,ANTHROPIC_API_KEY,OPENAI_API_KEY,AI_MODEL,AI_DEEP_MODEL,AI_FAST_MODEL,OPENAI_MODEL,AI_GUEST_SECRET --allow-read=../../.written --allow-write=../../.written ai/write/run.ts "$@"
