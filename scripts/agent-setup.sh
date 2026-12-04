#!/usr/bin/env bash
# The setup script of an agent's cloud environment, Claude Code's and Codex's alike
# (docs/Rules/team-workflow.md). Pasted into the environment's settings, it runs before a session
# starts and its result is cached. It installs what the image lacks; run from a checkout, it also
# installs the workspace and gives it the local stack's example environment, which Claude Code's
# session hook (.claude/session-start.sh) would otherwise do.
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

# An agent without a session hook of its own starts from a ready workspace.
if [ -f pnpm-workspace.yaml ]; then
  [ -f .env ] || cp .env.example .env
  pnpm install --frozen-lockfile
fi
