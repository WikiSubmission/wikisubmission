#!/usr/bin/env bash
# The setup script of every agent's cloud environment (docs/Rules/team-workflow.md). Pasted into
# the environment's settings, it runs before a session starts and its result is cached. It installs
# what the image lacks and, run from a checkout, the workspace and the local stack's example
# environment.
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

# A session starts from a ready workspace.
if [ -f pnpm-workspace.yaml ]; then
  [ -f .env ] || cp .env.example .env
  pnpm install --frozen-lockfile
fi
