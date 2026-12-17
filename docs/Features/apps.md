# Apps

The page at `/apps` listing what we make to install: the iOS app, the upcoming Android app and the Discord bot. Update this
file in the same change that makes it stale.

## What it is

The iPhone and iPad badge opens the App Store. The Android button says "Coming soon" and
opens the app's Google Play page, which answers once the app is listed. The Discord button (`DiscordBotButton`), drawn in the Android button's shape
(`components/platform-badge.tsx`), adds the bot to a server.

## Where it lives

- `apps/web/app/apps/page.tsx`: the page, its metadata and structured data.
- `apps/web/components/devices.tsx`: the app's devices, placed by `apps/web/lib/devices.ts`: the
  iPad and the iPhone at a sura (`ReadingDevices`).
- `apps/web/lib/meta/card.tsx`: its link card (`apps`), the words beside the home hero's suite.
- `packages/site/src/index.ts`: `site.apps`, `site.appStore`, `site.playStore` and `site.discordBot`; Apps follows
  The Library in the Library group.
- `packages/ui/src/brand.tsx`: the Apple, Android and Discord marks.
- `apps/web/components/android-button.tsx`: the Android button.

## How it works

Each platform shows its name, plain, and its action, whose badge carries the platform's mark. All three sit beside the device picture on a wide
screen and above it on a phone. The home page and footer pair the store buttons
through `AppButtons`, the home page with an Apps link to this page beneath, in `apps/web/components/app-store-badge.tsx`. The bot's button opens Discord's
authorization page in a new tab, with the permissions the bot asks for in its address.

## What it stores

Nothing.

## What it touches

The Library group in the footer and on the landing page, the pages sitemap and the smoke test.

## Decisions

- 2026-12-16: As Sarim asked, the Android button links to Google Play ahead of the listing and
  keeps its "Coming soon" note; the dialog is gone.
- 2026-12-14: As Sarim asked, a platform's heading carries no mark; its badge already shows it.
- 2026-12-13: Show Android ahead of release.
