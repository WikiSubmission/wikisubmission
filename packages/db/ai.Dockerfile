# The AI function as a plain Deno server, for hosts without the Supabase functions runtime, and the
# library's indexer. It lives beside the supabase folder for the reason functions.Dockerfile does.
#   docker build -f packages/db/ai.Dockerfile -t ws-ai packages/db
# The image runs `ai serve` unless told otherwise: production's always-on service (ai), with a public
# domain the web app calls from the browser. The scheduled task `index` runs `ai index` in the same container,
# which runs the indexer once and exits; `ai health` is its health check.
# Server env: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY,
# ANTHROPIC_API_KEY, AI_GUEST_SECRET (the key a guest's address is hashed with), optional
# AI_ALLOWED_ORIGINS, AI_MODEL, AI_DEEP_MODEL, AI_FAST_MODEL, AI_DRAW_MODEL, OPENAI_MODEL,
# OPENAI_IMAGE_MODEL, PORT, AI_WRITERS (off keeps the writers from running beside the answers;
# docs/Features/writers.md). On SIGTERM the server finishes the answers in flight, within the
# stop grace period Coolify gives the application (130 seconds, under the 150 second chat lock).
# Indexer env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY (the
# new posts' descriptions), optional AI_INDEX_MINUTES.
# Every variable a mode's code reads must be in that mode's --allow-env list below:
# scripts/check-functions-env.mjs fails the lint otherwise.
# The base is pinned by digest as well as tag, since a tag can be pushed again; bump both together.

FROM denoland/deno:2.9.8@sha256:a0d88a7fcbd44f062cba2748e19df67d30290ad12aa203c7c1e0b12462c483f0
WORKDIR /functions
COPY --chown=deno:deno supabase/functions/ .
# The lockfile pins the dependency graph; a build that would change it fails instead. The cache is
# handed to the unprivileged user the process runs as. Each mode runs with --cached-only, so a
# start never fetches code the build did not.
RUN deno cache --frozen ai/index.ts ai/library/run.ts && chown -R deno:deno "$DENO_DIR"
# Each mode may read only the variables it uses and reach only the hosts it calls. The database's
# host is whatever SUPABASE_URL names, so the script reads it from there at start. The server's
# net list also gates the socket it listens on, hence the port. The indexer reaches the
# embeddings API, the database, WordPress.com's public API for the blogs' new posts, which it
# imports first (ai/library/new-posts.ts), and Claude for their descriptions; it reads the
# Library's works, and the Quran's from the
# database; the books' hosts are the full import's (`pnpm db library:prepare`), which runs on a
# laptop. It may read SUPABASE_ANON_KEY only because ai/library/db.ts, which it loads, can,
# and cron-index leaves it unset; likewise the AI_*_MODEL names, which ai/models.ts can read and
# the describer loads for the writer's model and prices.
COPY --chmod=755 <<'SCRIPT' /usr/local/bin/ai
#!/bin/sh
db="${SUPABASE_URL#*://}"
db="${db%%/*}"
cd /functions || exit 1
case "${1:-serve}" in
serve)
  exec deno run --frozen --cached-only --allow-env=PORT,AI_WRITERS,SUPABASE_URL,SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,OPENAI_API_KEY,ANTHROPIC_API_KEY,AI_GUEST_SECRET,AI_ALLOWED_ORIGINS,AI_MODEL,AI_DEEP_MODEL,AI_FAST_MODEL,AI_DRAW_MODEL,OPENAI_MODEL,OPENAI_IMAGE_MODEL,CANVA_CLIENT_ID,CANVA_CLIENT_SECRET,CANVA_IMAGE_MODEL --allow-net="0.0.0.0:${PORT:-8000},api.anthropic.com,api.openai.com,api.canva.com,export-download.canva.com,$db" ai/index.ts
  ;;
index)
  exec deno run --frozen --cached-only --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,SUPABASE_ANON_KEY,OPENAI_API_KEY,ANTHROPIC_API_KEY,AI_INDEX_MINUTES,AI_MODEL,AI_DEEP_MODEL,AI_FAST_MODEL,AI_DRAW_MODEL,AI_GUEST_SECRET,OPENAI_MODEL,OPENAI_IMAGE_MODEL,CANVA_CLIENT_ID,CANVA_CLIENT_SECRET,CANVA_IMAGE_MODEL --allow-net="api.openai.com,api.anthropic.com,public-api.wordpress.com,www.masjidtucson.org,$db" ai/library/run.ts
  ;;
health)
  # The health check Coolify runs: the image has no curl or wget.
  exec deno eval "const r = await fetch('http://127.0.0.1:${PORT:-8000}/health'); if (!r.ok) Deno.exit(1)"
  ;;
*)
  echo "ai: the mode is serve, index or health, not $1" >&2
  exit 64
  ;;
esac
SCRIPT
USER deno
EXPOSE 8000
CMD ["ai", "serve"]
