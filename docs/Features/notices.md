# Notices

Short messages the site and the app show while they hold, each with one id on every platform,
written, shown and hidden from the Developer dashboard. Update this file in the same change that makes it
stale.

## What it is

A notice is a title, a body in a little Markdown, an optional call to action, a priority, and an
audience. Its priority decides where it stands, and each priority also does what those below it do:

| Priority | On the site | In the app |
| --- | --- | --- |
| Low | Listed under Notices on the profile | Listed under Notices in Settings, counted on its row until seen |
| Normal | A card at the head of the profile | A card at the head of Settings, above the account |
| High | The strip on the band atop every page | Rises once in a sheet over the app, then a card at the head of Settings, as normal |

A strip or a card that may be closed has a close glyph; closing it hides it for that reader on
that browser or phone, by id, and it stays listed under Notices. A notice that may not be closed
stays until it ends or is hidden. A card's title stands on one line, the close glyph at its
trailing end; how long it has shown ("now", "5m ago", "2h ago", "3d ago", then the day) stands at
the trailing end of the call to action's row, or alone on that row where there is no call to
action (`shortAgo` on the site, `NoticesStore.ago` in the apps).

On the site the profile's Notices group lists what is not on a card (low notices and closed
ones). In the app:

The iPhone and Android apps do the same; "the app" below is either.

- Notices is a row in Settings, shown while there are any, with a red count of the notices not
  yet seen apart from the cards already in front. Opening its list counts them seen; the cards
  count as seen once Settings shows them.
- A high notice rises once in a sheet as it first arrives (`NoticesStore.toRaise`), after the
  welcome and SubmissionAI's choice, one at a time; closing the sheet leaves its card.
- While any notice is unseen, the bell in the bars of Explore, the Quran and Practices carries a
  red dot (`NoticesButton`). The bell opens Notices in a sheet, which counts them seen and holds
  What's New's five newest editions after them (`docs/Features/whats-new.md`).

The audience narrows who sees a notice: everyone, members or guests; members at or above a role;
people chosen by name (members, 200 at most, `people`); the site or an app; and for each app, a
range of its versions (`min` to `max`, both kept; a `max` of 4.1 takes 4.1.3). The two apps number
their versions apart, so each has its own range. A notice holds
while it is shown, from its start until its end, if it has one. An edit keeps its id, so a
reader who closed or saw it keeps it closed or seen.

The body's Markdown is links, bold, italic, line breaks, paragraphs and lists, and nothing else:
a link goes to a page of the site (`/quran`), an https address, or an email (`mailto:`), and any
other link is left as words. The site parses it itself and never renders HTML
(`packages/ui/src/markdown.ts`); the app reads it as the system's inline Markdown and opens only
the same three kinds of link. A page of the site opens its screen in the app where there is one
(`Router.open(link:)`), else the site in the browser.

## Where it lives

| Path | Holds |
| --- | --- |
| `packages/db/supabase/migrations/20261016022447_notices.sql`, `20261029210000_notice_people.sql` | The table, its functions, and people in the audience |
| `packages/db/scripts/sql/check-notices.sql` | Their rules |
| `packages/db/supabase/functions/_shared/contract/notices.ts` | The priorities, the bounds, the audience as the editor sends it (`readNoticeAudience`, as `notice_audience` in SQL) and in words |
| `packages/ui/src/markdown.ts`, `markdown-text.tsx`, `packages/ui/src/notice.tsx` | The parser, `MarkdownText`, `NoticeStrip` and `NoticeCard` |
| `apps/web/lib/notices/` | The cached read every page's first paint uses (`server.ts`) and the ids a browser closed (`closed.ts`, with the script that hides a closed strip before the page paints) |
| `apps/web/components/notices/notices.tsx` | `NoticesProvider` in the root layout and the strips above the navbar |
| `app/dashboard/member/profile/profile-notices.tsx` | The profile's cards and list |
| `apps/web/app/dashboard/developer/notices/` | The dashboard's section; its composer shares its steps' parts with the announcements' (`apps/web/app/dashboard/_frame/compose.tsx`, `people-table.tsx`) |
| `apps/ios/WikiSubmission/Features/Notices/Notices.swift` | `NoticesStore`, `NoticeCard`, `NoticeText`, `CountBadge` and `NoticesView`; `Features/Settings/SettingsView.swift` sets the cards and the row |
| `apps/android/app/src/main/kotlin/org/wikisubmission/android/features/notices/` | The same for Android: `NoticesStore` and `WhatsNewStore` (`Notices.kt`), `NoticeMarkup.kt`, and `NoticeCard`, `CountBadge`, `NoticesButton`, `NoticesSheet` and `NotificationSheet` (`NoticeViews.kt`); `features/settings/SettingsSheet.kt` sets the cards and the row |

