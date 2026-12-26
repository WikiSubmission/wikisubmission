# Navbar

The one bar at the top of every page. Update this file in the same change that makes it stale.

## What it is

The mark and wordmark, the site map's groups, then the
search, chat, the theme toggle, and the account. Its second row, on the Quran, is the scripture bar,
on the front page and above every page pushed under it, where the open work's name leads back to
the front page; the open page's own bar stands beneath it (`page-sheet.md`, Pushed as a page).

## Where it lives

- `apps/web/components/navbar.tsx`: the bar and its menu (`bar-glass`).
- `apps/web/components/mark.tsx`: the mark as it was drawn.
- `apps/web/components/theme-toggle.tsx`: the global light or dark choice; carries its own focus ring.
- `apps/web/components/account-menu.tsx`: the signed-in person's picture and their menu.
- `apps/web/lib/theme.ts`: the saved choice, system appearance, and browser chrome.
- `apps/web/app/quran/_explore/scripture-bar.tsx`: the second row on the Quran, with its works menu.
- `apps/web/components/section-bar.tsx`: a group's breadcrumb and picker beneath the bar, which
  the scripture bar and the legal pages' bar build on. On a page beneath the selected one
  (`SectionBackContext`, set by the frame that keeps the bar) a round glass Back leads the bar,
  before the trail, and the selected page's name is a link to it rather than the picker. On a
  phone the row has room for that name alone beside Back, so the group's step stands down there.
  What ends the bar (History, Bookmarks) is round glass, as the navbar's glyphs above it are.
- `packages/site/src/index.ts`: every group, link, label and status it renders.

## How it works

- The bar stays in place while the main content fades in, including on a first visit or
  refresh. On navigation, browsers with View Transitions also fade out the previous page
  below the shared bar. Reduce Motion turns off both fades.

- Links come from the site map. Every link says its `status`, and one without is a type error. A
  link with `status: "planned"` is not shown until it is live, never as a dead link; `isLive`
  decides. `apps/web/app/site-routes.test.ts` fails when a live link has no route.
- The glyphs at the end are 32 circles of glass (`GlyphButton`, `variant="glass"`), as the glass
  buttons on a page are: each swells under the pointer and gives under a press. The menu turns
  into its x, and the sun into the moon, where they stand (`SwapGlyph`). Each is named in a
  `Tooltip` (the floating glass beneath it after the pointer rests, or at once on keyboard focus). The sparkle
  opens the chat's own page (`openChatPage`, `site.chat`), carrying on the conversation in this
  tab; it shows only where the site has an AI service.
- The account menu opens under the avatar or person glyph, aligned to its trailing edge.
  Guests see Sign in and what they keep on this device. Signed in, the menu opens on the
  person's own row: their picture, name and email, leading to Profile. A role above member
  stands beside the name as a small pill. Long names and addresses wrap. Dashboard appears for
  people with work sections, over the rest of the personal pages (`accountTabsFor`). Bookmarks,
  History and Favorite tracks stay together, with Sign out in a separate group for signed-in
  readers. The current page has a check, as in every menu, and a fill means the pointer alone.
- A group cannot open on hover while Account is open. Opening search, including by keyboard,
  dismisses either menu. Left and Right move between desktop groups, Down opens a group,
  and Escape returns to the link that opened it. The wordmark fits from the small tablet
  breakpoint and the group links appear at desktop width. The bar shows section names alone.
  The names spread evenly across a row as wide as the reading column. The current section
  stays semibold in the primary ink. The other names use the tertiary ink and take the primary
  ink on hover. Each link is clickable across the full height of the bar.
- The root layout carries the skip link to `#content`, which the `Page` primitive's `main` owns.
- A notice of high priority stands above the bar as a thin strip in the accent and scrolls away
  with the page while the bar keeps the top (`docs/Features/notices.md`). The menu panel and its
  scrim hang from the bar's foot (`top-full` of the sticky bar), not a fixed height from the top,
  so they meet the bar with or without a strip above it.
- The bar and its menu each have their own glass surface (`bar-glass`). This keeps the menu's
  chips from blending with buttons on the page underneath.
