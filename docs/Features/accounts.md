# Accounts and the dashboard

Who a signed-in person is to the site, what each role opens, and the dashboard where the
people who run the site see and do things.

## What it is

Reading needs no account. Anyone may sign in with Apple or Google; a signed-in member's AI
allowance is larger, and a role opens the dashboard's tools. Sign-in is Supabase Auth with Apple
and Google as the only providers, and a passkey added to an account that one of them made. Auth
joins the two providers into one account on its own only when their emails match; nothing on the
site or in the app links another provider. Each account has one profile row and one role from an
ordered set. The dashboard at `/dashboard` shows each person the tools their role opens
(`docs/Features/dashboard.md`).

## Where it lives

- Schema: `packages/db/supabase/migrations/20261011233000_baseline.sql` and the migrations after
  it. The `app_role` enum, the `profiles` table, `role_rank`, `viewer_role`, `has_role(minimum)`,
  the trigger that makes a profile when Auth makes a user, and `set_role(email, role)` for the
  operator.
- Roles in code: `packages/db/src/roles.ts`. `ROLES` in rank order, `Role`, `isRole` and
  `atLeast(role, minimum)`. What each role opens is the dashboard's registry
  (`apps/web/lib/dashboard/tools.ts`), which names each tool's least role; the bar and the gates
  read that one value.
- Web plumbing: `apps/web/lib/auth/`. `server.ts` has `authClient()` (a Supabase client acting as
  the signed-in person), `getViewer()` (cached per request) and `requireViewer(minimum, next)`.
  `client.ts` has `browserAuth()`, `viewer.tsx` has the provider and `useViewer()`, `origin.ts`
  reads the forwarded host, and `next.ts` makes the welcome's address (`WELCOME_PATH`,
  `welcomeHref(next, step)`). `apps/web/proxy.ts` refreshes the session cookie on requests that
  carry one and passes every request's own address on as `x-ws-path`. It skips static files, the
  link cards (`/og`), the health check (`/health`) and the document figures (`/quran/figures/`).
