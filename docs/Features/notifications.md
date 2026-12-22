# Notifications

Reminders and notices sent to a person's phones, browsers and inbox, chosen per stream, from one
worker and one schema for iOS, Android and the web. A device is an iPhone (`apns`), an Android
phone (`fcm`) or a browser (`web`). Update this file in the same change that makes it stale.

## What it is

Notifications is a section of the dashboard's sidebar, after Profile
(`/dashboard/member/notifications`). Its settings are grouped by purpose, each group a small table
with an Email and a Push column: Practices (Prayer times and Fasting, each with its controls
beside its name and a line beneath naming the city they are timed for, with a way to change it),
Reminders (Daily verse) and General (Announcements and Contributions), then Pause all
notifications and a line that account and security emails always come. Then Devices: the devices
that take push, each with a Ping (a random verse or the next prayer) and a remove glyph. Push
switches stay closed until a device takes notifications; email needs only the account's address.
By email, Announcements and Contributions are on unless turned off; Prayer times, Fasting and the
Daily verse are off until turned on, the verse as one email each morning at seven on the city's
clock (UTC without a city).

The streams are one registry in the shared contract (`STREAMS`, with `EMAIL_STREAMS` for email):

| Key | What it says | When | Default | Timed for a city |
| --- | --- | --- | --- | --- |
| `prayer.dawn` to `prayer.night` | "Noon prayer coming up", "10m left (12:41 PM)"; at the time itself "Noon prayer begins", "Now (12:51 PM)" | The prayer's time less the lead | On | Yes |
| `sunrise` | "Sunrise coming up", "10m left (6:58 AM)"; at the time itself "Sunrise begins" | Sunrise less the lead | Off | Yes |
| `fasting.begin`, `fasting.break` | "Day 12 of 30: fast begins at dawn", "...: fast breaks at sunset" | Dawn less 30 minutes; sunset; each fast | On | Yes |
| `fasting.month`, `fasting.destiny` | "Fasting begins at dawn", "Night of Destiny begins at sunset" | The evening before; that sunset | On | Yes |
| `day.verse` | The day's theme as the title, its verse as the body; opens the Daily reading (`/quran/daily`) | After dawn, local | On | Uses the city's dawn, else the device's morning |
| `announcements` | What an admin writes, to an audience | When published | On | No |
| `account` | Contributions: a request's or a suggestion's answer, a manual grant given or taken back when its actor chooses to tell the member, and for deciders a request or a suggestion waiting (`notification_messages`) | As it happens | On | No |

A stream goes out only when the master switch (`notify.all`), its group's switch (prayer times and
fasting have one) and its own are all on.

- Lead: one lead time for the prayers (`PRAYER_LEADS`: 0, 5, 10, 15 or 30 minutes; 10 by default).
- Sound: one optional sound for every notification on the phones (`NOTIFICATION_SOUNDS`), kept as
  `notify.sound`, an account's in its preferences and a guest's in its device's settings. The
  planner stamps it on each delivery's payload, and the APNs body names the file the app bundles
  (`<id>.caf`, in `apps/ios/WikiSubmission/Resources/Sounds`). Android plays it through the
  channel the app made for it (`Channels` in `Messages.kt`, the files in
  `apps/android/app/src/main/res/raw`), so its own choice decides, not the payload. Anything else
  is the system's sound; a browser plays its own.
- Words: a timed notification says what is coming as the title and "10m left (5:33 AM)" as the
  body. Titles and bodies are `TEMPLATES` in the contract; an admin may set either on the
  Developer dashboard, kept in `notification_templates` over the default. Each stream names the
  fields it fills (`TEMPLATE_FIELDS`). Every field is filled as a delivery is planned but
  `{countdown}`, which `fillCountdown` writes as it is sent from the event the payload carries
  (`at`), so a late send still tells the truth. Once the event is due, a countdown's body is its
  If due instead (`Now ({time})` by default), and a prayer's or sunrise's title is its Title if due
  ("Noon prayer begins"), since "coming up" is wrong by then. That covers a lead of none and a
  send that runs late. The noon prayer's title, either one, is led by its Friday greeting
  ("Happy Friday!") when the prayer falls on a Friday at the person's city. An admin edits all of
  these; a part left empty is the default, so the greeting can be reworded but not removed. The
  worker reads the templates each minute and plans every device again when one changes. The clock is 12 or 24
  hour as the device reports. Copy follows `docs/Rules/voice.md`.

