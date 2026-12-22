# What's New

What a version of the app brought, written on the dashboard as an edition of a few features,
shown once after updating and kept in Notices. Update this file in the same change that makes it
stale.

## What it is

An edition belongs to one version of the app. It has a title (What's New where none is written)
and up to eight features, each a name, one line, an SF Symbol or a picture's address, and
optionally a page it opens. It is a draft until it is published.

It is not a notice (`docs/Features/notices.md`). A notice is a message for an audience over a span
of time: an outage, a required update, a word to one role. An edition has no audience, priority,
start or end; a build at or past its version sees it once.

| | In the app |
| --- | --- |
| After an update | The bell carries a red dot until Notices is opened |
| In Notices | After the notices, the five newest editions the build may see, set as What's New sets them (`WhatsNewSection`): each under its version, a row a feature with its symbol or picture, then All updates where there are more |
| All updates | At the foot of Notices where there are more than five: every edition by version, newest first. Settings carries no row of its own for it |
| A feature with a page | Its row in the list carries a chevron; a press opens that screen |

## Where it lives

- Database: `packages/db/supabase/migrations/20261124220000_whats_new.sql`, checked by
  `packages/db/scripts/sql/check-whats-new.sql`.
- Dashboard: `apps/web/app/dashboard/developer/whats-new/`, the section What's New under
  Operations (developers read, admins write). `layout.tsx` draws the editions (`edition-table.tsx`)
  with Add edition, which asks the version and the app; `[id]/page.tsx` is an edition's sheet;
  `[id]/feature-list.tsx` its features; `[id]/preview.tsx` the notice as the app lays it out;
  `actions.ts` every write.
- App: `apps/ios/WikiSubmission/Features/WhatsNew/WhatsNew.swift` holds the store
  (`WhatsNewStore`), the rules of what is new (`WhatsNew`), an edition's section
  (`WhatsNewSection`) and the list of every edition (`WhatsNewView`). `NoticesView`
  (`Features/Notices/Notices.swift`) lists the five newest after the notices; `RootView`'s bell
  carries the dot, and Settings' Notices row counts the edition with the notices;
  `WikiSubmissionApp` reads the editions.
- Android app: `apps/android/app/src/main/kotlin/org/wikisubmission/android/features/notices/Notices.kt`
  reads its own editions (`whats_new_for` with `android`) and lists them under Notices.

## How it works

**Writing one.** Add edition asks a version and the app it is for, the iPhone app or the Android
app, and makes a draft; each app numbers its own versions, so 1.1 on Android says nothing of iOS.
The list puts the latest first across both apps: a published edition by when it went out, a
draft by when it was begun. An Android edition's features
have no symbol, since Android draws its own mark beside each, so their dialog leaves the field out. On its sheet the version and title
change in place; Add a feature opens a dialog (name, line, symbol, picture, opens), a row opens the
same dialog to change or remove it, and the grips set the order. Published is a switch, closed to
an edition with no feature; a published edition keeps its last feature. Taking it back to a draft
removes it from readers on their next read.

**A symbol.** A feature names an SF Symbol, drawn in the accent beside its name in the list.
The dashboard cannot draw one (they are the system's, for Apple's platforms), so its preview names
it; the look is checked in the app, where a developer sees drafts under All updates in Notices,
marked as drafts. A name the phone's iOS does not have draws as the sparkle. A picture, where given
and loaded, stands in the symbol's place. The notice in Notices is words alone.

**What is new** (`WhatsNew.next`, tested in `WhatsNewTests`):

- Notices leads with the newest published edition with a feature, at or under the build's
  version (`WhatsNewStore.newest`), seen or not. The app asks `whats_new_for` with no version, so
  the later editions come too, and keeps them apart (`WhatsNewStore.later`): the dot, All updates and
  what is kept offline read only those at or under the build. A draft never stands there, for a
  developer either.
- Above them, where the App Store offers a version past the build (Apple's public lookup by the
  app's id, `AppConfig.appStoreID`), Notices sets the newest edition at or under the Store's
  version with Upgrade to this version beneath its features, to the app's page
  (`WhatsNewStore.upgrade`). An edition published before its version is out offers nothing. The
  section of the version the phone is on carries a green verified seal after its name.
- The bell's red dot stands while that edition is above the version last seen on the device
  (`WhatsNewStore.pending`): three versions skipped is one dot and one notice. The rest are in
  Notices.
- A new install is told nothing: the build it came with counts as seen, so its first dot is for
  its first update. An install from before the app kept this is told of the newest once.
- It counts as seen when Notices opens, or when All updates lists the editions. An edition edited
  after that is not new again.
- With no connection the read fails and nothing is lost: the dot comes after the next read that
  succeeds (at launch, on coming to the front, on a sign-in or sign-out).

## What it stores

- `whats_new_editions`: `platform` ('ios' or 'android', each app reading its own; 'web' is kept
  for the site), `version`,
  `title`, `published_at` (null is a draft). One edition to a version however it is written (4.5
  and 4.5.0), by a unique index over `version_parts(version)`.
- `whats_new_features`: `edition`, `position`, `title` (40), `body` (160, one line), `symbol`,
  `image_url` (https), `href` (a path on the site).
- Both are content tables (`CONTENT_TABLES`): edited in production, logged in `content_changes`,
  copied by `pnpm db sync`.
- Functions: `whats_new_for(p_platform, p_app_version)` for everyone;
  `save_whats_new_edition`, `set_whats_new_published`, `remove_whats_new_edition`,
  `save_whats_new_feature`, `remove_whats_new_feature`, `order_whats_new_features` for admins.
- Starting editions for versions 4.6 and 4.7, as drafts, are in
  `packages/db/scripts/fixtures/070_whats_new.sql`: loaded locally by `pnpm db load`, and taken
  by production with `pnpm db prod:run`. They are a first wording to edit on the dashboard.
- On the device: `ws.whatsNew.seen` (the version last shown) and `ws.whatsNew.editions` (the
  published editions as last read, for Notices offline).

## What it touches

- Notices: `version_parts` is theirs; the root raises a high notice before an edition.
- The router: a feature's page opens through `Router.open(path:)`, so it leads only where
  `Route(path:)` has a screen; a path with none draws no chevron.
- The dashboard's tools (`apps/web/lib/dashboard/tools.ts`), its record sheet, drag order and
  field dialog.

## Decisions

- 2026-12-14: The dashboard writes Android editions: Add edition asks which app, the list shows each
  edition's app, and an Android feature's dialog has no symbol.
- 2026-12-10: A feature's symbol draws in the accent again, as this document and a Settings
  row's glyph have it; the row had drawn it in the first ink, white on a dark phone.
- 2026-12-08: Settings' About no longer carries a What's New row. The editions are reached from
  Notices alone, under All updates.
