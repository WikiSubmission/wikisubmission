#!/usr/bin/env bash
# The setup script of the team's cloud environment (docs/Rules/team-workflow.md): pasted into
# the environment's settings, it runs before a session starts and its result is cached. It
# installs what the image lacks and nothing from the repository, which session-start.sh does.
set -euo pipefail

# The image's Node is older than .nvmrc asks for.
npm install --global n
n 24

# pnpm at the version package.json pins.
corepack enable

# The Deno services' checks (pnpm db functions:check).
if ! command -v deno >/dev/null 2>&1; then
  curl -fsSL https://deno.land/install.sh | DENO_INSTALL=/usr/local sh -s -- --yes
fi
