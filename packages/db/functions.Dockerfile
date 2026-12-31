# The Quran's scheduled work as a plain Deno image, for hosts without the Supabase functions
# runtime: production's suggest service, where a scheduled task runs suggest once a night.
# The ai service and its indexer are another image, ai.Dockerfile. It lives beside the supabase
# folder, not inside functions/, because the CLI treats every entry there as a function.
#   docker build -f packages/db/functions.Dockerfile -t ws-functions packages/db
# Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY, optional OPENAI_MODEL (production's
# CRON_SUGGEST_OPENAI_MODEL). Every variable the worker reads must be in the --allow-env
# list below: scripts/check-functions-env.mjs fails the lint otherwise. The base is pinned as
# ai.Dockerfile's is.

FROM denoland/deno:2.9.10@sha256:1a0ab94dea00a082299e85063c19ffb821ab797f3c5f7539212a866bb1ebe34c
WORKDIR /functions
COPY --chown=deno:deno supabase/functions/ .
# The lockfile pins the worker's dependency graph; a build that would change it fails instead. The
# cache is handed to the unprivileged user the process runs as, and the run is --cached-only, so a
# start never fetches code the build did not.
RUN deno cache --frozen suggest/run.ts && chown -R deno:deno "$DENO_DIR"
# The process may read only the variables it uses and reach only the model API and the database,
# whose host comes from SUPABASE_URL at start. The front page reads the shelves per request, so
# the worker has no site to refresh. A command of its own, so a host that keeps the container
# running (Coolify's scheduled task) starts a run the same way the image's default does.
COPY --chmod=755 <<'SCRIPT' /usr/local/bin/suggest
#!/bin/sh
db="${SUPABASE_URL#*://}"
cd /functions || exit 1
exec deno run --frozen --cached-only --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,OPENAI_API_KEY,OPENAI_MODEL --allow-net="api.openai.com,${db%%/*}" suggest/run.ts
SCRIPT
USER deno
# The container waits; production's scheduled task `suggest` runs the command of that name in
# it once a night.
CMD ["sleep", "infinity"]
