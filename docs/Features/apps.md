# Apps

The page at `/apps` listing what we make to install: the iOS app, the upcoming Android app and the Discord bot. Update this
file in the same change that makes it stale.

## What it is

The iPhone and iPad badge opens the App Store. The Android button says "Coming soon" and
opens a dialog with a link to read the Quran on the web. The Discord button adds the bot to a server.

## Where it lives

- `apps/web/app/apps/page.tsx`: the page, its metadata and structured data.
- `apps/web/components/devices.tsx`: the app's devices, placed by `apps/web/lib/devices.ts`: the
  iPad and the iPhone at a sura (`ReadingDevices`).
- `apps/web/lib/meta/card.tsx`: its link card (`apps`), the words beside the home hero's suite.
- `packages/site/src/index.ts`: `site.apps`, `site.appStore` and `site.discordBot`; Apps follows
  The Library in the Library group.
- `packages/ui/src/brand.tsx`: the Apple, Android and Discord marks.
- `apps/web/components/android-button.tsx`: the Android button and dialog.

## How it works

Each platform shows its name and action. All three sit beside the device picture on a wide
screen and above it on a phone. The home page and footer pair the same buttons
through `AppButtons` in `apps/web/components/app-store-badge.tsx`. The bot's button opens Discord's
authorization page in a new tab, with the permissions the bot asks for in its address.

## What it stores

Nothing.

## What it touches

The Library group in the footer and on the landing page, the pages sitemap and the smoke test.

## Decisions

- 2026-12-13: Show Android ahead of release. Keep store links for published apps.