## Where it lives

- `packages/db/supabase/functions/_shared/contract/notifications.ts`: the streams, their defaults,
  windows, leads and groups, the templates, the payload and the registration every platform
  sends. `packages/db/supabase/functions/_shared/contract/email.ts`: the email template.
- `packages/db/supabase/migrations/20261012100000_notifications.sql` began the tables and
  functions; `packages/db/scripts/sql/check-notifications.sql` holds their rules.
- `packages/db/supabase/functions/notify/`: the worker. `plan.ts` (what a device is sent, pure),
  `worker.ts` (the passes and what an outcome does), `mail.ts` and `ses.ts` (email),
  `janitor.ts` (the hourly prune), `webpush.ts`, `apns.ts`, `send.ts` (one sender interface),
  `run.ts` (the loop), tests beside each. `packages/db/notify.Dockerfile` builds it, and
  `pnpm db notify:serve` runs it locally (a dry run unless `NOTIFY_SEND=1`).
- `apps/web/public/sw.js`: the service worker, which shows a push and opens its path.
- `apps/web/lib/notifications/`: the server actions, the browser's subscription
  (`use-this-browser.ts`) and guest registration (`guest.ts`, `register.ts`).
  `apps/web/app/auth/signout/route.ts` forgets this browser's device.
- `apps/web/app/dashboard/member/notifications/`: the member's section
  (`notification-settings.tsx`, `notifications.tsx`).
- `apps/web/app/dashboard/developer/notifications/`: the Developer dashboard's section
  (`docs/Features/dashboard.md`).
- `apps/web/app/email/`: the email preferences page, the unsubscribe routes and the pin drawn
  for an email.
- `apps/ios/WikiSubmission/Features/Notifications/`: the app's side (`docs/Features/ios-app.md`).
- `pnpm notify:keys` makes the browsers' VAPID key pair.

## How it works

### The Daily verse

The Daily verse is the verse of the day's Daily reading (`quran_days`,
`docs/Features/daily-reading.md`), the same for everyone, written a few days ahead by the ai
service's writer `today`. The notification sends the day's theme as its title and its verse, by
key. The record also keeps a heading and a reminder, which no notification sends. The worker
reads yesterday to two days on once a minute. A day not yet written sends no verse. A developer
reads and replaces a day before it goes out (`save_quran_day`), and a day a developer edited is
never written over; every device is planned again within a minute. `/health/jobs` names the first
date from today (UTC) whose Daily reading is not ready.

### Devices and platforms

One endpoint table for every channel:

- iOS: an APNs token, with the environment the app states when it registers.
- The web: a Web Push subscription, accepted only on the known push services' hosts
  (`isWebPushEndpoint`).
- Email: the account's address, through Amazon SES (`notify/ses.ts`, signed with Signature
  Version 4 through WebCrypto, no SDK).
- Android: an FCM registration token, sent through Firebase Cloud Messaging's HTTP v1 API
  (`notify/fcm.ts`) with an access token a service account's key signs for (`FCM_PROJECT_ID`,
  `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`). Every message is data alone at high priority, and the app
  draws it on its group's channel (`apps/android/app/src/main/kotlin/org/wikisubmission/android/features/notifications/Messages.kt`). The app
  carries the project's public identifiers (`ANDROID_FCM_APP_ID`, `ANDROID_FCM_API_KEY`,
  `ANDROID_FCM_SENDER_ID`) and makes no device without them. `UNREGISTERED` lets the device go;
  `SENDER_ID_MISMATCH` is ours, as APNs' `DeviceTokenNotForTopic` is.

