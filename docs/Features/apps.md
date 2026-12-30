# Apps

The page at `/apps` listing what we make to install: the iOS app, the Android app and the Discord bot. Update this
file in the same change that makes it stale.

## What it is

The iPhone and iPad badge opens the App Store. The Google Play badge opens the Android app's page
there. Both are the stores' own artwork, black in both appearances. The Discord button
(`DiscordBotButton`), ours in the same frame and at the same size, adds the bot to a server.

## Where it lives

- `apps/web/app/apps/page.tsx`: the page, its metadata and structured data.
- `apps/web/components/devices.tsx`: the app's devices, placed by `apps/web/lib/devices.ts`: the
  iPad and the iPhone at a sura (`ReadingDevices`).
- `apps/web/lib/meta/card.tsx`: its link card (`apps`), the words beside the home hero's suite.
- `packages/site/src/index.ts`: `site.apps`, `site.appStore`, `site.playStore` and `site.discordBot`; Apps is a `row`
  link of the Scripture group, a line in the navbar's Scripture panel and a plain heading above the store buttons in the first section of `/scripture`.
- `packages/ui/src/brand.tsx`: the Apple, Android and Discord marks.
- `apps/web/components/store-badges.tsx`: the App Store and Google Play badges, the Discord button, and the pair
  (`AppButtons`).

## How it works

One glass card, on the page's leading margin, holds three rows parted by hairlines: iPhone and
iPad, Android and the Discord bot. The store
badges match in size. Apple's frame is widened to Google Play's shape, its mark and words
untouched. On phones, each name sits beside its badge. From tablet width up, the name stands
over its badge, so every name and badge shares one left edge, and each store's QR code ends its row.
The iPad and iPhone picture sits below the card until there is room beside it on desktop.
A platform's name carries no mark: its badge already shows it.

The codes are specific to this web page, where a visitor can scan one from another device.
If a store address changes, regenerate its SVG in `apps/web/app/apps` from the same address
and check that it scans to the badge link.

The home page and footer pair the store buttons
through `AppButtons`, the home page with an Apps link to this page beneath, in `apps/web/components/store-badges.tsx`. The bot's button opens Discord's
authorization page in a new tab, with the permissions the bot asks for in its address.

## What it stores

Nothing.

## What it touches

The Library group in the footer and on the landing page, the pages sitemap and the smoke test.

## Decisions

- 2026-12-29: The card's two centered columns over a Discord row became three rows of one shape, on
  the title's margin.
- 2026-12-22: At the owner's request, the Discord button takes the store badges' frame and size, its
  lettering matched to Apple's, with an arrow after "Add to server".
- 2026-12-22: At the owner's request, the two store badges match in width and height, Apple's frame widened.
- 2026-12-22: At the owner's request, Android has Google's own badge in place of a button of ours, and
  the App Store badge stays black in dark mode, so the two match in both appearances.
- 2026-12-17: At the owner's request, Apps moved from the Library group to Scripture's rows, so
  the navbar's Library is one page.
- 2026-12-16: Android is live on Google Play, so nothing on the site says "Coming soon" for it.
- 2026-12-16: At the owner's request, the Android button links to Google Play; the dialog is
  gone.
