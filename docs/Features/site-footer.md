# Site footer

The strip at the bottom of every web page but the dashboard's: who we are, what we ask, the site map, and the
uptime monitor's credit. Update this file in the same change that makes it stale.

## What it is

The organization introducing itself once per page. The mark beside the wordmark and the one
sentence description, Donate under it (the Discord is among the social marks, not a button),
the app buttons and the four social marks, the site map, and whether the systems are up beside
the monitor's credit.

## Where it lives

- Web: `apps/web/components/footer.tsx`, rendered by the root layout through
  `apps/web/components/site-footer.tsx` (`SiteFooter`), which leaves it off the dashboard, whose
  sidebar keeps its place for the whole page, and off the chat (`/chat`), which fills the window
  down to its composer.
- Copy and links: `packages/site` (`site.description`, `site.donate`,
  `site.appStore`, `site.discord`, `socials`, `calls`). Nothing in the footer names a link or a
  sentence on its own.
- Marks: `BrandGlyph` in `packages/ui`, drawing simple-icons paths in the current ink.
- Badge: Apple's own artwork in `packages/ui/assets/badges`, black and white, wrapped by
  `apps/web/components/app-store-badge.tsx` which swaps them with the appearance.

## How it works

- The footer is a server component with no data reads. Whether the systems are up is UptimeRobot's
  own badge (`site.statusBadge`), the picture its embed frames, light in the light appearance and
  dark in the dark, loaded lazily, in a link to the status page, which UptimeRobot keeps current;
  the site keeps no feed or route of its own for it. The status page is on our domain,
  `status.wikisubmission.org` (`site.status`), a CNAME to `stats.uptimerobot.com`.
- Third-party marks are never redrawn. simple-icons supplies the path, the ink supplies the color,
  so no brand color competes with the accent. The link around a mark carries its name.
- `FooterDownloads` leaves out the app buttons on Home and Apps, where they already appear.
  Elsewhere the Android button beside the App Store badge opens the same coming soon dialog.
- The App Store badge follows Apple's marketing rules: the black badge on the light appearance,
  the white on the dark, at the hit height, never restyled. The `dark:` variant is defined in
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
  logo and backlink the plan UptimeRobot gives the nonprofit asks for. Like the App Store badge,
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

None yet.
