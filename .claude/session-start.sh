#!/usr/bin/env bash
# Run at the start of every session by .claude/settings.json. In a cloud session it installs the
# workspace and gives it the local stack's example environment; on a laptop it does nothing, since
# a checkout there already has both.
set -euo pipefail

[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0

cd "${CLAUDE_PROJECT_DIR:-.}"
[ -f .env ] || cp .env.example .env
pnpm install --frozen-lockfile
