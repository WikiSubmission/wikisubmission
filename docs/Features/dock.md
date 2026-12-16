# Dock

One bar at the foot of the viewport that says where the reader is and opens into search. Update this file in the same change that makes it stale.

## What it is

A capsule of floating bar glass, `hit-lg` tall, beside round glyph buttons of the same glass and
height (`bar-float`, the material `docs/Rules/design-system.md` describes), so it reads over the
page and over a sheet. Closed, the capsule is a status: a glyph, the place over a caption, and a
mono readout where there is a count. In a sura, reading progress is a small ring
(`DockProgress`) that leads the sura's selector above the capsule. Open, it is the search field,
its glyph in the accent while it has focus; the glyph buttons fold away so the field takes the
width, its options float above it, each a capsule of the same glass, and a scrim
veils the page in its own color over a deep blur, so nothing behind can be read through them.
It is the chrome of the Quran reader and is built to be the chrome of any reader that needs one.

## Where it lives

- `packages/reader/src/dock.tsx`: `Dock` (the frame, scrim, panel, folding buttons, keyboard
  lift), `DockToggle`, `DockStatus` (the closed capsule), `DockLoading` (the capsule while a
  place is on its way), `DockProgress` (the inline progress ring), `DockButton` (a round glyph
  button), `DockOptions` with `DockChipOption` (an option as a chip), and the accessory slot
  above the capsule: `DockHost` (around the dock and the pages, connecting them),
  `DockAccessory` (what a page puts in the slot) and `DockStepper` (two steps around a control of
  the page's, the sura's selector, in one capsule).
- `packages/reader/src/dock-field.tsx`: `DockField`, the open capsule; its clear control is
  `ClearButton` from `@ws/ui`.
- `packages/reader/src/dock-tabs.tsx`: `DockTabsButton` with `DockTabs`, `DockTab` and
  `DockNewTab`, the tray of kept pages, its New tab line, and the button beside the capsule that
  opens it. An example query offered before anything is typed is a `ChipLink` from `@ws/ui` on
  the dock's glass (`variant="glass"`).
- `Dock` takes `compact`: closed, the capsule is a round button at the trailing end, its status
  reduced to the glyph (`DockStatus` `iconOnly`), and opening widens it into the field. The site
  search uses it on a page whose search is only a prompt (a Library section, Communities). Its
  accessory, a player, stands in the button's row: centered at a status's width on a desk, from the
  margin to the button on a phone.
- `packages/reader/src/styles.css`: placement at the foot, the scrim, the fold, the panel's cap and
  entrance, the progress ring, and the footer's extra room while a dock is on the page.
- `packages/tokens/tokens.json`: `space.hit-lg`, `screen.status` (the closed width), and the `bar-float` material in the generator.
- Web: `apps/web/app/quran/_shell/dock.tsx` composes it for the reader as `ReaderDock`, which
  takes the reader's work (`apps/web/lib/reader/work.ts`): the dock's label is the work's name,
  and the capsule, the field's prompt and the tray name a chapter with the work's `labels`
  ("Sura 2"). What the reader's dock says and offers is in `quran-reader.md`. The gallery shows
  it inline.
- `apps/web/lib/reader/composer.ts` is the composer a link to the chat opens in the same tap,
  which the dock provides and the link rule calls, so the site's citation sheets, which share
  the rule, never load the dock.

## How it works

- Placement `fixed` sits at the foot of the viewport, above the safe area, centered at the reading
  measure inside the page margins. Placement `inline` draws it in place, for the gallery.
- The caller owns the state: `open`, the query, the active option. The primitive draws, closes on
  Escape, a press on the scrim, or focus moving outside it, and hands every close to `onClose`.
- While open on a touch device, the visual viewport sets `--dock-lift` so the bar rides above the
  keyboard, and `--dock-room` so the panel never grows past what is visible above it. The lift is
  measured from the foot a fixed element stands on, read off a fixed probe, not the root's height.
- `contentKey` cross-fades the capsule's content: the Quran passes the page, so the status fades
  from one place to the next, and "field" while open. The old content stays on top as an inert
  leaving layer, swapped in before paint, that fades and lifts away while the new settles in, so
  the capsule is never empty for a frame.
