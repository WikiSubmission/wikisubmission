# The notify worker (docs/Features/notifications.md) as a plain Deno image: always on, no port. It
# imports @ws/practices, @ws/site and @ws/tokens (the email's brand), which live outside packages/db, so unlike the other two images it is
# built from the repository's root, and keeps the repository's layout so deno.json's import map
# finds the package where it is in git.
#   docker build -f packages/db/notify.Dockerfile -t ws-notify .
# Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and for each platform it sends to, its keys:
# APNS_TEAM_ID, APNS_KEY_ID, APNS_PRIVATE_KEY, APNS_BUNDLE_ID for the iOS app, WEB_PUSH_PUBLIC_KEY,
# WEB_PUSH_PRIVATE_KEY, WEB_PUSH_SUBJECT for browsers, and AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
# AWS_REGION, NOTIFY_EMAIL_FROM for email through SES, whose links go to WEB_URL, and optionally
# SES_CONFIGURATION_SET, the set whose event destination reports bounces and complaints.
# NOTIFY_DRY_RUN=disposable logs instead of sending, on a queue it may use up; never in production.
# Every variable the worker reads must be in the --allow-env list below: scripts/check-functions-env.mjs
# fails the lint otherwise. The base is pinned as ai.Dockerfile's is.

FROM denoland/deno:2.9.10@sha256:1a0ab94dea00a082299e85063c19ffb821ab797f3c5f7539212a866bb1ebe34c
WORKDIR /repo/packages/db/supabase/functions
COPY --chown=deno:deno packages/db/supabase/functions/ .
COPY --chown=deno:deno packages/practices/src/ /repo/packages/practices/src/
COPY --chown=deno:deno packages/site/src/ /repo/packages/site/src/
COPY --chown=deno:deno packages/tokens/src/ /repo/packages/tokens/src/
COPY --chown=deno:deno packages/tokens/tokens.json /repo/packages/tokens/tokens.json
# The lockfile pins the worker's dependency graph; a build that would change it fails instead, and
# the run is --cached-only, so a start never fetches code the build did not.
RUN deno cache --frozen notify/run.ts && chown -R deno:deno "$DENO_DIR"
USER deno
# The process may read only the variables it uses and reach only Apple's and the browsers' push
# services, SES in its region, and the database, whose host comes from SUPABASE_URL at start.
CMD ["sh", "-c", "db=\"${SUPABASE_URL#*://}\"; exec deno run --frozen --cached-only --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,NOTIFY_DRY_RUN,APNS_TEAM_ID,APNS_KEY_ID,APNS_PRIVATE_KEY,APNS_BUNDLE_ID,FCM_PROJECT_ID,FCM_CLIENT_EMAIL,FCM_PRIVATE_KEY,WEB_PUSH_PUBLIC_KEY,WEB_PUSH_PRIVATE_KEY,WEB_PUSH_SUBJECT,AWS_ACCESS_KEY_ID,AWS_SECRET_ACCESS_KEY,AWS_REGION,NOTIFY_EMAIL_FROM,SES_CONFIGURATION_SET,WEB_URL --allow-net=\"email.${AWS_REGION:-eu-north-1}.amazonaws.com,api.push.apple.com,api.sandbox.push.apple.com,fcm.googleapis.com,oauth2.googleapis.com,updates.push.services.mozilla.com,web.push.apple.com,*.push.apple.com,*.notify.windows.com,${db%%/*}\" notify/run.ts"]