## How it works

Both platforms read `notices_for(platform, app_version)`, which anyone may call and which answers
only what that reader may see: shown, started, not ended, and taken by its audience, highest
priority first, then newest. The audience is applied on the server (`notice_reaches`), so a new
kind of target is a key in `notice_audience`, a clause in `notice_reaches`, an entry in the
contract and a control in the editor, and neither app changes to honor it. The iPhone app sends
its version as `CFBundleShortVersionString`, the Android app its version name; `versions`
narrows the iPhone app and `android_versions` the Android app, and the composer offers each only
where its app is among the places.

Live, without a socket. The site reads the notices every visitor sees once per page on the
server, cached under the `notices` tag for an hour, so a strip is in the first paint; a save on
the dashboard marks the tag stale, as `pnpm db prod:revalidate` does. The browser then reads
them again for its own reader once who they are is known, every minute while the page is shown,
and whenever it is shown again. The app reads them on launch, when who is signed in changes, and
every minute while it is in front. So a change reaches an open page or app within a minute.
Realtime is not used: the local stack and CI run without it.

Notices is a section under Operations in the Developer dashboard. Developers read every notice;
admins write, show, hide and remove them (`save_notice`, `set_notice_published`,
`remove_notice`). "+ Notice" opens the composer (`composer.tsx`) in three steps:

- Audience: Show to (Everyone, Members, Guests, Contributors and above, Developers and above,
  Admins and the board, or Specific people), Shows on (Site and apps, Site, iPhone app, Android
  app) and, for each app it shows in, that app's versions from and up to.
- Message: its title, its message, its link and button, its priority, and Readers may close it.
- Review: who sees it and where, Shown (on for a new one), Starts and Ends (both optional), and
  every place it is seen (`previews.tsx`). The previews are a client component, since a
  closable notice's close button takes a handler, which the sheet's server page cannot hand on.

A refusal says why in a toast. A notice's sheet holds Shown, its facts, the same previews, then
Edit, the same steps filled in, and Remove notice, asked first. Shown, a notice starts then
unless it is set to start later.

## What it stores

- `notices`, content: `id` (uuid7, the id every platform keys by), `title` (1 to 80), `body`
  (Markdown, up to 600), `priority` (`low`, `normal`, `high`), `audience` (jsonb: `who`, `role`,
  `people`, `platforms`, `versions {min, max}`, `android_versions {min, max}`; empty is everyone everywhere), `action_label` and
  `action_href` (both or neither; a site path or https), `dismissible`, `published` (shown; a
  new notice begins hidden, and is shown only with its message), `starts_at`, `ends_at`,
  `created_at`, `updated_at`. Logged in `content_changes`, in `CONTENT_TABLES`, read
  by developers; nothing is written to it but through the admin functions.
- The browser keeps the ids it closed in `localStorage` (`ws.notices.closed`, the last 100). The
  app keeps the ids seen and closed in `UserDefaults` (`ws.notices.seen`, `ws.notices.closed`),
  kept to the notices still showing; Reset clears them.

## What it touches

The root layout and the navbar (the strip stands above the bar and scrolls away), the profile
overview, the app's Settings and its router, and the dashboard's registry
(`lib/dashboard/tools.ts`). Notifications are apart: a notice is never pushed.

## Decisions

- 2026-12-23: A notice may be narrowed to versions of the Android app (`android_versions`,
  migration `20261224020000_notices_android_versions.sql`), for update notices. Each app has its
  own range, since their numbers do not follow each other's.

- 2026-12-12: A card's time moved from beside its title to the foot, at the trailing end of the
  call to action's row, on the site and both apps, so the title has the line and the close glyph
  stands alone at its end.

- 2026-12-12: Notices reach the Android app: `notices_for` and `notice_audience` take `android`
  (migration `20261212150000_notices_android.sql`), and the composer offers "Android app" beside
  the site and the iPhone app.
