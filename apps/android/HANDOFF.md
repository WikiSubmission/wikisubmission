# Android handoff

For the agent that takes the Android app from here. It says where the work stands, what the
owner said on seeing it, and what is ahead. Delete this file in the change that makes it stale:
what lasts belongs in `docs/Features/android-app.md` and `docs/Rules/android.md`.

## Where it stands

- Branch `feat/android`, cut from `main`, not pushed and not merged. No pull request is open.
- `apps/android` is a Kotlin and Jetpack Compose app that builds, installs and runs one reading
  flow: a verse link opens the sura at the verse signed out, a tap on a verse raises a sheet
  with Copy, Share and Bookmark, the bookmark is kept on the phone and listed after a restart,
  and the Quran's front opens the same reader with Back returning to where it came from.
- Since the review, on the owner's choice of "the frame, then the surfaces": the five tabs stand
  as the iOS 26 bar does, each room's bar has its title, Search and the avatar, the rooms not
  built say they are not on Android yet, and a verse's card is the site's
  `card-surface` with its lift (`design/Surfaces.kt`, `design/Bars.kt`, `app/Rooms.kt`).
  Screenshots before and after were shown to the owner in the session, not kept in the
  repository. The reader's bar, the Quran's front and the reader's cover head followed, each as the iOS
  app's.
- `pnpm check` passes. The 89 unit tests under `app/src/test/` pass. The flow was walked on an
  emulator (Android 14) against the local stack and against the real text.
- Read first: `apps/android/README.md` (commands, clean checkout, the flow to walk),
  `docs/Features/android-app.md` (what it holds against the iOS app, how it works, the dated
  decisions), `docs/Rules/android.md`, then `docs/Rules/ios.md` and `docs/Features/ios-app.md`,
  which describe the model.

## What the owner said

On seeing the first build on an emulator, in the owner's words:

- "It works, but UI is quite off and we need it to match a similar UI/UX to iOS natively."
- "the app id will be org.wikisubmission.app"
- "we will want auth and everything that's already in iOS."
- "The goal is consistency across platforms so that there is no excessive platform edge case
  handling"

The owner did not say which parts of the look are off. Ask, with the two apps side by side,
before changing a screen, and show pictures before and after. The owner owns the look and
verifies iOS in Xcode; an agent never runs `xcodebuild`.

## What the first build draws, against the iOS app

This is what is on screen today and what the iOS documents say stands in the same place. It is
evidence for the review above, not a list of fixes; the owner has not confirmed any single item.

| Place | Android today | iOS, per `docs/Rules/ios.md` and `docs/Features/ios-app.md` |
| --- | --- | --- |
| The app's frame | Done: five tabs floating, the room's title and avatar on one row | Five tabs (Explore, Quran, Practices, Music, Search), Settings from the avatar on every bar (`apps/ios/WikiSubmission/App/RootView.swift`) |
| The Quran's front | A plain list of suras, Search and Bookmarks glyphs in the bar (`QuranHome.kt`) | Cards and shelves: the day's row, the suras, the documents, topics, Bookmarks and Random |
| A verse in the reader | Done: the site's card surface, washed while picked (`glassSurface`) | A card of glass, tinted with the wash while picked or recited (`apps/ios/WikiSubmission/Design/Glass.swift`, `apps/ios/WikiSubmission/Features/Quran/VerseViews.swift`) |
| The reader's bar | Done: the title with the verse reached opens every sura, recent first; More holds Bookmark and Share | The same title, which opens every sura on a tap, and one menu holding the reader's options (`apps/ios/WikiSubmission/Features/Quran/ReaderView.swift`) |
| A verse's sheet | Material's bottom sheet with three chips and the verse (`VerseSheet.kt`) | A study with detents: the words, roots, notes, SubmissionAI (`apps/ios/WikiSubmission/Features/Quran/VerseSheet.swift`) |
| Bookmarks | Verses by period, a ribbon to remove (`BookmarksScreen.kt`) | Every kind, notes, tags and a filter (`apps/ios/WikiSubmission/Features/Quran/BookmarksView.swift`) |
| Motion and touch | Material's defaults | The iOS app's arrival motion and haptics |
| Type | The tokens' roles in the system's face, in sp | The tokens' roles in the system's face, with Dynamic Type |

`docs/Rules/android.md` was written with the first build. Its first section now states the
owner's direction; the sections after it still describe the first build (the solid card, the
chips, Material drawn in the tokens' tones) and are to be rewritten as screens change. Do not
read them as settled.

## What is worth keeping

The owner's review was of the look, and nothing below was questioned. Keep it unless a reason
appears, and change only what is asked.

- The build: Gradle with a version catalog, `pnpm android env` writing `env.properties` from the
  repository's `.env`, a release build that refuses a local address.
- The values: `packages/tokens` generates `Tokens.kt`, and `pnpm check` fails on a size or a
  color written in a Kotlin screen and on a stale `Tokens.kt`.
- The data path: screens ask `QuranSource`, never the network (`QuranSource.kt`).
- The links: `Route.kt` reads the site's addresses, and `RouteTest.kt` holds it and the manifest
  to `packages/site/src/app-links.json`.
- The kept file: `LocalStore.kt` and `Bookmarks.kt` keep a bookmark in the record shape the iOS
  app and the site's guest copy keep, so the account's merge is the same on every platform.
- The tests that read the repository rather than a copy of it: `QuranTextTest.kt` checks the
  columns against `packages/db/src/types.gen.ts` and the verse counts against `packages/quran`.

