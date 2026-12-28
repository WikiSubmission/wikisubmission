# Site footer

The strip at the bottom of every web page but the chat's: who we are, what we ask, the site map, and the
uptime monitor's credit. Update this file in the same change that makes it stale.

## What it is

The organization introducing itself once per page. The mark beside the wordmark and the one
sentence description, Donate under it (the Discord is among the social marks, not a button),
the app buttons and the four social marks, the site map, and whether the systems are up beside
the monitor's credit.

## Where it lives

- Web: `apps/web/components/footer.tsx`, rendered by the root layout through
  `apps/web/components/site-footer.tsx` (`SiteFooter`), which leaves it off the chat (`/chat`)
  alone, since the chat fills the window down to its composer.
- On the Quran's routes the reader's frame places it instead (`footer` on `ReaderShell`, given by
  `apps/web/app/quran/layout.tsx`), and `SiteFooter` stands aside. The front page ends on it, and
  so does every page pushed over the front page (a sura, a document, search, the reader's lists):
  such a page scrolls on its own with the front page hidden beneath, so it carries a footer of
  its own (`foot` on `PageSheet`, `docs/Features/page-sheet.md`). The front page keeps its footer
  under the page, hidden and inert with it, so the window's height and the place the front page
  was left at do not change.
- Copy and links: `packages/site` (`site.description`, `site.donate`,
  `site.appStore`, `site.discord`, `socials`, `calls`). Nothing in the footer names a link or a
  sentence on its own.
- Marks: `BrandGlyph` in `packages/ui`, drawing simple-icons paths in the current ink.
- Badges: Apple's and Google's artwork in `packages/ui/assets/badges`, one shape, wrapped by
  `apps/web/components/store-badges.tsx`.

## How it works

- The footer is a server component with no data reads. Whether the systems are up is UptimeRobot's
  own badge (`site.statusBadge`), the picture its embed frames, light in the light appearance and
  dark in the dark, loaded lazily, in a link to the status page, which UptimeRobot keeps current;
  the site keeps no feed or route of its own for it. The status page is on our domain,
  `status.wikisubmission.org` (`site.status`), a CNAME to `stats.uptimerobot.com`.
- Third-party marks are never redrawn. simple-icons supplies the path, the ink supplies the color,
  so no brand color competes with the accent. The link around a mark carries its name.
- The app buttons show on every page, Home and Apps included. The Google Play badge beside
  the App Store badge opens the Android app's page.
- The store badges are black in both appearances, at the hit height, never restyled: Google ships
  no white one, and the two stand as a pair. UptimeRobot's logo swaps with the appearance, by the
  `dark:` variant, defined in
  `packages/ui/src/styles.css` to follow the same rule as the tokens: the saved choice, then the
  system appearance, with light as the fallback.
- The site map groups come from one list (`liveGroups` in `packages/site`): live links alone, and
  a group with nothing live left out. The navbar shows the same groups less those marked
  `footerOnly` (`navGroups`): Developers, holding Status, after Communities, and Legal, holding
  the privacy policy, the terms and the rights and credits, after Nonprofit. Those pages live
  under `/legal`, so Legal is part of Nonprofit (`partOf`): Nonprofit's directory and section bar
  list them with its own links (`legalGroup` in `apps/web/lib/legal.ts`), and the navbar marks
  Nonprofit on them. Each group is titled as the navbar names it, with its live links beneath:
  Communities over Physical and Online, Library over The Library and Apps, and Scripture, Media
  and Nonprofit with a link to their own pages. On a phone each group is a disclosure, which opens
  on Overview where the group has its own page; from the narrow breakpoint the groups are columns
  as wide as their links, spread across the row and wrapping when it is narrow, under `label-sm`
  headings. Links are `NavLink` at `subhead`, `xs` apart, the secondary ink at rest, accent on
  hover, only the text is the target.
- The footer ends on the systems' state, then "Monitored by" and UptimeRobot's logo, linking to uptimerobot.com, the
  logo and backlink the plan UptimeRobot gives the nonprofit asks for. Like the store badges,
  the logo is UptimeRobot's own artwork (`packages/ui/assets/badges/uptimerobot-*.svg`), the dark
  wordmark on the light appearance and the white on the dark, never recolored.
- The asks are neutral buttons. One that leaves the site would carry the outward arrow and open
  in a new tab; one on the site (Donate) has no arrow and leads with the gift glyph, as the navbar chooses
  its glyph by `external`. `ButtonLink` renders the router's link from `LinkProvider` for an
  address on the site. A planned ask is not shown until it is live.

## What it stores

Nothing.

## What it touches

`@ws/site`, `@ws/ui`, and UptimeRobot's status badge.

## Decisions

- 2026-12-27: At the owner's request, a sura and every other page of the Quran ends on the
  footer. Since the Quran's pages became pages pushed over the front page (2026-12-09) the footer
  had stood only under the hidden front page, out of reach.
