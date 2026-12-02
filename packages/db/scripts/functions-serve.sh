#!/usr/bin/env sh
# pnpm db functions:serve   serves the functions on the local stack's runtime with the repository
#                           .env, less production's credentials (PROD_*), which no function reads.
. "$(dirname "$0")/lib.sh"

env_file=$(mktemp)
trap 'rm -f "$env_file"' EXIT INT TERM
if [ -f ../../.env ]; then
  grep -v -E '^[[:space:]]*(export[[:space:]]+)?PROD_' ../../.env > "$env_file" || :
fi
supabase functions serve --env-file "$env_file"