Every platform sits behind one sender interface (`send.ts`). Each email's row keeps the
subject, heading and words it went with, the day's verse ahead of them, so the dashboard's log
reads it as it was sent.

**Staying in sync.** The app is the source of the device's state and reports it whenever it
changes, through one call, `register_notification_device`: on launch, on the system's permission
changing, on the token rotating, and on the app's own locale or version changing. The city is the
account's, changed on any device or by the app's location updates through `set_practice_place`;
saving it marks the owner's pending prayer and fasting deliveries stale, and the worker replans
them on its next pass. Preferences change the same way through `set_preference`. A plan is worked
out over today and tomorrow, but only its next hour becomes deliveries, and every device is
planned again each quarter hour, so the queue holds only what is near.

**Opting out.** At four levels, each honored on the next pass: a stream's switch (the account's
choice, every device), a device's own mute (one device), removing the device, and the system's
permission (the app reports it; a browser's revoked subscription or an invalid token disables the
endpoint when a send finds it). A guest turns streams off with its own secret. Each email's foot
links Manage emails and carries one-click unsubscribe headers (What it stores, below).

### Guests and accounts

Reminders work without an account, on iOS and the web. A guest device proves itself with a random
secret it keeps (Keychain, IndexedDB); only its hash is stored. A guest that wants prayer,
fasting or the day's streams sends its city with its settings. Signing in links the device: its
settings move to an account that has none, and its city is dropped for the account's. Preferences
are per account, one set for every device. On signing out, a web device is removed; an iOS device
is kept as a guest with every stream off, so the app can offer to keep prayer reminders signed
out.

The browser keeps the id of the account its device was made for beside the handle
(`ws.notify.device`), and a handle held for another account is never reported as the account now
signed in: the site answers it as `foreign`, and the browser removes it by its secret, forgets it
and drops its subscription, so the next account on the browser starts from off.

An account registering the device unmutes it, as does a guest turning a switch in the app, which
sends `enabled` with its choices; the dashboard's "Muted on the device" is for a device no one
has turned back on. An admin's mute of an account's device holds until that app next registers;
to stop one for good, remove it.

A guest registers through the site, never the database directly: the browser's action
(`registerBrowser`) and the app's `POST /api/notifications/devices` read the device
(`apps/web/lib/notifications/guest.ts`), hold each caller (`callerKey`, an address or an IPv6 /64)
to 30 registrations an hour, and call `register_notification_device` as `guest_registrar`, a role
that may execute that function and nothing else (`apps/web/lib/notifications/register.ts`, with
`GUEST_REGISTRAR_KEY` on the web service); the web never holds the service role, and anon cannot
execute the function. The global cap on new guest devices (300 an hour,
`notification_guest_admission`) is the backstop for a caller who rotates addresses. An account
registers its own devices directly, and a guest manages its device with its secret through
`set_notification_device`, `remove_notification_device` and `send_test_notification`. A device
holds no personal data, and nothing is sent to a device that has not turned a stream on.

### The worker

`notify` is one always-on Deno program with no HTTP listener: a loop, not a server. Every second
it sends what is due, so a test goes out at once; every minute it plans the devices whose inputs
changed; every hour it prunes. A sender is built only from the keys that are set, so the worker
runs before every platform is configured.

- Plan: for each enabled endpoint, its owner's settings and city, work out today and tomorrow with
  `@ws/practices` (`prayerSchedule`, `fastingMonth`), the month of fasting worked out once a pass
  per place and local date (`fastingMemo`), and read the day's records. A device, or an email
  reader, whose city cannot be worked out (a zone `Intl` refuses) is an error of the pass for that
  one alone. Deliveries are upserted by a stable key per device (`prayer.noon:2026-10-12`), only
  those due within the hour (`PLAN_HORIZON_MINUTES`); every device is planned again each quarter
  hour (`PLAN_EVERY_MINUTES`). A pending row whose time changed is moved; one whose stream went
  off or whose city went is cancelled, and comes back when a later plan has it again; a sent row
  is never touched. A personal message (`notification_messages`) is planned to its person's
  devices while fresh (`MESSAGE_FRESH_HOURS`) and emailed once.