- Routes: `/signin`, `/signin/welcome` (its words are `apps/web/content/welcome.ts`),
  `/auth/callback` (the provider's return, a code or a token hash), `POST /auth/signout`,
  `GET /auth/me` (the viewer for client components), `/api/account/delete` (the app's deletion).
- Dashboard: `apps/web/app/dashboard/`. See `docs/Features/dashboard.md`.

## How it works

- Roles are ordered and each holds every right of the ones before it, so every check is "at
  least this role": `has_role` in SQL, `atLeast` in TypeScript. A server component reads
  `getViewer()` and a client component `useViewer()`; there is no gate component. Adding a role
  is adding it to the enum in rank position (`ROLES` reads the generated types) and to the app's
  `Profile.Role`, which `packages/db/src/roles.test.mjs` holds to the enum. Removing one is a
  rebuild of the type.
- A stranger loading a dashboard page is sent to `/signin?next=` by the dashboard's layout,
  before any page's gate runs, and returns to the address they asked for: a layout cannot read
  its URL, so `requireViewer` defaults `next` to the `x-ws-path` the proxy forwards, and to the
  dashboard's door when there is none. A signed-in person below a section's role sees it as not
  found.
- The viewer is read from cookies. A server component that reads it becomes dynamic, so the root
  layout does not: the navbar and hooks fetch `/auth/me` after mount, and the Quran pages stay
  static. Dashboard pages read it directly.
- The navbar's account menu offers Sign in to guests and personal pages to members.
  It also links to the dashboard overview for members with work sections.
  Once the account has a picture the glyph becomes it. Its label names the viewer by
  `profileName` (`apps/web/lib/dashboard/profiles.ts`), which `getViewer` applies.
- Profiles: the trigger copies the provider's name, picture and the email into `profiles` at
  the lowest role, the name trimmed and cut at 60, and the picture only as an `https:` address
  with a host. The picture follows the provider after sign-up too: `provider_picture` reads the
  account's metadata, then its identities by last sign-in, and triggers apply it, Google's asked
  at 256 pixels. Members read their own row; developers read every row.
- No one updates `profiles` directly: `authenticated` holds no update grant on it and there is
  no update policy, so every change of a role, name, bio or community goes through `set_member`,
  which runs as the owner and checks the caller, and a role offered on a sheet stops at the
  viewer's own. The database refuses an admin changing their own role and the demotion of the
  last admin (`keep_an_admin`, under an advisory lock), and keeps the email in step with the
  account (`handle_user_email`). Every role change is recorded in `role_changes` by a trigger,
  readable by admins; a member's sheet lists the latest twenty. The policies that ask a role
  apply to `authenticated` alone and ask `has_role` once per statement.
- The first admin: someone signs in, then the operator runs `pnpm db prod:role <email> admin`. After that, the Members page.
- A dashboard tool's server actions call `requireViewer` with the tool's role first.
  `/revalidate`, which `pnpm db prod:revalidate` calls, marks every cached content read stale
  with `refreshCaches` (`apps/web/lib/cache.ts`) and answers `{"revalidated":true}`.
- Redirects after sign-in and sign-out are built from the forwarded host, never the request URL,
  because behind the host's proxy the request URL names the container.
- Local development: Apple and Google are on in `config.toml` with ids from the repository
  `.env`, which `pnpm db start` reads at start (plain `supabase start` does not read the file).
  Google works locally; Apple cannot return to a local address and answers 403. To try the
  dashboard without a provider, make a user with the Auth admin API and open a generated link;
  `/auth/callback` accepts the token hash the link carries:

  ```bash
  KEY=$(pnpm db status -o env | grep ^SERVICE_ROLE_KEY | cut -d= -f2 | tr -d '"')
  curl -s -X POST http://127.0.0.1:54321/auth/v1/admin/users -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
    -H 'content-type: application/json' -d '{"email":"you@example.com","email_confirm":true}'
  curl -s -X POST http://127.0.0.1:54321/auth/v1/admin/generate_link -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
    -H 'content-type: application/json' -d '{"type":"magiclink","email":"you@example.com"}'
  # open http://localhost:3000/auth/callback?token_hash=<hashed_token>&type=magiclink&next=/dashboard
  ```

## Sign-in

Sign-in is one card: the mark, the title, one line, the ways in, and the policy links. The ways
in are Apple and Google, each a large button, and, where the browser can use one, a passkey: a
text button in the caption beneath them, since an account starts with one of the two. It runs
the browser's own prompt on the page. Backing out of that prompt, which is also what a browser with no passkey
for the site reports, says that a passkey is added in Settings after signing in with Apple or
Google. The card carries no explainer about what an account stores.

Every sign-in lands on the welcome (`/signin/welcome?next=`) on its way to `next`, as the app's
onboarding asks: an account that has not given its religion is asked for it; a Submitter then
chooses their community (`?step=community`, with the chooser the Communities page draws). Each
step has Not now, and the next sign-in asks again while the religion is not given. An account
that has given one goes straight on to `next`.

In the app, Settings' Account shows who is signed in with their name, religion and community,
Signed in with, Since, and Passkeys: each with its name, when it was added and last used, a
swipe to remove one, and Add a passkey, which runs the system's own ceremony through the
Supabase SDK for `wikisubmission.org`. Adding one has not yet been proved on a device.

The Android app signs in with Apple and Google through Auth's web flow in a Custom Tab, returning
to the same `org.wikisubmission://auth-callback` as the iOS app's Google sign-in, and shows the
name, the address, the role, the religion and a Submitter's community, each changed from Settings
as in the iOS app, and asks the religion and community after a sign-in as the iOS app does for a
sign-in from Settings; the first launch's onboarding and passkeys are not there
(`docs/Features/android-app.md`).

## What it stores

- `profiles`: id (the Auth user), email, display_name, avatar_url, role, created_at, updated_at,
  providers (the sign-in providers Auth has linked, kept in step by `handle_user_providers`),
  bio, community_id, religion, religion_given_at, avatar_path and avatar_style, with an index on
  (created_at, id) for the members directory's pages and one on community_id.
- `preferences`: a person's settings, one row each, keyed by the account and the setting's name
  (`email.announcements`), the value as JSON. The code keeps the list and each default
  (`apps/web/lib/preferences.ts`), so a missing row leaves the default in force. A member reads
  their own rows and writes them only through `set_preference`.
- `role_changes`: every change of a role, whose, from what to what, by whom (the account, the
  name a direct session set in `ws.actor`, and the database role) and when.
- The account's own metadata (`raw_user_meta_data`) holds `app`, the version each platform's app
  last reported (`{"ios": "4.5"}`), written by the app through Auth's own update. The members
  directory reads it (`app_versions_of`); a person can write it, so it is never trusted for
  access.

Sessions live in Auth's own schema and in cookies.

## Deleting an account

A person deletes their own account from Delete account, the last row of Settings on the site
(`apps/web/app/dashboard/member/settings/account-end.tsx`), or beneath Reset in the app's
Settings. Both ask first, then call `delete_account`, which removes the Auth user. The profile,
settings, bookmarks, chats, favorites, devices, city and AI usage follow through their foreign
keys, and the role changes made to them are deleted with it. The logs of what they did to others
and to content (`role_changes`, `content_changes`) keep each row but set its actor to null. The
last admin is refused. The site then signs the browser out; the app signs out and clears the
phone as Reset does. `pnpm db check delete-account` holds it. The site removes the person's
folder of the `avatars` bucket once the deletion succeeds, with the session's own token
(`apps/web/lib/auth/delete-account.ts`); the site holds no service key. A failure there is
logged and never undoes the deletion.

The app deletes through the site's `/api/account/delete` with its access token. When the account
signs in with Apple, the app first asks Apple for an authorization code, and once the account is
gone the site trades the code for a refresh token and revokes it
(`apps/web/lib/auth/apple.ts`), as Apple asks of an app that deletes accounts. That takes the
Sign in with Apple key on the web service. The deletion comes
first and never waits on Apple. The revoke is tried three times on a network failure or a 5xx; a
refused code is final, and a key that cannot sign is `failed`. The route answers 200 with
`{ "apple" }`: `revoked`, `none` (no code), `refused`, `failed` or `unconfigured`. Its body is a
JSON object, `{}` without a code; anything else is a 400 that deletes nothing. Every outcome but `revoked` and `none` is logged as
`apple revoke failed`, with no code or token in it; the link then stays the person's to remove
in their Apple ID's settings, as it does for an account deleted on the site.

## Pictures

Every surface shows one picture for a person: the one they chose, else their sign-in provider's,
else the monogram (the first letter of their name on the tile tone their name picks).
`avatarSrc` in `apps/web/lib/avatars/index.ts` resolves it, and every read that shows a person
selects `avatar_path` beside `avatar_url`. The iOS app keeps the same order
(`docs/Features/ios-app.md`).

- Storage: the public `avatars` bucket, 1 MB a file, PNG, JPEG or WebP. A file is
  `<account id>/<name>.<png|jpg|webp>`, its name new on every upload so no cache keeps the one
  before. A signed-in person reads, adds, replaces and removes files in their own folder alone.
- The profile: `avatar_url` stays the provider's; `avatar_path` names the chosen file, or null;
  `avatar_style` holds the editor's settings for a picture made in it, `{"tone", "letters"}`, so
  the editor reopens on them, or null for a photo. Nothing is drawn from the style.
- Writes: `set_avatar(path, style)` takes a file in the caller's own folder that exists and
  answers the path it replaced, which the client then removes; `clear_avatar()` takes the chosen
  picture away and answers its path. `pnpm db check avatars` holds them and the bucket's
  policies.
- The web's editor: Change picture on the Profile overview
  (`apps/web/app/dashboard/member/profile/avatar-editor.tsx`). A photo (PNG, JPEG, WebP, or HEIC
  where the browser reads it, up to 10 MB) is adjusted in
  `apps/web/app/dashboard/member/profile/photo-adjust.tsx`: dragged, pinched or zoomed inside a
  circle, by pointer or keyboard, up to four times, the crop never leaving the photo
  (`clampCrop` and `cropRect`). Use photo draws the square again at 512, which leaves its camera
  data behind, and sends it as a JPEG at 0.85. Or the person makes one: a tile tone with their
  letters, First or First and last, sent as a 512 PNG. Save sends the file, then `set_avatar`,
  then removes the one it replaced; Remove asks first, then `clear_avatar`.

## Signed-in smoke probes

`pnpm smoke` (`scripts/smoke.sh`, in CI after the build) ends signed in, on the local stack only:
it refuses unless `supabase status` names 127.0.0.1 or localhost and the build reads that same
address. `scripts/smoke-session.mjs` makes a throwaway account per role with the Auth admin API,
signs it in through a generated magic link, and has `@supabase/ssr` write the cookies as the
site's clients do; the role is set in SQL. Every account is named for the run and deleted at its
end.

- Sign-in: Settings opens for a member and names them, `/auth/me` knows them, and a stranger is
  sent to sign in and back.
- Roles, from `ROLES` and the registry: a member is refused every staff tool, and each role with
  tools of its own opens the first while the role beneath is refused there. No tool opens at
  admin alone, so an admin is proved by a tool's `changes`: Notices offers an admin the add
  control and a developer not. A refusal answers 200, not 404: the dashboard's loading boundary
  has begun the stream when a gate calls `notFound`, so the probe reads Next's not-found marker
  in the page.
- Renewal: a session whose access token has run out, its refresh token still good, renders
  Settings, and the response sets a new session.
- Deletion: `/api/account/delete` with the access token and no body answers 400 and deletes
  nothing; with the object the app sends it answers 200, then 401, and Auth has no such user.

No edit is probed: every dashboard edit is a server action, which only the browser can call by
its action id.

## Accounts from the old stack

The old website signed people in with Google, Apple, Discord or an emailed code and kept their
bookmarks, notes and collections in its own database. (The old iOS app kept everything on the
phone; `LegacyMigration` moves that, `docs/Features/ios-app.md`.) Each old account is staged
once in `legacy_accounts`, in this stack's shape, and claimed when its person signs in here,
with no client code: a trigger on `auth.users` (`on_auth_user_legacy`) calls
`claim_legacy_accounts`.

- A row is theirs by the same email once Auth has confirmed it, or by a Google or Apple identity
  with the old site's `sub`. Discord and emailed-code accounts match by email alone.
- Its bookmarks merge into theirs: a note kept stands, tags join, the earliest date holds, and
  one the table refuses or past 5,000 stays behind. No role comes across.
- A claimed row keeps no bookmarks but stays, marked with whose it became, so loading the export
  again brings nothing back; it goes with their account. A claim that fails is a warning in the
  log and never stops a sign-in; the next one tries again.
- The rows come from `packages/db/scripts/legacy/ws-backend-export.sql`, run read-only against
  the old database and loaded with `pnpm db prod:run`. Its output holds emails and notes, so it
  stays out of git. `packages/db/scripts/sql/check-legacy-accounts.sql` proves the claim.

## What it touches

The navbar (account glyph), the root layout (viewer provider), `packages/site` (`site.signIn`,
`site.dashboard`), the local Auth config, the hosting and environment runbooks.

## Decisions

- 2026-12-27: the passkey on the sign-in card went from a third large button to a text button
  beneath Apple and Google, at the owner's word that it should be quieter.
