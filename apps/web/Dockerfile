# The web app as one small image. Build from the repository root:
#   docker build -f apps/web/Dockerfile -t ws-web .
# The public variables are baked in at build time because Next inlines them: the two Supabase
# values, the AI function's address, the browsers' Web Push key and Sentry's DSN. The deploy
# passes them as build arguments, so each is declared here as an ARG.

# Node pinned by version and digest, as the Deno images are; move both lines together.
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS base
WORKDIR /repo
# pnpm at the version packageManager names in the root package.json, installed with npm: Node
# stops bundling corepack from 25 on.
COPY package.json ./
RUN npm install -g "$(node -p "require('./package.json').packageManager.split('+')[0]")"

# Only the web app and the packages it depends on, split so the install layer changes only when a
# manifest or the lockfile does. The turbo version is the root package.json's.
FROM base AS prune
COPY . .
RUN pnpm dlx "turbo@$(node -p "require('./package.json').devDependencies.turbo.replace(/^\\^/, '')")" prune @ws/web --docker

FROM base AS deps
COPY --from=prune /repo/out/json/ ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_AI_URL
ARG NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY
ARG NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_AI_URL=$NEXT_PUBLIC_AI_URL
ENV NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY=$NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY
ENV NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_TELEMETRY_DISABLED=1
# Next inlines these, and the few static pages that list Quran data (the home, /llms.txt, the
# Quran sitemap) read the database at build, so the build needs both and a reachable Supabase
# behind the URL. The Quran's own pages render per request. The check is a script so the log
# names the variables without echoing their values.
COPY apps/web/scripts/check-build-env.sh /tmp/check-build-env.sh
RUN sh /tmp/check-build-env.sh
COPY --from=prune /repo/out/full/ ./
# The shared compiler presets sit at the root, outside any workspace package prune would copy.
COPY tsconfig.base.json tsconfig.react.json ./
RUN pnpm --filter @ws/web build

FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS run
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
WORKDIR /app
# Makes the video a track's or a clip's link plays, when a messenger asks for it (`lib/previews.ts`).
# It also makes a verse's sound like the rest of its sura, where they are joined (`lib/quran/mp3-convert.ts`).
RUN apk add --no-cache ffmpeg
RUN addgroup -S ws && adduser -S ws -G ws
# The server writes its image and page cache under .next/cache at run time, so the files belong
# to the user it runs as.
COPY --from=build --chown=ws:ws /repo/apps/web/.next/standalone ./
COPY --from=build --chown=ws:ws /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=ws:ws /repo/apps/web/public ./apps/web/public
# The images folder is made here too: production keeps the resized pictures on a volume across
# deploys, and Docker fills a new volume from the folder beneath it, owner included, so without it
# the volume would belong to root and the server could not write there.
RUN mkdir -p apps/web/.next/cache/images && chown -R ws:ws apps/web/.next
USER ws
EXPOSE 3000
# Probed every two seconds while starting, so the proxy sends traffic within seconds of Next
# listening rather than after Docker's default thirty.
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --start-interval=2s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "apps/web/server.js"]