- On a desk, each group is a link, which goes to the group's `bar` address, its `home`, or its
  first live link, in that order. Its wide panel opens as the pointer rests on the word and
  closes as it leaves, and from the keyboard on Down Arrow with the word focused. The groups come from `barItems` in
  `packages/site/src/index.ts`. A group also stands for its footer-only subgroups, so Nonprofit
  is current on the policies under Legal.
- A group that is one page (Music, Studio, Library) goes straight to it: no panel opens, and the phone's menu and the
  footer show it once.
- The panel shows the group's live links as tiles, and beneath them its rows, set as one run that
  wraps, each as wide as its name with an accent chevron beside it: the site map's `rows` on the group (Scripture's Topics and SubmissionAI, the
  chat's only where the AI is configured), its links marked `row` (Apps), then the live links of a group that is part of it
  (Nonprofit's policies). The phone's menu leaves the rows out. Communities also lists its areas
  as rows (`listedAreas` in `apps/web/lib/communities`). The root layout starts that read without waiting
  for it. The main links show immediately, and the area rows appear when ready. A failed area
  read leaves the main links available.
- Opening the panel moves focus to its first link. Shift Tab from the first link or Escape
  returns focus to the trigger. Tab past the last link continues to the next control, and
  leaving the navbar closes the panel. The scrim, choosing a link, and the chat, search, theme,
  and account controls also close it.
- On a phone or small tablet, the menu shows each place once. Every one of the bar's words, in the
  bar's order, is a glyph and a name leading to its page, and a group of more than one page has
  them beneath its name as chips, the current one filled. The panel comes down out of the bar and its
  places follow one after another; Reduce Motion shows them at once. The Quran, the Library, Prayer
  times and Communities are eligible for full prefetch on mouse or keyboard intent; other links use
  the router's defaults. The deepest matching link is the current one.
- While the panel is open the page holds still through `data-menu="open"` on the root and a rule in
  `apps/web/app/globals.css`, never through the root's inline overflow, which the sheets' counted
  lock owns.

## What it stores

The chosen theme, in the browser (`localStorage`), applied by the inline script in the root
layout before paint. A saved light or dark choice takes priority. Without one, the site follows
the device's appearance, including changes while it is open, and falls back to light when no
system preference is available. Other browser tabs follow a saved choice when it changes.

## What it touches

Every page. Accounts, through the account menu and the dashboard's registry
(`apps/web/lib/dashboard/tools.ts`). Search, through the glyph and the shortcut. The chat (`ai.md`).

## Decisions

- 2026-12-25: At the owner's request, each section's name in the phone's menu has a chevron after it. The
  name already opened the section, and nothing said so.
- 2026-12-24: At the owner's request, the light on the rings of the bar's buttons no longer follows the
  pointer, which drew the eye from the page. It is the shared glass's rule, so every glass control
  on the site holds its light still. The swell under the pointer stays.
- 2026-12-24: At the owner's request, the account menu was redrawn. The person's row did nothing
  while Profile stood beneath it, so the row is Profile, as the system's own account row is. The
  Member pill said what every account is, and the apps already leave it out. The current page had a
  fill and a check, and the fill read as the pointer's. The menu is as wide as what it holds.
- 2026-12-24: At the owner's request, the phone's menu was redrawn and the bar's glyphs became glass
  buttons. Four shortcuts over the menu's rows named the same places twice, and gray and accent
  chevrons stood side by side. The glyphs only changed fill, so they felt still beside every other
  button.
- 2026-12-23: The phone's menu gives every bar word one row style with its pages beneath. Groups
  as captions over large rows made Music and Studio read as pages of the group above them.
- 2026-12-17: At the owner's request, a panel's rows are one run that wraps, the chevron beside
  the name; in the tiles' three columns a short name stood far from its chevron.
- 2026-12-17: At the owner's request, every panel can list rows beneath its tiles as Communities
  lists its areas, Scripture's being Topics, SubmissionAI and Apps, and the rows' chevrons are accent. Library,
  left with one page, opens no panel.