- Deliver: claim due rows with `for update skip locked`, so a second instance during a deploy
  never doubles a send. A pass claims 50, sends them ten at a time and claims again until a claim
  returns nothing, ending between batches after 20 seconds to record its tally; a batch older
  than five minutes sends no more, since its claim is taken back at ten. A delivery is at least
  once and never lost. A finish (`finish_notification_delivery`) applies only to a row being sent
  under the claim that holds it. `job_health()` tells `/health/jobs` since when the oldest due
  delivery has waited and how many were missed today.
- Senders: APNs over HTTP/2 with a cached ES256 token, `apns-collapse-id` from the key,
  time-sensitive for prayer and fasting (never critical, which needs Apple's approval). Web Push
  with VAPID and aes128gcm through WebCrypto, its `topic` a hash of the key, so two keys alike at
  the start never replace each other. SES for email, under `SES_CONFIGURATION_SET` when it is set.
- Outcomes: retryable errors (429, 5xx, timeouts) back off inside the stream's window, then the
  row is missed. A token the platform calls invalid disables its endpoint and clears its address
  and keys, and cancels what else waits for it only once the database confirms the device let
  go; a write that fails leaves the device and its deliveries as they were. A configuration error on our side (a topic not allowed, a bad key, 403) stops sending
  loudly and deletes nothing. APNs' `DeviceTokenNotForTopic` is one of ours: it means
  `APNS_BUNDLE_ID` is wrong, and read as a gone device it would wipe every iPhone's registration
  in one pass.
- Every database call ends within 30 seconds, retries included, so a half-open connection fails
  the pass instead of hanging the worker.
- Each pass that did something, or failed, writes to `notification_runs`, and each minute the
  worker says it is alive in `notification_worker` (when it started, which platforms it can send
  to, `email` among them once SES is set, whether it only logs). The Developer dashboard reads both and calls the worker Stopped when
  it has not been seen for three minutes. A stream with no producer (`unfinished` in the registry)
  is not offered. Deliveries older than 30 days are pruned; a device unseen for 180 days is
  removed.
- The worker imports `@ws/practices`, which lives outside `packages/db`, so it is built from the
  repository root with the package mapped in its `deno.json`. Copying the calculation would split
  the one source of the times.

**Time.** Every instant comes from `@ws/practices` for a civil date in the city's zone, walking
dates with `dateAt` and `addCalendarDays`, never by adding 24 hours. "After dawn" is dawn plus 30
minutes (`DAY_AFTER_DAWN`), or sunrise plus it where no dawn is worked out, or noon in a polar day
or night, when neither is; a fixed local time in a spring-forward gap moves to the first valid
minute; a polar null prayer is skipped, never guessed. `docs/Features/practices.md` has the
calculation. `CALCULATION_VERSION` is part of the plan's version, so a rule change replans.

### Tests

- `send_test_notification(endpoint, stream)`: the owner's own device only. It builds the real
  payload and queues it due now under its own key (`test:<stream>:<id>`) and its own collapse id,
  so it never stands in for, or is merged with, the real delivery. `TESTS` in the contract names
  what a Ping offers.
- Limits: `TESTS_PER_HOUR` per account and one a minute per device, refused past them with the
  time to wait. Tests count in the runs but never in what a stream has sent.
- The Developer dashboard sends no tests. No one can send a test to another person's device.
- The planner and senders are tested without the network: daylight saving in New York and Sydney,
  the date line, polar days, a city changed while a row is pending, a token invalidated mid-run, a
  zone the runtime refuses between two good devices, two workers claiming at once, a refused SES
  send, and a worker that died between an email's row and its send.

### Links

A notification opens a path on the site (`/practices/prayer-times`, `/quran/2?verse=255`),
carried as `path` in the payload. The web's service worker opens it; the iOS app's notification
delegate reads it and the router opens the app's own screen where it has one (`Route(path:)`) and
the site in the browser otherwise. In the app, a tapped announcement opens in full in a sheet
(`NotificationSheet`): its title, its words, and its call to action as the button that leads, from
the payload's `action` and `path` (`Router.follow(action:)`). A link to the site from elsewhere
opens the app as a universal link, from the site's host, which serves the
apple-app-site-association file for the paths in `packages/site/src/app-links.json`. The old
wikisubmission:// scheme is not used.

## What it stores

All runtime data unless marked content; nothing is seeded by a migration.

- `notification_devices`: id, user_id (null for a guest), kind (`apns` or `web`), address,
  keys, environment, label, app_version, locale, secret_hash, guest settings and city, enabled,
  created_at, seen_at, disabled_at and why. Unique by kind and address. A member reads their own
  rows without the address or keys; a developer reads every row with the same columns, never the
  address, keys or city; no client writes directly. An account holds at most 20 devices, and a
  city's zone is `UTC` or an Area/Location name. An admin turns any device off
  (`admin_set_notification_device`, which cancels what waits for it) or forgets it
  (`admin_remove_notification_device`). A device's `app_version` is the worker's, for the devices
  it plans; the version an account reports about itself is in the account's metadata
  (`docs/Features/accounts.md`).
- `notification_deliveries`: device_id, stream, key, due_at, expires_at, payload, test, status
  (pending, sending, sent, missed, failed, cancelled), attempts, next attempt, last error. Unique
  by device and key. Written by the worker alone; developers read them.
- `notification_runs` and `notification_worker`: the passes and the worker's one heartbeat row,
  read by developers.
- `notification_messages`: a message for one person on the `account` stream, written by the
  database as something concerns them (`docs/Features/dashboard.md`, Permissions). A decider's
  push says what a request covers and never who asked or their note.
- `notification_templates`: content, a stream's title, body, Title if due, If due or Friday
  greeting over the code's default,
  logged in `content_changes` and copied by `pnpm db sync`. Developers read it; an admin writes it
  through `save_notification_template`; a part left empty is the default.
- `notification_announcements`: content, the Announcements stream, built of its channels: the
  notification (`by_push`; a title of 60 at most, a message of 1,000, and the link a tap opens
  with its button's words) and the email (`by_email`; its own subject and heading of 80 at most,
  a letter of 3,000, and its own link and button), one at least; its audience, which may name the
  iPhone app's versions (`versionWithin` in the contract; an email cannot go with versions); when
  it was published and withdrawn. Logged in `content_changes` and copied by `pnpm db sync`.
  Developers read it; an admin publishes (`publish_notification_announcement`) and withdraws
  (`withdraw_notification_announcement`, which cancels what has not gone). The worker plans each
  one published in the last six hours for every device with Announcements on, and emails it once,
  within a day of publishing, to every member with the Announcements email on (`email.announcements`) and an address.
- `notification_emails`: one row an email, written before the send, so a restarted
  worker never sends the same email twice; a row left `sending` is marked failed after ten
  minutes. A throttled send gives its row back for the next pass. A failed row keeps SES's status
  and error type, never its message, which can quote the address. The unsubscribe token is kept
  only by its hash. Pruned after 180 days, so a link works for half a year; developers read it
  without the hash.
- `quran_days`: the day's record (`docs/Features/daily-reading.md`).
- RPCs: `register_notification_device`, `set_notification_device` (a device's own state, a
  guest's by its secret), `remove_notification_device`, `send_test_notification`; worker-only
  plan, claim and finish functions. Every parameter takes `p_`. An account keeps at most 100
  preferences, each `notify.*` or `email.*`.

Emails share the brand's template (`contract/email.ts`), with a plain text part; the composer
previews an announcement's email through the same template. Each email's foot links Manage
emails, a page of every kind of email as a switch with no sign-in (`/email/preferences`,
`email_choices`, `set_email_choice`), and names the address it was sent to. The one-click
`List-Unsubscribe` headers (RFC 8058) turn off the kind of email they came in alone
(`/email/unsubscribe/one-click`, `unsubscribe_email`); the same address opened in a browser
changes nothing and leads to the switches. A prayer's or a fast's email keeps one subject
(`EMAIL_SUBJECTS`) so a client threads them, and names the city the time is for after a pin
(`apps/web/app/email/location.png/route.tsx`, drawn as a picture since mail clients draw no SVG).

What leaves the device: a push token or subscription, the app version, a coarse label (the
phone's model, as iPhone or Pixel 8, never the name its owner gave it) and the locale; for a guest with reminders, its city. Payloads carry a prayer name and a time or the day's
words, never a person's name or city, since a push passes through Apple, Google or the browser's
maker. The privacy policy says the same.

## What it touches

Accounts and the member dashboard, `preferences`, `practice_places` and `@ws/practices`, the
Daily reading (`quran_days`), the Developer dashboard, the `notify` service and its variables, the CSP (`worker-src`), the privacy policy and the iOS app
(`apps/ios`). The streams' keys and defaults are generated for Swift by the tokens build, so a
renamed key fails the app's build.

The old push service still runs for the old app's phones, and a phone that updates keeps its APNs
token, so the old service asks `apns_addresses_known` (anon, the tokens in, the registered ones
out) before each of its queues runs and retires on its side every token a device here carries, or
both would send the same prayer. It goes with the old app.

## Decisions

- 2026-12-22: A prayer reminder sent at the prayer's time says the prayer begins, and the Friday
  noon reminder opens with "Happy Friday!", the one exclamation mark in product copy, asked for in
  those words. Both are template parts an admin edits, not strings in the worker.
- 2026-12-19: The Android app labels its device by the phone's model, where it had sent Android
  for every phone, and the dashboard numbers an account's devices that share a label (Android 1,
  Android 2) and names the platform once. Two phones on one account had read in a member's
  delivery history as one message sent twice.
- 2026-12-16: Both apps read again whether the system allows notifications as they come to the
  front, and register the phone when it newly does. Someone who said Not now on this phone is not
  asked again at a later sign-in.
- 2026-12-14: The planning pass finds each owner's messages once and hashes what every device
  shares (the day's words, the titles, the announcements) once, where it had read every message
  for every device and hashed the shared words per device: measured on synthetic devices, 662 ms
  a pass at 20,000 devices became 316 ms, and 4.6 s at 100,000 became 1.4 s. The plan's hash
  changed with it, so every device is planned once more at the deploy. Spreading the quarter-hour
  replans and paging the pass wait for measurements of queue lag on a real fleet.
- 2026-12-14: The worker reports each loop (plan, deliver, mail, prune) with its last start,
  success and failure in its heartbeat row (`loops`), and the health check judges each: a planner
  without a good plan for 15 minutes is degraded and for an hour is down, sending that fails for 5
  minutes and email that fails are named. Failed passes counted across every loop had let a
  working sender hide a failing planner. `job_health` gives the loops' times and never a failure's
  words, since anyone may read it.
- 2026-12-14: A queued notification is the owner's it was planned for. Each delivery names the
  device's `owned_since` it was planned from; a plan read before the device changed hands is
  refused, a change of hands cancels what was waiting and forgets the plan, and the worker checks
  again as it sends. The plan's hash now carries the owner, their role and the ownership, so a
  sign-in or a role changed plans the device at once.
- 2026-12-14: The worker's dry run runs only as `NOTIFY_DRY_RUN=disposable`, the local stack's
  (`pnpm db notify:serve`), and any other value stops it at start: a dry run marks every delivery
  sent, so on a real queue it would retire work. The health check reads a worker that is logging
  as down, since its heartbeat is as fresh as one that sends.
None yet.
