# Contact

The page at `/contact` with every way to reach us. Update this file in the same change that makes
it stale.

## What it is

Three lists. The ways to reach us, with no heading under the lede: the email address, then
Discord, the informal way, never offered as the main one. Follow us: where we publish, GitHub,
YouTube and X, in the order `socials` gives them. Status: the status page, which is not a way to
reach us and so stands apart. `/support` redirects here
(`apps/web/lib/redirects.ts`).

## Where it lives

- `apps/web/app/contact/page.tsx`: the page, its metadata and structured data.
- `apps/web/app/contact/layout.tsx`: the Nonprofit section bar.
- `packages/site/src/index.ts`: `site.contact` (the address), `site.status`, `site.contactPage`
  and `socials`;
  Contact follows Donate in Nonprofit.

## How it works

The meridians header with its lede ("Write to us by email."), then each list as `Facts` in the
reading column, as Donate sets its rows. The breadcrumbs open on
Nonprofit, as every page of the group's does (`legalTrail` in `apps/web/lib/legal.ts`). Its
description is one sentence naming the address and Discord, then where we publish, read from `site.name` and
`site.contact`. The email row opens a new message and ends on the envelope and a button that copies the address
(`CopyText` in `apps/web/components/copy-text.tsx`, shared with Donate's Zelle tag); the
Services row under Status opens the status page (`status.wikisubmission.org`) in a new tab and ends on the
up-right arrow; each
social row opens the place in a new tab and ends on its mark and the up-right arrow, a glass
`OpenMark` in one column with the copy button. A social added
to `socials` shows here and in the footer alike.

## What it stores

Nothing.

## What it touches

The Nonprofit menu, directory and section bar, the footer, the pages sitemap and the smoke test.

## Decisions

- 2026-12-18: At the owner's request, email is the one way to write to us and leads alone, its
  address copying from its row. Discord is informal, so it follows the email and the lede
  and Nonprofit's card no longer name it. GitHub, YouTube and X are where we publish, under
  Follow us, and the status page has its own group: neither is a way to reach us.
