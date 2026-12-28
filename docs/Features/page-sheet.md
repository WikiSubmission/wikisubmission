# Page sheet

A page presented over another, as Safari and Books present one. Update this file in the same change that makes it stale.

## What it is

One sheet that rises from the foot of the viewport to just beneath the navbar and holds a whole
page: full width on a phone less a rail margin at the sides, a reading column wide on a desk, the
sheet's corners (`radius-sheet`) at the top, the panel's gloss. It scrolls on its own over a
scrim while the page beneath recedes a little and stays where it was. Its bar holds the page's
name and a caption at the leading end, floating over the page in the navbar's glass, and the
page opens on its content a card's padding below it, scrolling under the bar as it goes. The
trailing end holds two capsules of the bar's glass, as the app's toolbar groups its items: the
page's (the sheet's menu and what the page adds) and the sheet's own (on a desk an expand button,
then the lower button, a chevron). It is the reader's way of opening anything, and is built to open any routed content.

A sheet's page set as a page of its own (`PageSheetFrame`, the chat at `/chat`) keeps its bar pinned
under the navbar on the page background.
The standalone toolbar draws one liquid glass surface for the whole group. In a sheet,
the bar already supplies the blur. In both places the highlight follows the pointer
inside the active button, responds to a press and stays visible for keyboard focus or
an open menu. Reduced motion keeps the highlight still.

