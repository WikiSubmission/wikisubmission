# WikiSubmission for Android

The native app, in Kotlin and Jetpack Compose, for Android 8 and later. It reads the same
Supabase backend as the site and the iOS app and takes its design values from the Kotlin tokens
(`packages/tokens/kotlin`). It is on Google Play as `org.wikisubmission.app`, and 1.0 is the
oldest build that must keep working; `docs/Features/android-app.md` says what it holds and what
it lacks, and `docs/Rules/android.md` how a screen is decided. `HANDOFF.md`
beside this file says where the work stands and what is ahead.

```bash
pnpm android env          # write the local addresses and build number to env.properties
pnpm android open         # env, then open the project in Android Studio
pnpm android compile      # env, then build the debug app
pnpm android unit         # env, then run the unit tests
pnpm android launch       # env, build, put the app on the running emulator or device, start it
```

## From a clean checkout

1. Install Android Studio. It brings the JDK, the SDK and the emulator; create one virtual
   device in its Device Manager and start it.
2. `pnpm install`, then `pnpm bootstrap` for the local stack and its sample data, and `pnpm dev`
   if you want the site beside it.
3. `pnpm android launch`.

From a terminal Gradle needs to know where the JDK and the SDK are. Android Studio's own are
enough:

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
```

The emulator reaches this machine as `10.0.2.2`, so `pnpm android env` writes the local
addresses that way, and the debug build allows plain HTTP to that host alone. Set
`ANDROID_DEV_WEB_URL` in the root `.env` if the web server uses another address. A phone on a
cable cannot reach `10.0.2.2`; for one, an operator builds against production with
`pnpm android env --production`, or `ANDROID_ENV=production` in the root `.env` for every run,
and `--local` points one run back.

## The reading flow

The first milestone, and what to walk after a change to the reader. With the app installed and
the local stack running:

```bash
adb shell am start -a android.intent.action.VIEW -d "https://wikisubmission.org/quran/2?verse=255" org.wikisubmission.app
```

The reader opens at the verse with no account. Tap the verse, tap Bookmark, press Back to the
Quran's front, close the app from Recents, open it again, and open Bookmarks from the bar:
the verse is there and opens the reader at it. From the front, open a sura and press Back: the
front again, then Explore, then out of the app.

The local sample data has no Arabic, subtitles or footnotes. To see the reader with the real
text, load a content snapshot into the local stack (`packages/db/README.md`).

## Layout

| Path | Holds |
| --- | --- |
| `app/src/main/kotlin/org/wikisubmission/android/app/` | The application, the activity, the stack of screens, links read into places, what the phone keeps |
| `app/src/main/kotlin/org/wikisubmission/android/backend/` | The build's addresses and the reads of the tables |
| `app/src/main/kotlin/org/wikisubmission/android/design/` | The theme from the tokens, text by role, the waiting and failed states |
| `app/src/main/kotlin/org/wikisubmission/android/features/quran/` | The Quran's front, the reader, a verse's sheet, Bookmarks |
| `app/src/test/` | Unit tests, which also hold the app to the site's link contract, the tables' columns and the book's verse counts |
| `scripts/env.mjs` | Writes `env.properties`, which is never committed |

## Rules of the code

- A color, size, space, radius or type role comes from `WSTokens`. `pnpm check` fails on one
  written in a screen. After editing `packages/tokens/tokens.json`, run `pnpm tokens build`.
- Words are string resources. One composable per recurring element, in `design/` once a second
  room needs it.
- A screen asks `QuranSource`, never the network, so the offline packs can take its place.
- No script here is named for one of pnpm's own steps (`install`, `prepare`), which every
  `pnpm install` in the repository would then run.
- The launcher icon is drawn by `pnpm icons` from the mark; do not edit it by hand.
- The application id is `org.wikisubmission.app`. It, the signing and the manifest's links are
  the owner's to change (`.github/CODEOWNERS`).
