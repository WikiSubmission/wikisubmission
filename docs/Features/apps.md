# Apps

The page at `/apps` listing what we make to install: the iOS app and the Discord bot. Update this
file in the same change that makes it stale.

## What it is

Each app under its platform's mark, with a line on it and how to get it: the App Store badge for
iPhone and iPad, and a button that adds the bot to a Discord server. A platform not yet live is
not shown, as the site map shows no planned link. The description is one sentence naming the app
and the bot.

## Where it lives

- `apps/web/app/apps/page.tsx`: the page, its metadata and structured data.
- `apps/web/components/devices.tsx`: the app's devices, placed by `apps/web/lib/devices.ts`: the
  iPad and the iPhone at a sura (`ReadingDevices`).
- `apps/web/lib/meta/card.tsx`: its link card (`apps`), the words beside the home hero's suite.
- `packages/site/src/index.ts`: `site.apps`, `site.appStore` and `site.discordBot`; Apps follows
  The Library in the Library group.
- `packages/ui/src/brand.tsx`: the Apple and Discord marks.

## How it works

The meridians header, then the apps across the column. The iOS app's words sit beside its
devices from the narrow breakpoint (the iPad turned and open to a sura, the iPhone at a sura
before it, held to the status width and preloaded), above them on a phone; the Discord bot
follows in the first of two columns, so its words keep the width of the app's. The App Store badge is
`AppStoreBadge`, as on the landing page and in the footer. The bot's button opens Discord's
authorization page in a new tab, with the permissions the bot asks for in its address.

## What it stores

Nothing.

## What it touches

The Library group in the footer and on the landing page, the pages sitemap and the smoke test.

## Decisions

None yet.
