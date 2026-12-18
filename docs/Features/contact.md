# Contact

The page at `/contact` with every way to reach us. Update this file in the same change that makes
it stale.

## What it is

Two lists. Talk to us: the email address for anything private, then Discord. Elsewhere: the
other social places in the order `socials` gives them, GitHub, YouTube and X, then the status
page. `/support` redirects here
(`apps/web/lib/redirects.ts`).

## Where it lives

- `apps/web/app/contact/page.tsx`: the page, its metadata and structured data.
- `apps/web/app/contact/layout.tsx`: the Nonprofit section bar.
- `packages/site/src/index.ts`: `site.contact` (the address), `site.status`, `site.contactPage`
  and `socials`;
  Contact follows Donate in Nonprofit.

## How it works

The meridians header with its lede, then each list under its heading as `Facts` in the reading
column, as Donate sets its rows. The breadcrumbs open on
Nonprofit, as every page of the group's does (`legalTrail` in `apps/web/lib/legal.ts`). Its
description is one sentence naming the address and the places, read from `site.name` and
`site.contact`. The email row opens a new message and ends on the envelope and a button that copies the address
(`CopyText` in `apps/web/components/copy-text.tsx`, shared with Donate's Zelle tag); the
Status row opens the status page (`status.wikisubmission.org`) in a new tab and ends on the
up-right arrow; each
social row opens the place in a new tab and ends on its mark and the up-right arrow. A social added
to `socials` shows here and in the footer alike.

## What it stores

Nothing.

## What it touches

The Nonprofit menu, directory and section bar, the footer, the pages sitemap and the smoke test.

## Decisions

- 2026-12-18: Discord stands beside the email under Talk to us, since the lede names both; the
  places we publish and the status page follow under Elsewhere. The address copies from its row.
