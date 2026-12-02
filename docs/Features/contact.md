# Contact

The page at `/contact` with every way to reach us. Update this file in the same change that makes
it stale.

## What it is

One list: the email address for anything private, the status page, then the social places in the
order `socials` gives them, GitHub, Discord, YouTube and X. `/support` redirects here
(`apps/web/lib/redirects.ts`).

## Where it lives

- `apps/web/app/contact/page.tsx`: the page, its metadata and structured data.
- `apps/web/app/contact/layout.tsx`: the Nonprofit section bar.
- `packages/site/src/index.ts`: `site.contact` (the address), `site.status`, `site.contactPage`
  and `socials`;
  Contact follows Donate in Nonprofit.

## How it works

The meridians header with its lede, then `Facts` in the reading column. The breadcrumbs open on
Nonprofit, as every page of the group's does (`legalTrail` in `apps/web/lib/legal.ts`). Its
description is one sentence naming the address and the places, read from `site.name` and
`site.contact`. The email row opens a new message; the
Status row opens the status page (`status.wikisubmission.org`) in a new tab and ends on the
up-right arrow; each
social row opens the place in a new tab and ends on its mark and the up-right arrow. A social added
to `socials` shows here and in the footer alike.

## What it stores

Nothing.

## What it touches

The Nonprofit menu, directory and section bar, the footer, the pages sitemap and the smoke test.

## Decisions

None yet.
