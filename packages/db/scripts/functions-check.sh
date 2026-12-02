#!/usr/bin/env sh
# pnpm db functions:check   type-checks and tests the Deno functions with the deno on the PATH,
#                           and says when that is not the version the images and CI run.
. "$(dirname "$0")/lib.sh"

want=$(sed -n 's/^FROM denoland\/deno:\([^@[:space:]]*\).*$/\1/p' ai.Dockerfile | head -n 1)
command -v deno > /dev/null || {
  echo "functions:check needs deno ${want:-} on the PATH." >&2
  exit 1
}
have=$(deno --version | sed -n 's/^deno \([^[:space:]]*\).*$/\1/p')
[ -z "$want" ] || [ "$want" = "$have" ] ||
  echo "functions:check: deno $have here, $want in ai.Dockerfile and CI. deno upgrade --version $want matches them." >&2

cd supabase/functions
deno task check
deno task test
