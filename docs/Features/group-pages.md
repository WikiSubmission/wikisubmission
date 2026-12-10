# Group pages

A site-map group's own page: Scripture at `/scripture` and Media at `/media`, each what the group
holds as the home page shows it, and Nonprofit at `/nonprofit`, a directory of its links as large
cards. Update this file in the same change that makes it stale.

## What it is

The page a group's name opens, under the group's name alone. Scripture shows the Final
Testament's shelves (its suras, appendices and subjects, with the ways in beneath), Media shows
Music's row of artwork, each with its heading leading on to its own front, as the home page
sets them. Nonprofit shows everything in the group as large cards, each with a name and
description, and adds when each document last changed and the organization's
particulars. Donate and Contact are also listed in Nonprofit, after Bylaws, and then the policies
of the footer's Legal group, which is part of it (`partOf`, `partLinks`).

## Where it lives

- `packages/site/src/index.ts`: `home` on a `SiteGroup`, the group's page. A test holds it to a
  path of its own that no other group and none of its links share.
- `apps/web/app/_landing/home-sections.tsx`: `BookShelves` and `MusicShelf`, the home page's
  sections without their band, their headings at the title's size under a page's own title.
- `apps/web/components/group-directory.tsx`: `GroupDirectory`, Nonprofit's cards.
- `apps/web/app/scripture/page.tsx`, `apps/web/app/media/page.tsx` and
  `apps/web/app/nonprofit/page.tsx`: the pages.
- `apps/web/lib/site-groups.ts`: `homedGroup`, a group by id with its page, which fails the build
  when the site map loses either. Scripture, Media, Nonprofit and the scripture bar read it.
- `apps/web/lib/legal.ts`: `LEGAL_INDEX`, Nonprofit's page, which the documents' trails open on.
- `apps/web/next.config.ts`: `/legal` redirects to `/nonprofit`.

## How it works

- Scripture and Media show a live link's own section. Each closes on the way to its front, one
  card across the column on its room's animated backdrop (`Onward`, a `CardLink` over `canopy` for
  the Quran and `echo` for Music): Open and the section's name at the title's size, and the arrow
  at its end, with no line beneath. Scripture then names the Old & New Testament with a Coming
  soon pill and no link (the site map's Bible is planned, and a planned link is shown nowhere);
  its own shelves take that place when it is built. The Archive joins Media when it is live. With
  no tracks published, Media says so (`EmptyState`).
- On Nonprofit, a live link is a `TileLink` door on its tone with the pixels drifting behind its words
  (`TileField`), the tones taken in order so
  neighbors differ: the name in `title`, its description beneath, and an optional line at the foot. A
  planned link is not shown until it is live. Two columns from the narrow breakpoint, one on a
  phone.
- The navbar's group with a `home` links to it. Its chevron button opens the group's panel
  and moves focus to its first link (`docs/Features/navbar.md`). The phone's menu links the
  page from the group's heading.
- The footer titles the group with its page on a desk and lists it first, as Overview, in the
  phone's folded group. The legal documents and Donate share a section bar that links back to the group.
- The pages-sitemap lists every group's page. `apps/web/app/site-routes.test.ts` fails when a
  group's page has no route, and the smoke suite loads each and checks the `/legal` redirect.

## What it stores

Nothing. The cards are the site map's links; the dates are the documents' own.

## What it touches

The navbar, the footer, the section bar, the pages-sitemap, and the legal documents' breadcrumbs.

## Decisions

- 2026-12-09: At the owner's request, Scripture and Media show what they hold as the home page
  does, in place of one card each in a filled tone that repeated the page's lede and read off
  brand. The pages keep their title and drop their lede, since the section's heading names it.
- 2026-12-09: At the owner's request, each section on Scripture and Media closes on a card on its
  room's backdrop, Open and its name, after a glass button read too small and a card with a line
  of counts read off brand; and Scripture names the Old & New Testament as Coming soon.