The same sheet can present its page as a page pushed under the navbar instead
(`presentation="page"`, the Quran's routes): the window beneath the navbar with no edge, corner or
scrim, the bar as the navbar's second row with a back control at its leading end. See Pushed as a
page, below.

## Where it lives

- `packages/reader/src/page-sheet.tsx`: `PageSheet`; `PageSheetButton` (a corner glyph button,
  `@ws/ui`'s `GlyphButton` with `variant="glass"`); `PageSheetProgress` (the tracing star a
  route's `loading.tsx` renders inside it, drawn into the sheet's own frame so it stays
  centered); `useInPageSheet` (whether a component is inside one); `PageSheetFooter` (a bar fixed
  at the sheet's foot for a page's main action); `PageSheetActions`, `PageSheetAction`,
  `PageSheetActionLink` and `PageSheetRow` (below); and `topSheetBody`, which finds the scroller
  of the sheet on top, for code that looks for something by id where the reader is acting.
- `packages/reader/src/sheet-screen.ts`: what every open sheet shares with the screen, the scroll
  lock and the expanded or full-screen choice.
- `packages/reader/src/styles.css`: placement, the rise and lower, the pull, the busy fade, and the
  `.reader-base` recede.
- Web: `apps/web/app/quran/_shell/reader-shell.tsx` drives it from the address for a work
  (`lib/reader/work.ts`, which says which sheets the work raises); every Quran route but the
  front page renders inside it. `apps/web/components/site-verse-sheets.tsx` raises the same
  sheets over any other page. Both draw a sheet's content from one registry,
  `apps/web/components/reader-sheets/sheet-content.tsx`, and name it with `sheetBarOf`. The
  gallery opens one.

## How it works

- The caller owns `open`. The sheet lowers on the lower button, Escape (unless a dialog or the
  dock's field has it), a press on the scrim, or a pull down on touch: from the bar, or from
  anywhere once the page is at its top. A pull past a quarter of its height, or a flick, lowers
  it, the thresholds `Sheet` takes too (`motion.pull`); anything less springs back. There is no
  drag indicator.
- `closeLabel` names the lower button; the reader calls it Minimize, since lowering keeps the
  page as a tab. `onDismiss` adds an x after it, named Close, for leaving without keeping the
  page. `closeGlyph="x"` draws the lower button itself as an x, for a sheet that lowering lets
  go: every stacked sheet in the reader, the chat among them, so a chevron there always means the
  page is kept.
- The bar floats over the page's scroller in the `bar` glass with no hairline, so what scrolls
  shows through it, as under the app's bars. The sheet measures the bar and sets its height as
  `--page-sheet-bar`: the scroller's top padding, the cards' scroll margin (a verse scrolled to
  lands below the bar) and the top of anything the page pins (search's sets, history's days).
  The glass is drawn beneath the bar's contents; the glass controls in the bar take no blur of
  their own, since the bar's glass has already blurred the page, so a scroll redraws one blur
  rather than one under every capsule (eight on a sura's bar before).
- It is one persistent element. Pages change inside it without it moving; `pageKey` changing
  scrolls it back to the top.
- A page on its way finds the bar as it will stand. What a page puts in the bar (its name's
  picker, its second row, its controls) reaches it only once the page is in and the scripts have
  taken it over, so the caller names the page ahead with `title` and `caption` and says with
  `rowAhead` that it fills the second row, whose room the bar then keeps. The reader's frame reads
  all three from the address (`barAheadOf` in `apps/web/lib/reader/places.ts`): a sura, a
  document and the reader's lists are named as their pages name them, in the language of the
  last page seen, or in English on a first paint, where the frame has only the front page's
  names. The name stays where it is as the page's own takes its place. While `settled` is false
  and the bar holds none of a page's controls, what the page then brings comes in with the house
  fade; a page that takes another's place in one step swaps its controls for the last one's with
  no fade.
- In a page the server drew, a script beside the bar writes the bar's height to the sheet as the
  browser first reads it, so the room the page keeps under the bar is right in the first paint.
  The sheet's own measure takes over from there.
- It rises with `@starting-style`, so a sheet that is open on first paint (a shared link) rises
  too. Lowering is a transition out, then hidden.
- When the page inside is taken away while the sheet is lowering (a back button), a copy of the
  page's DOM, taken just before React changes it, stays on screen until the sheet has gone.
- `busy` fades the page and puts the tracing star at the center; a route's loading state puts the
  same star in the same place, so waiting reads as one state however it arrives. The point is the
  middle of what is under the bar, raised by half the room kept for the dock
  (`--page-sheet-foot`), since the dock floats over the foot. That room is the dock's capsule,
  its distance from the screen's foot and a margin above it, and on the page's own sheet the row
  a page puts above the dock while it has one (the recitation's player, chosen verses).
- A page may set its own name in the bar (`PageSheetTitle`); the sheet's own gives way while it
  does. `SheetTitlePicker` is the name a sura and a document set: their place with a chevron,
  the name and the place reached beneath with a ring of how far through, opening the whole run
  in a menu.
- The stars keep quiet; the wait is said from a status region that stays on the page. Under a
  `DockHost` (the reader) the sheet hands its waits (`busy`, and a `PageSheetProgress` inside it)
  to the dock, which says "Loading"; elsewhere (the dashboard, the site's citations) the sheet's
  frame holds a region of its own that says it. A `PageSheetProgress` outside any sheet lets its
  star speak.
- While open, focus moves into it and back to where it came from afterward, unless the dock's
  field holds it (the chat's composer, opened in the tap that raised the sheet), and the page
  beneath does not scroll. The scroll lock is one for every open sheet: the first to open keeps
  what the page had, the last to close puts it back. A closed sheet and a receded one are `inert`,
  so the keyboard and assistive technology reach only the top sheet, the bar and the dock.
- It sits under the navbar and the dock, over the page. Every level and its scrim share one
  layer (`sheet` in the manifest's `layer`, under `dock-scrim`, `dock` and `bar`), so a sheet
  stacks over the one beneath by being drawn after it and never rises over the dock or the
  navbar, however many are up. The page the site's sheets make inert while one is up holds the
  page alone: the navbar and its notices stand outside it (`SiteVerseSheets`' `bar`), so the
  navbar takes clicks over a sheet as it does in the reader.
- `icon` sets a glyph before the bar's title (the sparkle for the chat). `PageSheetActions`,
  rendered anywhere in the page's content, puts controls in the bar's trailing end, before the
  sheet's menu, which stands last as the app's More does, and before its size and close buttons,
  for as long as the page is open;
  `PageSheetAction` is the labeled capsule for them ("New chat"), and `PageSheetActionLink` the
  same capsule as a link ("PDF").
- `PageSheetRow`, rendered the same way, fills a second row of the bar beneath the page's name,
  in the same glass. It holds the page's own navigation (a sura's mode switch, a verse
  sheet's steps to the verses either side). A page without one has a one-row bar. What it holds
  starts at the leading end, in line with the name above, as a toolbar's first item does; a page
  spreads it with classes of its own (a sura's row, the verse steps). The row stands off both
  sides by the step the round buttons above stand off the trailing side, so its end capsules line
  up with the bar's.
- `level` 1 and up are sheets stacked over a sheet, each the same size as the one beneath, which
  takes `receded` and steps back so its edges show around the top one. `depth` (the open sheets
  beneath) sets the top one a step lower for each, so the top edge of the one beneath shows above
  it, and `back`, named for that sheet, gives it a back button at the bar's leading end. Escape
  lowers the top one first. Expanded or at the column is one choice for every level. The reader
  raises its study sheets this way, by the rule in `reading-modes.md`.
- A page that marks its root `data-sheet-fill` fills at least the height under the bar, every
  wrapper on the way stretching with it, so it can pin a line to its foot with `mt-auto`, just
  above the room kept for the dock. The chat pins its reminder to verify that way.
- On a desk the first sheet opens at the column, and its bar has a button to expand it (arrows
  out, then arrows in to collapse again). Expanding asks the browser for the device's full screen
  (the Fullscreen API, on the document, so the dock, stacked sheets and menus come along): the
  browser's own chrome and the navbar go, and the sheet is the screen less a rail margin above
  and at each side, with the page at its own reading width inside. Where the browser refuses or
  has no such thing, the sheet instead takes the window beneath the navbar less the page margin
  above and at each side. Leaving full screen the browser's way (Escape, its exit control)
  collapses the sheet, and the last sheet to lower, whatever its level, leaves full screen. The
  choice lives in the sheet's state, so it holds while pages change and the sheet lowers and
  rises, and resets on a reload. A phone has no button, since its sheet already fills the screen.
- `pageHref` names the full page of what the sheet holds, and an arrow leaving (`ArrowOutGlyph`)
  before the size and close buttons opens it in a new tab, so the page beneath stays. The site's
  sheets give it for a sura, a verse, a document and the reader's lists (`overlayPageHref`); a
  root has no page and the chat expands to its own, so neither has the arrow.
  A sheet over a sheet has none either.
- The route entrance moves a page with a transform, which would carry a fixed sheet with it, so
  an entrance containing a sheet fades instead.

### Pushed as a page

`presentation="page"` on the first level sets the sheet as a page of the section rather than a
sheet over its front page. It is the same element with the same slots (`PageSheetTitle`,
`PageSheetActions`, `PageSheetRow`, `PageSheetProgress`, `--page-sheet-bar`, `data-sheet-body`),
so a page does not know which it is in, and a section moves between the two by one prop.

- It takes the window beneath the navbar, on the page's tone, and scrolls on its own; the page
  beneath keeps its scroll and is hidden once covered. Its page keeps the column a sheet gives
  it (`narrow`, `wide` on a large display), centered.
- `under` says what it stands beneath: the navbar alone (`bar`), or the navbar and the section's
  own bar (`bars`), which the frame then keeps in view above every page.
- Its bar is the next row down, drawn as the bars above it are (`bar-glass`: their tone, their
  sheen, their blur, a hairline beneath), its row held to the navbar's column, so the three read
  as one bar. The leading end holds `back`, the chevron named for where it goes, its stroke on the
  margin the bars above start at (`.page-sheet-back` steps out by the room round the glyph and
  inside it); then the page's name, its controls, and its second row, whose first control
  starts on that margin too. The way back and the name stand bare, a title more than controls;
  glass comes in behind either under the pointer, the focus or a press, and behind the name
  while its list is open. Every other control stands in glass of its own, as the navbar's glyphs
  do a row above, drawn by the engine (`LiquidGlass`), so it swells and gives as they do: the
  groups a sheet's bar draws as capsules are only rows here. For that the bar wears its tone
  itself, where the engine reads the ground it paints for, and the layer beneath it only blurs.
  The modes keep their track. From the large width the
  second row stands between the name and the controls, one row; narrower, it wraps beneath. There
  is no size button, no lower button and no x: `back` is the way out.
- It comes in as a navigation stack pushes a page. On a phone the page crosses the screen from
  the trailing side while the base steps toward the leading one and fades; on a desk it crosses a
  short way and fades. The bar fades in where the base's own second row stood. It leaves the way
  it came. Open on first paint (a shared link), it is simply there. Reduce Motion swaps them.
- `turn` (`ahead` or `back`) brings a page that takes another's place in from that side, once
  `settled` says it has arrived, with the stepper's `step-in-ahead` and `step-in-back`.
- No pull lowers it and Escape leaves it be: the browser's own swipe back is its gesture.
- The levels over it are sheets still. Under one it steps back as the base does, and the sheet
  over it has no back button, as one over a front page has none.
- A band (`panel-surface`) and a line tile inside it keep their page tones, not the inset tone a
  sheet's white asks of them.
- `foot` ends the page: the site's footer, after the page's column and at the window's width,
  inside the page's own scroller, since the footer of the page beneath is hidden with it. The
  page's content fills what shows under the bar first, so the footer starts below the fold
  however short the page is and never stands under a page still on its way. The body's room for
  the dock goes, since the footer keeps that room itself. A sheet takes no `foot`.

## What it stores

Nothing.

## What it touches

The Quran reader (`docs/Features/quran-reader.md`) and the dock (`docs/Features/dock.md`), which
reports the sheet's place.

## Decisions

- 2026-12-27: At the owner's request, a pushed page ends on the site's footer (`foot`), which
  the Quran's pages had been without since they were set as pages.
- 2026-12-27: At the owner's request, the bar of a page on its way is no longer empty but for
  Back and the menu. It opens on the page's name, read from the address, at the height it will
  keep, and the page's controls fade into it. A sura's modes, language and Show are not drawn
  ahead: the mode a bare address opens in is the reader's kept one, which the frame cannot read
  on the server, and the first paint is never a guess to correct.
- 2026-12-25: At the owner's request, the pushed page's bar stands its controls in glass of
  their own, as the navbar's glyphs do: bare, with a flat fill fading in under the pointer, they
  read as ghosts a row beneath real glass. This turns back the bare controls of 2026-12-09 for
  the language, Show, play and the menu. The way back and the sura's name stay bare, with glass
  under the pointer. Back was tried in the section's bar, before the trail, for an hour and
  returned beside the name.
- 2026-12-10: At the owner's request, the sheet's menu stands last in the bar, after what a page
  adds (a sura's play), as the app's More stands last; a page's second row starts at the leading
  end, in line with the name and the bars above, rather than centered (a topic's tabs); and a
  page's back chevron meets the margin the section bar's words start at, where its glyph's own
  room had set it a few points in.
- 2026-12-09: At the owner's request, the navbar takes clicks while a site sheet is up (it had
  stood inside the page the sheets make inert, so a press fell to the scrim), and a sheet with a
  page of its own has an arrow that opens that page in a new tab. The app has neither a navbar
  under its sheets nor tabs, so neither is carried over.
- 2026-12-09: At the owner's request, on the branch `exp/sura-bar`: the pushed page's bar read as
  a strip of its own (a gloss band, the cover's painting smeared through its blur, every control
  in a capsule) under the bars above it. It now takes their glass, its controls bare, and on a
  desk its second row joins the first. A sheet's bar is unchanged.
- 2026-12-09: At the owner's request, tried on a branch and approved the same day: the first
  level can present as a page pushed under the navbar, and the Quran's work asks for it. It keeps
  what the sheet was made for (the front page stays beneath with its scroll) while turning back
  part of "Chapter pages as full pages" in `docs/Rules/tried-and-retired.md`. A sheet remains the
  default, and the dashboard and the site's citations are unchanged. The same day, on review:
  the section's own bar stays above the page (`under="bars"`) rather than giving way to the
  page's bar, so the front page and the reader's places are always one tap away.