- A press that opens the chat to be typed into (a work's Ask, Ask a follow-up) goes through
  `openChat` in `apps/web/lib/reader/overlay.ts`, and a question chosen from the empty chat's
  chips holds the keyboard the same way (`holdKeyboard`). iOS raises its keyboard only for a
  focus made during the tap, and the chat's field is drawn after it, so the press focuses a
  stand-in field in the dock, the keyboard comes up for it and stays as focus moves to the real
  field, and the stand-in goes.
- A press in the panel keeps the caret in the field, so a phone keeps its keyboard up while an
  option is chosen. Options stay out of the tab order; the field points at the marked one with
  `aria-activedescendant` and the arrow keys move the mark.
- `tray` is a second panel that rises from a button beside the capsule rather than from the field:
  the capsule keeps its status and the buttons stay, the dock widens to the column, and the scrim
  veils the page. Escape, the scrim, or focus leaving hands the close to `onCloseTray`. The leading
  slot folds in from nothing when its content arrives and out when it goes, so the tabs button
  grows in with the first kept page.
- The reader's tray holds a line with the count and Clear all over the kept pages: New tab
  first, which keeps the page in the sheet, lowers it and opens the search field on the front
  page; then the page open now, bordered in the accent and named as the sheet names it, which
  does nothing when pressed; then the kept pages, the latest kept first. A `DockTab` is the place
  and an x. A tab opens its page, keeping the one in the sheet first, and puts its scroll back
  once it arrives; its x lets it go. The chat is a tab too: opening it keeps it, and from the tray it
  rises over whatever is in the sheet. Its sheet has one x, as the app's chat has, with no
  minimize: the x, Escape, the scrim and a pull let it go wherever it is in the stack. Clear all lets every page and sheet go. The tabs button
  names the tray it opens (`aria-controls`) while the tray is up.
- Kept pages are a wider screen's: under the `md` breakpoint (`useWide`) the button and its tray
  are not shown, as a phone reads one page.
- In the chat the field is the composer: a plain text field whose Enter sends, with none of the
  search's combobox semantics, since it offers no options.
- The capsule draws no line of its own, closed or open, beyond the material's stroke: only
  keyboard focus on the closed status draws an accent line round it, as wide as every focus ring
  (`focus.width`), and the open field never does. The glyph buttons change color on hover and
  never scale.
- While a player is all its accessory holds (a recitation, the music: a `DockMiniPlayer` inside a
  `DockAccessory`, which the `DockHost` counts), the player takes the capsule's own row, as the
  app's mini player sits beside its tab bar drawn in. Closed, the capsule is a round button at
  the trailing end, its status reduced to the magnifier where the status names a place
  (`searchHint`) and to its glyph otherwise, and the player fills the row up to it, at a status's
  width on a desk and from margin to margin on a phone, as tall as the capsule. A press widens
  the capsule into the field as ever, and the player gives way while the dock is up. The glyph
  buttons beside the capsule stay. A page's own controls in the accessory (the selection's bar,
  the documents' steps) keep the player above the capsule instead. A chat's composer opts out
  (`yields={false}`), since its prompt is what invites a question. The room a page keeps for the
  dock counts no player row while the player is in the capsule's (`data-inline-player`).
- A fixed dock inside a box with a transform rides with the box, so a dock under an entrance
  animation is portaled to the body by its caller, as the reader's is.
- It sits above a page sheet and below the navbar, so it keeps reporting the page in the sheet
  and the site menu still covers it.
- The dock holds one status region for the whole time it is on the page, and says the reader's
  waits from it: `waiting` (the Quran passes "Writing an answer" while the chat answers, and
  "Loading" while a navigation is in flight or a sheet's page is on its way), else "Loading" while
  any wait is held under its `DockHost` (a page sheet's `busy`, a `PageSheetProgress` in a study).
  The stars in the capsule, the field, the sheets and the chat keep quiet (`announce={false}`), so
  a wait is said once, from a region a screen reader is already watching.

## What it stores

Nothing.

## What it touches

The Quran reader (`docs/Features/quran-reader.md`), and site search (`docs/Features/search.md`),
which is this dock called up anywhere, and which gives way to a page that claims search
(`apps/web/lib/search/open.ts`).

## Decisions

- 2026-12-16: The scrim veils the page (its own color over a deep blur) rather than tinting it
  gray. The options have no container, and the page's titles and filters read through them.
- 2026-12-10: Playing, the dock draws in beside the mini player rather than standing full under
  it: the player takes the capsule's row and the capsule a round search button at the trailing
  end, which widens into the field on a press. Two full bars stacked at the foot left little of
  a phone's page and said the place twice (the page's bar names it). It is the `Dock`'s own
  behavior (`yields`, on by default), so the reader's dock, the site search resting on a page and
  a compact dock take it alike; the compact dock's player, which stood in the button's row by a
  rule of its own, now does so this way.