## Where one platform's handling could creep in

The owner's aim is that a feature needs no handling of its own on each platform. These are the
places where the first build already keeps a hand copy, or where the backend names platforms.

- Logic written a third time by hand: verse keys and counts (`VerseKey.kt`), the footnote marks
  and what Copy takes (`QuranModels.kt`), the periods a list is grouped by (`ByWhen.kt`), the
  rule for a bookmark's reference (`Bookmarks.kt`). Each mirrors TypeScript and Swift. Tests
  hold some of them to the source; not all.
- Words: `app/src/main/res/values/strings.xml` repeats words the site keeps in its copy modules
  (`apps/web/content/bookmarks.ts` for Bookmarks) and the iOS app keeps as Swift strings.
  Nothing holds the three to each other.
- Stored values that name platforms. Some already take `android`: What's New's `platform`
  (`packages/db/supabase/migrations/20261124220000_whats_new.sql`) and the app version an
  account reports (`packages/db/supabase/migrations/20261119220000_member_app_versions.sql`).
  Others are written as web and iOS alone: a notice's platforms and `notices_for`, last defined
  in `packages/db/supabase/migrations/20261017200417_names.sql`, and the reading history's
  `client` (`packages/db/supabase/migrations/20261104200000_reading_history.sql`). This was read
  from the migrations, not from a running database, so confirm it against the schema. A change
  to any of these is a migration, additive, and must leave iOS 4.0 working.
- The operator keeps a private readiness list for Android. Ask the owner for it before starting
  accounts, notifications or history.

## What is ahead

Roughly in the order the pieces depend on each other. Each is a request of its own; none is
started.

1. The look and experience of what exists, brought to the iOS app's: the frame and the card are
   done, and so are the reader's bar, the Quran's front, the reader's cover head and a verse's
   card and sheet; the sheet's Text, Ask and Topics wait on their screens. Show the owner pictures before and after each.
2. The rest of Settings, and the bars' notices and History, as each comes to exist: About,
   Support us, Reset app and the account's sections are built.
3. The offline packs: the `quran` pack is taken and read offline, search included
   (`docs/Features/offline.md`). The other packs come with their screens; what a screen keeps of
   its last answer (`Kept` on iOS) is not built. The profile is kept, sealed in the vault.
4. Accounts: sign-in with Apple and Google, the session, the avatar, the name, Sign out and
   Delete account are built, and religion and community, from Settings and asked after a
   sign-in, and the first launch's onboarding (`docs/Features/android-app.md`, Decisions). Left:
   the arrival, the onboarding's backdrop, the picture's editor and Permissions.
5. What follows an account on iOS: the bookmarks are done (`docs/Features/bookmarks.md`);
   so is the city (Practices in Settings, with Google's map once `ANDROID_MAPS_KEY` is set);
   history and settings are left.
6. The reader's remainder: Reading's drop initial and what recitation leaves out
   (`docs/Features/android-app.md`, Decisions). The introduction and appendices are done.
7. The other rooms in the iOS app's order: Explore, Search's ranked search with SubmissionAI, Practices, Music, the Library, the
   communities, SubmissionAI, the Daily reading, notices and What's New.
8. Notifications, which need a push service the backend does not send through yet
   (`docs/Features/notifications.md`), and widgets.
9. Release: the signing key and its fingerprints in `packages/site/src/app-links.json` (the
   site's asset links route (`apps/web/app/.well-known/assetlinks.json/route.ts`) and the verified filter are in place and wait only on them), the
   store listing, and the app on the site's Apps page (`docs/Features/apps.md`), which shows
   only what is live.

## Decided, and still open

Decided by the owner: the application id is `org.wikisubmission.app`; the app is to hold
everything the iOS app holds, accounts included; it matches the iOS app's look and experience,
built natively.

Open, and the owner's: which parts of the look are off and in what order to take them; whether a workflow builds the app on each push (none does, and
each is a recurring cost to say first); the signing key and who holds it; the minimum Android
version (8 today).

## Not verified

- TalkBack was not listened to. The accessibility tree was read: a verse's card is one element,
  subtitles and period names are headings, glyphs that act have words.
- No release build was made and no physical phone was used.
- The first `pnpm android launch` on the owner's emulator failed once and passed when run again;
  the error was not captured. The machine had under 2 GB of disk free at the time.
- Nothing on the site or in the iOS app was changed, so no Swift was compiled or needed.
- Accounts were walked against a local stand-in for Auth, since the local stack was down: the
  Custom Tab opened, and the browser's return was handed to the app by hand, as the emulator's
  Chrome stood at its first-run screen. Sign-in against a real Auth, with Apple and Google's own
  pages, is not proved.

## Working notes

- From a terminal, Gradle needs Android Studio's JDK and SDK (`apps/android/README.md`). The
  owner starts the emulator from Android Studio's Device Manager and calls it the simulator.
- The local stack's sample data has no Arabic, subtitles, footnotes or Basmalah, so a reader
  checked against it proves little about the text. The first build was checked against the real
  text with a throwaway read-only server over the local content snapshot, pointed at by
  `WS_SUPABASE_URL` in `env.properties`; that server is not in the repository.
- Never name a script in `apps/android/package.json` after one of pnpm's own steps. `install`
  ran a Gradle build on every `pnpm install` before it was renamed `launch`.
- Several sessions share the owner's checkout. Commit by explicit path, do not push without the
  owner's word, and read `AGENTS.md` for the rest.
