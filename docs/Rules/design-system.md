# Design system

A method, not a look. Short enough to check a screen against.

For a screen change, start with [page and section layout](#page-and-section-layout).
Use the [review checklist](#screen-review) on the finished screen. The
[primitives](primitives.md) describe how the shared components behave.

## Inputs

- Product: WikiSubmission. Open tools and creative works that make the message of God freely
  accessible and examinable.
- Owner: WikiSubmission, a nonprofit.
- Direction: Quiet library, chosen 2026-09-13 from three boards. The text is the object.
- Identity in one line: the mission (`site.mission` in `packages/site`), which the Brand page
  opens on. "A quiet library for the message of God", settled 2026-09-13 with the design handoff,
  was retired at the owner's request on 2026-12-29.
- Philosophy: Apple and Robinhood inspired, with clear headings, generous cards, compact controls,
  and calm rows. One system sans carries the interface; serif belongs to scripture. Sheets and
  the floating dock keep the reader's place. Dynamic Type and Reduce Motion are honored.
- Ground: Apple's system backgrounds, nothing custom, the page the deepest tone in both
  appearances so the bands lift from it the same way in each. Light is a white page with `#f2f2f7`
  bands (`band`) and white panels and cards; dark is black with `#0d0d0f` bands, `#1c1c1e` panels and
  `#2c2c2e` cards (changed 2026-10-01 from a gray light page with white bands, which read as the
  reverse of dark). The dark band is a step off the page, not the panel's tone: at `#1c1c1e` the
  cards, chips and glass on a band read as gray on gray, where on the page they lift (changed
  2026-12-18 at the owner's request). Secondary text is Apple's opaque grays, never
  an alpha label; in dark the second tier is `#d1d1d6` (changed 2026-10-01 from `#ebebf5`, which
  stood beside white as white, so "Sura 44" and its name read as one tone). The page carries no tint; violet is the accent.
- Surfaces: solid objects with an Apple gloss. A card is frosted glass (`card-surface`,
  2026-12-02): a translucent body (`card-frost`) over the blur, a sheen down its upper half,
  light caught along its top (`card-rim`) and just inside its edge, a little shade at its foot and
  the soft lift beneath (`glass-lift`), with no stroke round it (2026-12-16, an outline made it a
  box), so a card stands off a white page and reads as a lit pane on a black one, where
  a solid white card was a ghost and a solid gray one a flat slab. In dark the frost, rim and
  sheen stay low and the lift is under half, since the tone already tells the card. A sheet is near-opaque
  surface color over a backdrop blur, with a sheen fading from the top edge and the liquid glass
  edge: a specular rim where light catches the top and bottom (`glass-rim`) and a shade at the
  sides (`glass-shade`), inset, so a capsule's rim thins toward its ends (2026-10-08, after the
  Liquid Glass material; Button and the switch's knob take it as `glass-edge`). A control's glass
  also darkens just inside its foot in light (`glass-depth`), as a lens does. In dark the rim is
  faint and surfaces still lift by tone. The bar is the one exception: the navbar and its menu
  (`bar-glass`, translucent over a stronger blur with a sheen down its height) and what floats over
  the page are liquid glass. What floats is Apple's regular material, the same in light and dark
  (2026-10-09): a frosted body (`bar-float`) over a 24 blur, a half-pixel highlight along its top
  (`glass-rim`), a half-pixel stroke round it (`glass-stroke`) and a soft lift (`glass-lift`), with
  no gradient. The dock, quiet and danger controls and the segmented track take it as `bar-float`;
  menus and popovers as `glass-float`. Glass controls that belong together share one capsule, as
  the app's toolbar groups its items (`glass-group` on a `bar-float`): the controls inside lie in
  its glass with none of their own (a sheet's bar, the dock's steps). Over a picture, floating glass turns clear, as iOS's clear glass
  over media: a page's picture header is `on-media`, and glass inside it takes a near-transparent
  white body, a brighter highlight and stroke and white ink (`media-glass`), so a back button
  over a photograph reads as glass rather than a gray patch (2026-10-09). Content surfaces stay solid, but for cards, which are frosted (above). Controls are glass (2026-10-08): the primary button, the one action
  that leads, is tinted glass (`glass-tinted`, the accent frosted with a sheen and the glass edge);
  a choice made (a selected chip, a toggle that is on) is prominent glass (`glass-prominent`, the
  first ink the same way); the rest are the floating glass or the panel. Ghost surfaces, faint fills, and
  faint text are bugs.
- The liquid glass is drawn (2026-12-16, at the owner's request): on the site an engine
  (`LiquidGlass` in `packages/ui`, the code in `packages/ui/src/liquid-glass`) paints the body, rim
  and lift of a control behind its words, swells it a little under the pointer and lets it give
  under a press. What floats over the page (the dock, menus, notifications) is clear and bends
  what passes beneath it. A control in the page is painted in its own color, since it lies on a
  flat one. A card in the page is never the engine's, nor is a label on a picture: each is the
  stylesheet's glass. The mark that says a card or a row opens (`OpenMark`) is the engine's, on a
  page's few choices alone. The reason is speed: clear glass pictures the page for every element that
  wears it, which for a shelf of cards took whole frames of a scroll. The stylesheet's glass is
  also what stands until the engine has loaded and wherever it does not draw (no WebGL 2, reduced
  transparency, forced colors), so a control always keeps its glass class. The apps have the
  system's own glass and take none of this. A text field and a small bordered button are the
  stylesheet's glass always (`glass-rest`, solid, no blur): a field's element holds only its words,
  and a table holds the small buttons by the dozen. A list, a table and an empty panel lie on a
  card's glass without its blur (`card-flat`), since each can be as long as the page.
- Accent: deep violet, light `#341e76`, dark `#9a84ea` (raised on 2026-09-25 so it reads at AA as text on the dark panel and card). Darkened two steps on 2026-10-08 from `#4a2aa6` in light; the dark accent stays, since it sits at the AA floor as text on the card, and only its fills (the tinted primary button, the switch's track) took the darker steps, the button's label turning white in dark to keep its contrast. It marks the one action that leads (the
  primary button's tinted glass) and a live state (a playing verse, a field being typed in, a switch
  that is on, a link in prose); every other control is glass without it. Decorative accent is a bug, with one exception: an
  accent backdrop, which every top-level area opens on, once per page on its opening section. A
  page header (`Page`'s `header`) opens on the page ground, where the area's hairline drawing reads at full strength, and
  leans part of the way to the band by its foot (`.page-head`), so its end is seen with no line and
  no block of color; the content opens on the page ground close beneath it, its first stripe (`Bands`)
  ending as close as it starts, and a section further down may take the band (the owner's, 2026-12-16: the header as a band, the content as a band, a
  hairline between them and no edge at all were each tried and set aside). A picture covers the band
  where a page has one, at the same depth, so a title does not move between sibling pages; until
  it has loaded the header is the plain band, with no shade and no drawn placeholder, its words in
  the page's inks (`.header-picture`). A card that is one link steps its frost under the
  pointer (`.card-link`), darker in light and lighter in dark. A title band that is a `Section` of its own keeps the page ground
  and may ask to `fade` into the page at its foot, case by case. The home
  takes the meridians, and the Quran front page's title band the `flourish` with the fade
  (`docs/Features/backdrops.md`).
- Tiles: six deep tones (`tile-indigo` to `tile-plum`) belong to the geometry on cards, where a set
  of things to browse needs telling apart. They carry white words and never mark an action. A link
  preview card with no picture takes its area's tone across the whole card, one tone to an area
  (`docs/Features/metadata.md`).
- Faces: the system sans carries headings, entry names, navigation, body copy, and counts. Compact
  badges may use the smaller `badge` role; ordinary interface text keeps its existing floor.
  Counts use tabular figures. The serif voice remains for the Reading scroll and quoted scripture
  (the introduction and appendices are set in the interface face); the Verses and Words modes set the translation in the
  interface face at the same size (`verse`, 2026-10-01). Amiri
  Quran remains the Arabic scripture face, bundled in the app and loaded when needed. Persian and
  Urdu, in any role, take Amiri (`naskh`), the same family with the letters Amiri Quran lacks, about
  a third over the role's size (1.35) on the role's line, upright, on the site and in both apps, so
  a translation and the scripture beside it read as one hand: its verses, subtitles, notes and the
  Basmalah's translation alike, never slanted or letterspaced, which parts joined letters. Latin
  among it keeps the interface's face on the site. Left to the language tag the system set a
  slanted Nastaliq that read small. Link preview
  images, whose renderer cannot reach system fonts, set in Inter, scripture included, and use it
  nowhere else.
- Geometry: controls are capsules. Cards 20, sheets 24, rows and focus shapes 10. Buttons and
  selects are 32 tall by default; a hero action or form field can use 44. Labels use medium
  weight, with 12 horizontal padding on small buttons; the primary button's label is a step up, at
  the heading's weight. Swift's button styles draw the same two boxes. Table rows are 36 on a desk
  and 44 on a phone. Search and filters occupy separate lines above a table. Row descriptions sit below
  their titles instead of competing with them on one line.
- Hover: a dedicated neutral wash, 4% in light and 6% in dark. Hairlines stay in place. A
  control of drawn glass also swells a little under the pointer, and so does a card that opens
  something (`.swell`, `motion.press.card-hover` and `card-press`; 2026-12-16, at the owner's
  request): CSS on the same springs, by less, since a card is larger, lit under the pointer as a
  control is. A card that only holds words stays still, but for a verse's, whose glass moves behind
  words that hold still. A bare control in the reader's bar takes its glass under the pointer. A `PickTile` swells a little more, being small, and starts to round toward
  the circle it becomes when chosen (2026-12-22). Those are the only movements a hover makes. Filters
  are the same glass as the pills beside them at rest, prominent glass when selected; the fill and
  its ink change in the same frame. Violet stays with actions and
  live reader states. Press feedback is liquid glass: the control grows and lights from within
  beneath the pointer.
- Focus: keyboard focus is a 2 accent ring set 2 off the control (`focus` in the manifest), so it
  reads on a filled control (a primary button, a switch that is on). It is the keyboard's alone:
  after a press (`data-input` on the root, `INPUT_SCRIPT`), a focus a menu or a sheet moves as it
  opens draws no ring. Inside a sideways scroller or
  a list on one panel, which clip what overhangs them, it is drawn just inside the edge; a shelf
  keeps room for it outside its cards instead, since a tile's tone would hide it.
- Art direction: the crescent-and-tree mark, grayscale pencil illustration, used as a mark and
  never as a backdrop. A set of fifteen warm monochrome figures on transparent ground, in
  `packages/ui/assets/figures`, each assigned to a surface by meaning (`apps/web/components/figures.tsx`); no page draws one
  today, and the Brand page stopped listing them on 2026-12-29. One
  figure per surface, at a manifest size (hero 320, section 200, card 96), on the page, never
  cropped, never a backdrop. Their ochre is artwork, not a UI color. No photography.
  Generated paintings are a separate set: a card backdrop sits behind a tile's words, and a
  section graphic may stand as a framed picture between two sections of a room (not a document),
  at the card radius and with no words over it. See `docs/Rules/artwork.md`.
- Forbidden: drop shadows (but the light lift of floating glass and of cards, below), decorative accent, hover movement (but the swell of drawn glass, of a card that opens something and of a `PickTile`), restyled system chrome, exclamation
  marks, decorative backdrops beyond the one opening backdrop above, ghost or translucent-over-page surfaces (a card's frost is the one, and reads as a pane, never a ghost), faint text, a control
  that is not a capsule (controls are capsules since 2026-09-13), and eyebrow-style components
  of any kind: no small label, mono line, or overline above a title or a group. Headings carry
  their own weight.

## The manifest, slimmed (2026-09-13)

After the brand page showed the variety, the manifest was cut to what the screens use. Color was cut to
the ideas the screens use: page, band, panel, one fill, glass and its highlight, three inks, two hairlines, scrim,
accent with pressed, wash, and ink, danger, success. Type is 14 roles: hero, title,
heading, reading, verse, entry, body, label, label-sm, caption, footnote, readout, quote, arabic.
Since then (2026-09-24): `display`, the one title larger than hero, for the Quran front page;
`headline`, the bold interface line Apple names so, for words on a colored tile; `numeral`, the
same face at 40, for a figure a tile leads with; `subhead`, Apple's Subheadline, the interface
face at 14 regular, for table cells and the line beneath a choice (2026-09-27); `danger-wash`, the
danger ink's tint behind a danger badge (2026-09-27); `inset`, the tone a borderless card takes inside a
white panel or sheet; `lead`, the interface face at 18 and a weight step up, for the line beneath a
page's title (2026-10-05); `page-title`, what `hero` is on a phone, 40, so a page's title leads the
`title` headings under it there too (2026-12-16); and the six tile
tones for geometry. Space is the named rhythms in the manifest. Anything removed had one use or duplicated a neighbor. The
Transport and player wait for the audio feature and are not in the system today.

On 2026-10-05 the near twins went, so a choice between two names is a choice between two looks:
`readout` (identical to `subhead`) and `footnote` (15, between `subhead` and `body`) became
`subhead`, `entry` became `label`, and `headline` (20) became `heading` (22). Fifteen roles remain.
The rhythms became a scale named by size, `xs` 6, `sm` 10, `md` 16, `lg` 28, `xl` 40, with the rail
gap (12) folded into `sm`; the margins, control paddings and hit sizes keep their names, since
they say where they belong. A retired name goes from the web and the iOS app in the same change;
the Swift package keeps no deprecated aliases (2026-10-17).

## 1. One source of truth

- Every visual value lives in `packages/tokens/tokens.json`.
- Generators write `generated/tokens.css` and `Tokens.swift`. Nobody edits a generated file.
- `pnpm lint` (`scripts/lint-design.mjs`) fails on raw colors, sizes, shadows, hover movement,
  and dashes outside the system. A value in a client and not in the manifest is a bug, not a
  variant. `pnpm tokens check` only says the generated files match the manifest, and `pnpm tokens
  build` refuses a manifest the outputs would get wrong: a role naming no face, a role below its
  face's floor, a rename pointing at a removed name.
- The web's breakpoints are the manifest's (`breakpoint`: `md` 768, the narrow one, and `lg`
  1024, the wide one). Tailwind's `md:` and `lg:` read them, and a stylesheet reaches them with
  `@variant md`, never a written width.
- The stacking order is the manifest's too (`layer`, named by surface: `backdrop`, `raised`,
  `subbar`, `menu`, `sheet`, `dock-scrim`, `dock`, `bar`). A class is `z-sheet` and a stylesheet
  reads `var(--z-index-sheet)`, never a number, so a new surface takes its place by name.
- Platforms may add what they genuinely need (hover on web, the press gesture on touch) on a
  line marked `tokens-allow` with a reason.

## 2. Roles, not values

- Type is the fixed set of roles in the manifest. Call `text-title` or `.role(.title)`, never a size.
  Each role names an Apple text style so iOS scales with Dynamic Type; web sizes are the defaults.
- Each face has one job. Floors (`floor` in the manifest, which the build enforces): voice never
  below 14, interface never below 12, instrument never below 10, Arabic never below 16.
- On iOS a role takes the manifest's size, scaled with Dynamic Type from its text style, and a
  compact width takes the role's `phone` metrics, as a phone does on the web.
- Italic means three things and nothing else: a quoted verse set apart, a sura subtitle, and a
  footnote. Never in a right-to-left script, which has no italic: there it stands upright.
- Color is Apple's semantic set: page, band, panel, one fill, three ink levels, two hairline levels,
  one glass with a highlight, one accent with pressed, wash, and ink, danger, success. Every ink
  that sets text, the status inks included, reads at AA (4.5:1) on the page, band, panel, card and
  inset in both appearances, and the generator's test checks it: `success` is a darker green in
  light than the system's (changed 2026-10-06 from `#34c759`, 2.2:1 on white), and `danger` a
  lighter red in dark (from `#ff453a`, 4.1:1 on the dark card).
  The ink on a filled control, a tile and a badge is `accent-ink`, white in both appearances; a
  filled control that carries it (the primary button, the switch's track, the accent pill and
  badge) is `tinted`, the accent frosted, which in dark is deep enough for white to read where the
  lighter dark accent is not (2026-10-10; until then `accent-control` and `accent-control-ink`
  did this with a second violet and a black ink). Anything else belongs to one feature and is
  named for it. On 2026-10-10 the set lost eight names that said one thing twice: `glass-hi` is
  `glass-rim`, the two control sheens are `control-sheen`, `tinted-ink` is `accent-ink`, `veil`
  is `accent-wash`, `panel-hover` is the `hover` wash. `warning-wash`, never used, went on
  2026-10-17.
- Spacing is a scale named by size: `xs` 6, `sm` 10, `md` 16 (a card's padding), `lg` 28 (between
  sections of a page), `xl` 40. Edges keep their own names: page margin 20, sheet margin 24, rail
  margin 8, desk margin 40. Three margins carry every edge, through the `Shell` primitive
  (`shell-gutter`) on web and `pageGutter()` on iOS. Control padding
  is exact and off the grid so filled and hairlined controls share one outer box.
- Four UI radii (control 10, card 20, sheet 24, pill), one hairline width, three icon sizes.
  Devices on marketing surfaces are the app's own renders, cut from their ground, never a
  drawing of an interface that has not been designed.
- Hairlines and the card fill are alphas of the ink, so they sit on any wash in either appearance.

## 3. One grammar, many rooms

- The primitives in `docs/Rules/primitives.md` carry the product: Shell, Section, PageHeader,
  Verse, Card with List and Row, Input, Sheet, Button. New screens compose them.
- Sections separate by alternating treatment. The band is flat: no hairline, no sheen, no
  highlight, the footer included.
- Rooms differ by tone, crop, motion, and texture, never by a new layout.
- A new primitive is a written decision in `docs/Features`, not a local improvisation.
- Distinction comes from spacing and type. A card is frosted glass, edged by light and never by a stroke.
- No drop shadows, but two: glass that floats over the page (`bar-float`, `glass-float`) is lifted
  on a soft, diffuse shadow, `glass-lift`, drawn only by the tokens, in light and dark (2026-10-09),
  and a card stands on a smaller one (`card-lift-y`, `card-lift-blur`, 2026-12-02); a row that
  scrolls keeps room for it (`.shelf-row`), and in dark its cards have no lift, since the next
  card's shade fell across the row (2026-12-16).
  Otherwise lift is glass over content, a hairline, and space. The glass edge is inset lines.
- What scrolls beneath the bars softens as it nears them (a progressive blur below the lowest bar,
  `styles.css`), in light and dark.

## Page and section layout

Start with what the reader came to do. A page title names the place. A short line beneath it
explains what is here when the title alone leaves a question. Give the first useful content a
clear start. On Music, a heading tells readers why those tracks lead. In the Library, the
works themselves lead. Counts alone do not need a row of cards above them.

| What belongs together | Placement |
| --- | --- |
| Page title and context | In the header, on the same leading margin as the content. Put a work's topics directly below its details. The chips already say what they are. |
| Controls that change the entire page | With the header. On web search, put the result filters under the query. On long dashboard pages, let the globe and description scroll away and keep the essential controls in one compact row. |
| A section and its description | Give the title its own line. Put a count, date, sign-in summary or explanation close below in lighter type. Keep that information visible while folded. |
| A title that opens or folds something | Keep the chevron next to the last word. A fold turns down when open. A link points forward. Keep an ordinary list row's disclosure at its trailing edge. |
| Separate actions on a section | Group their buttons at the trailing edge of the title, or on a line of their own between it and the content, with less space between them than between the set and the title. Keep the title readable and let controls wrap together on a narrow screen. |
| Search and filters for one table | Keep them with that table. Give the field room to type, then a row for useful filters. Clearing filters keeps the query and sort order. |

Keep a change of presentation local. Switching Communities between cards and rows
should keep the same places, order and filters. On iOS and Android, a page's search
opens from the bar and stays within reach as results scroll. Lists dedicated to
search can keep the field visible. The web dashboard keeps its list search above
the table and its page finder above the scrolling navigation.

A short status or a permission button can belong beside a name. If the text explains the
name, qualifies a number or takes a sentence to read, give it its own line. In a navigation
panel, let short links wrap as a group so each chevron stays with its name.

On the web, let a full page's header fade into the page ground. Start the first section
on that ground and use bands for later full-width sections. In a dashboard column,
keep the page ground throughout and use the shared fading divider between groups.
A sheet keeps its own background and margins.

## Things that are made

The pattern that came out of Music and Studio (2026-12), and where to start for any section
whose things are made, brought in or published one at a time. Records that are many and compared
(members) stay a table with a sheet; the Library's works are found in a table and open as pages. The dashboard's frame is
[One flow](../Features/dashboard.md#one-flow); the parts are in
[Primitives](primitives.md#one-flow).

**A thing is a page, not a form**

- It has its own page: the thing itself (picture, clip, player), its name, its acts, then a
  sentence saying what it is. The words of the sentence are changed where they stand.
- A record already kept as data (a verse) is a page of the same kind: its words stand at reading
  size and are changed where they stand, one language at a time, never a sheet of every field.
- There is no Save. A change saves as it is made and can be undone from its toast.
- Several things are changed with the same sentence, said of all of them. An answer goes first
  to those without one.
- What must be said before it is public is a word in the accent, and the act that needs it opens
  that word. Everything else is optional and shows as a word to add.

**Ask for as little as possible**

- Ask where it goes before asking for the files: the category, then the collection.
- A thing takes what its collection already says (credit, source, rights, terms) and is told
  apart only where it differs.
- Start on one stated default. Do not ask a second time for what a name or a file already says.
- What decides the result, and costs something to get wrong, is shown and settled before the
  press that makes it.

**AI waits to be asked**

- It is pressed for, never run by itself on upload or on arrival, a cover included.
- It fills only what is empty. What it offers stands on the thing to change or let go, and
  nothing is saved until it is kept.
- Rights, terms, credit and who is pictured are a person's to say.

**The home of a section**

- It opens on the way to add: the most common one first, anything experimental after it and
  marked so.
- Then what is newest, then a part for each kind, each name opening all of it.
- One line holds the search and where things stand (All, Unlisted, Live).
- Each part's Add is at the end of its heading.

**The public side**

- A thing is live or unlisted, and nothing else. What is live is open to anyone; what is unlisted
  is on no list, and opens only from a link shared while it was live.
- The public sees the credit a thing gives, never the account that keeps it.
- The works lead. Ways in are one plain set of cards, and a bar that repeats them waits until
  they have passed.
- Terms are a few sentences at the foot with one default. A thing with other terms says so.

## 4. Motion

- Durations: fast (label flips), snap (symbol swaps), settle (expand and collapse), page (a
  route's content entering), turn (a page of the book turning over), pause (a prompt standing
  alone before its first sample), form (a backdrop forming in, once), drift (a backdrop's ambient
  drift), trace (a line drawing itself and letting go), type (the step between letters of a line
  typed in).
- A sheet lowers on a pull past a quarter of its height or a quick flick (`motion.pull`), short of
  both it settles back; every sheet that lowers on a pull takes the same two values.
- One press gesture on filled controls only: buttons, the play control, dismiss and clear
  buttons. As Liquid Glass presses (2026-10-08): the control grows to 1.05 on the `press` spring
  and a light rises inside it beneath the pointer (`GlassLight`, mounted once at the root, moves
  it there), then it settles back on the `release` spring with a small overshoot. A hover raises
  a faint light. Springs are `motion.spring` in the manifest, a duration and a bounce as SwiftUI
  names them, drawn on the web as `linear()` easings. The iOS app keeps its 0.98 press. Links,
  rows, and text change color only and never scale. One exception, at the owner's request: a word in
  Words and in the Arabic line of Verses grows to 1.06 under the pointer, never under Reduce
  Motion.
- On the web, fade in the main content over `motion.duration.page` when it appears, including
  direct links and refreshes. The route template can arrive before the content. Keep the fade
  on the main itself so it starts when there is something to see. On a route change,
  `PageTransition` in `apps/web/components/page-transition.tsx` fades out the previous page
  and handles scroll on arrival. The navbar, dock and shared section bars stay in place.
  Filters change in place. The reader and dashboard keep their own navigation: a dashboard page
  below its section comes in from the trailing side, and from the leading side on the way back.
- Entrances: a section marked `reveal` is in the markup and shows as it is until the page has
  hydrated; then, if it is below the screen, it waits hidden and rises once as any of it comes
  into view (`Reveal`, an observer, never the scroll's position), so where the script does not run
  nothing is hidden (2026-10-29: a library computer's browser showed the home page's sections as
  empty bands) and a scroll flung past a section cannot leave it part faded (2026-12-03, which
  replaces the view timeline and its fixed `12rem` length). The sheet rises and its scrim fades
  over `settle`. Every interactive element eases its color over `fast`.
- One surface moves with the scroll itself: Studio's opening, whose works come together as the page is scrolled (`studio-opening.css`), at the owner's request. It is CSS alone, and Reduce Motion or a browser without scroll timelines shows it whole. Nothing else ties motion to the scroll.
- Reduce Motion stills every backdrop and removes every entrance and transition. Nothing flashes or pulses.
- Animate at the source: wrap the state change, let the appearing view carry the transition.
- Controls never move on interaction. Same height empty, filled, and focused. Reserve slots.

## 5. Chrome discipline

- Never restyle system navigation chrome. Put the voice in the content.
- A modal is told apart by light, not by gray. Its heading sits at the head of its content.
- No drag indicator. One dismissal grammar: chevron lowers, x closes a flow, Cancel and Save for an editor.
  Never a chevron and an x on one sheet. A player's sheet has the x, which puts it away and leaves what
  plays playing; the mini player's own x ends it.

## 6. Product laws

1. At a glance: show the thing itself, small, rather than a label pointing at it.
2. Zero-cost structure: derive from what the person did, never ask at entry.
3. Delay decisions: one default, one primary action, advanced controls behind one quiet door.
4. Keep categories apart: presented (scripture, appendices), played (audio, prayer times),
   entered (search, notes). Never blur their treatments.
5. Capability without an account. An account buys durability, never features; the one exception
   is more of what costs us per use, a larger daily allowance of AI answers. Lead with what it
   carries forward.
6. Privacy visible where it matters. If content leaves the device, the screen says so there, reversibly.
7. Safety and limits in plain words, before first use, on the page where the action happens.

## 7. Controls and marks

Each of these was corrected more than once; check a screen against them before it is shown.

- A button's label stands whole, at the size the design gives it, on the narrowest phone (375
  wide) and beside its neighbors. When it does not fit, shorten the words. Never let it
  truncate, and never step the buttons down a size or stack them to make room.
- A symbol stands bare, in an ink: the second ink, or the accent where it marks the one action.
  Never on a colored square, a tinted tile, a circle or a plate. Tile tones are for content
  tiles (suras, works), never behind a symbol. The one exception is a link preview card with
  no picture, which is its area's tone with the area's glyph large on it
  (`docs/Features/metadata.md`).
- A control or a badge is not pinned to the far edge of a heading's line because the line had
  room; set there it reads as a property of the heading. It takes its own line and real space.
  A data row's own control stays on its row.
- Nothing judges what is typed while it is typed: no live tally, no offer that pops up. Checks
  report when the action is asked for.
- A list that will grow is chosen in a sheet with a search, never laid out whole as chips.
- Before adding a container, an accent, a figure, a primitive or a sentence, cut it and see
  whether the screen still works. It usually does.

## 8. Space, arrival and feedback

- Spacing is the most frequent correction. Related things sit close and read as one unit: a
  title and its author, a title and its description, a label and its value. Gaps are the same
  between like components and between the site and the app. No dead space under a header and no
  loose line spacing.
- Content arrives whole, with the house fade, once it has loaded: no pieces popping in, no
  layout shift, no loader inside a loader, no raw id or loud placeholder shown first. A tap is
  answered at once. A picture's placeholder is the plain secondary fill, with no tone, glyph,
  shade, rim, mark or words on it; a drawn stand-in is only for a thing with no picture, or whose picture
  failed.
- A sheet or a card never changes state or size just before it dismisses, or when a control
  inside it is tapped.
- An error or the result of an action is a toast, never a line of red text or a word such as
  "Copied" set beside the control.
- Something long to be read and approved opens in a sheet over its page, its act in the sheet's foot; the
  page keeps one card that opens it.
- Be generous with line limits: a title, an author or a description cut short is a defect.
- A check says a thing is selected. It is never the glyph of an act that would select it.
- The large buttons under a record's title are words alone, but for the way to its public page, which keeps
  its arrow. An act within the page has a glyph before its words; Cancel has none. What takes something away is `destructive`, even where Undo brings it back.
- An act beside a capsule is a capsule. A bare glyph there floats, with the empty half of its own round
  target read as a gap.
- An icon leads its label, keeps a fixed width, and aligns with the first line of text that
  wraps. An icon that acts is a real button. Chevrons, icons and checkmarks sit centered on
  their text; check this before handing a screen over.
- Reading text is one regular weight everywhere, neither thin nor bold. It was changed in both
  directions and put back; do not change it again without asking.
- A change to the site is checked at a phone's width: nothing cramped, cut off or pushed off
  the screen, tables included.

## Screen review

Use the changed screen and one other caller of the same primitive. Check the relevant
rows in light and dark appearances. For shared features, compare web, iOS and Android.

| Try | Look for |
| --- | --- |
| Open a direct link, then navigate to the same place from a menu | The same view is selected on arrival. No first-tab flash, duplicate title or second spinner. A pending panel centers its loader in the space available. |
| Scroll slowly past the header and back | The compact title appears whole, without a momentary ellipsis. The first row, anchors and keyboard focus clear the pinned bars. |
| Try the longest title, a large count and the narrowest supported layout | Captions wrap under their labels. A value such as “7 days” stays together when room exists. Only a deliberately scrollable control or table pans sideways. |
| Hover and focus the first and last controls, then change the selection | The entire glass edge and focus ring remain visible. No white outline at rest in light mode. A fitting tab row stays still while its lens moves. |
| Search, filter, switch view and clear | The result count, active choice and content agree. Keyboard and touch can reach the same actions. Clearing a field keeps focus there. |
| Compare no data, zero, a partial day and a failed read | Each has its own meaning. Check that labels, totals and table values still agree after a range change. Try reduced motion and read the chart without hovering. |
| Open a view-only record and an editable one | Access explains who can act and why. A permitted action is easy to find. Returning from a sheet preserves the list and its position. |

## Small things that get sent back

- Keep web sheets centered with room around all four corners, even on a phone.

- On the home page, a community dot opens the same details as its name. Keep a divider
  between the areas and Online groups, above the link in a column and before it in a row.
  Show the directory picture and counts even when the community has no description.

- Every page ends on the site's footer but the chat's. A page that scrolls on its own over
  another (a sura pushed over the Quran's front page) carries the footer inside its own scroller.

- On recitation portraits, keep the language at the top right, English above the native name.
  The reciter's name stays at the bottom left even when the language is blank. Check stubble
  and short beards against each jaw. A change of palette leaves hair in natural tones.

- Keep square music artwork square in Featured so the card never cuts off the top or bottom of the picture.
- On Home, keep the book's actions together as glass buttons under the shelf. Continue belongs
  on its illustrated card on the Quran page, alongside Daily reading and the verse of the day.

- On the home page, the whole Studio banner opens Studio. Keep its name free of arrows and
  chevrons, WikiSubmission and Studio in one font, Studio in the secondary ink. They share a line
  from a tablet up and take one each on a phone, where a single line is too small to lead.

- A glyph alone never stands among buttons with words. On a page's head each act says its name; a
  bare star or bin belongs at a row's end.
- On a card over a picture, the name and the line beneath it stand as close as on a tile.
- The Line at the foot of a page lights as it appears, so a press at the top of the page is seen to
  have opened something beneath it. Nothing may open there in silence.
- In Studio, write collection settings as short sentences. Keep “Sort files” beside the editable
  order. The choices open in place. Leave out the separate dropdown and instructions.
- Add a contributor at the end of the contributors row. Center a link in its chip. Long tags wrap
  within their column with the remove button in reach. The Keep action already marks suggestions.
- Words cut short on a tile or a card are shown whole on hover. A chip's glyph, words and quieter
  note stand on one line, with its remove button or without.
- A picture that shows one of many while nobody points at it moves on to the next by itself, slowly,
  and stops for anyone who asked for less motion.
- A page about one thing says few facts at once. What is optional is folded under one name, never a
  cloud of words to add.
- A collection shows its standing in the same menu as a file. Public page is a primary button.
- How much of a whole is there is a bar, as the dashboard draws it, never counts written out
  ("59 of 114"). In a list of parts, a part that is whole is its name alone.
- The one of a list that is live (the voice reciting, the track playing) is plain at a glance: the
  accent wash and its mark in the accent, never a check alone beside another glyph.
- A sheet about a thing that can be heard has the way to hear it.

The owner has corrected each of these more than once. Check the ones that apply before
handoff, on every platform the change touches. When a new one is corrected, add it here in the
same change.

**Facts and links in a line**

- One fact is said once and in the same words wherever it is shown. A collection's terms and its
  files' terms are one mark, never split into marks that read as two answers.
- A few questions or choices about one thing stand one to a line at the page's own edge. A wall of
  chips is for many, and drifts; a few dealt into it stand ragged.
- What a thing's menu offers in its list, it offers wherever that thing is open (a track in Now
  Playing).
- A name in the site's or the dashboard's phone menu that opens a place has the chevron after it.
  Its pages stand under it, not a second row named for it.
- A count or a name beside a title is a glyph and a word (a picture and 24, a person and their name), never a
  sentence. What the glyph stands for is said to a screen reader.
- An address to write to is a button that says what it does (Ask a question), never an underlined
  email at the end of a paragraph.
- A row of choices that holds more than it shows scrolls sideways. A grid cut at six says that six
  is all there is.
- A value that scrolls sideways never moves up and down.
- A page inside another says its own name, with the way back over it: a glass button named for the
  page above (`Graphics`), on what a section holds: a collection, a file, an artist. Never the
  section's header still standing over it. A view chosen in the section's bar needs none.
- A name that is read later never stands in as its address or ID. The row waits, or is there whole.
- Tiles of several kinds say which each is, a small glyph at the picture's bottom trailing corner
  (`MediaTile`'s `mark`). A list of one kind needs none.
- Previous and Next belong to what they step through and stand on its ground, never in a band of
  their own.

**Chevrons and titles**

- A chevron belongs to the last word of its title: `xs` after it, on the title's line, never
  pushed to the row's far end. Web `inline-flex items-baseline gap-xs` with `heading-chevron`,
  iOS `HeadingChevron`, Android `SectionHeader` and `RegionLink`.
- A title that opens another page points forward, in the second ink. A title that folds what is
  under it points down while open and right while folded, in the accent. Never an accent
  chevron on a link, and never a fold where the reader expects to go somewhere.
- Decide per page whether a group folds or opens. A page made to browse every item (Communities)
  links its titles. A summary of it on Explore may fold.
- A card that opens something says so when nothing else does. On a page whose few cards are the
  choices (a vicinity's communities), set a small chevron at the bottom trailing corner, after
  any mark already there.
- On the site, the round chevron or arrow that ends a card or a linked row is the liquid glass
  (`OpenMark`), as the copy button beside it is, and moves with the whole link. Never a flat dot
  or a bare arrow in a column with a glass button.

- A choice that finishes a heading (Explore by recent, category or subject) is words of the heading, in its
  own type, each on a short rule: the chosen one bright over the accent, the others dimmed over a
  hairline. Never a menu, a capsule or a segmented track laid on the title, and never brightness
  alone, which reads as a sentence. Each row beneath keeps the tiles its own things have, and the
  section eases to its height; pictures of works are never cut to
  the shape of the glyph tiles to save the page a move.

**Size beside a neighbor**

- A card beside a taller column ends at its last row. A flex or grid row stretches it unless its
  items align to the start.
- A date or time field fits its column on a phone and says what a press adds while empty
  (`Input` does both). Two dates stack on a phone rather than share its width.
- A control beside a field is the field's height (`size="large"` beside an `Input`). A pill beside
  a row's title is the small pill, never taller than the title's line.
- A wait in a row is the tracing star (`ThinkingStar`) where the button that asked for it stood. Not a
  line of words under the row, which also changes its height.
- A segmented track that is a screen's own choice between views is the large one (44), in a bar
  as on the page: the 32 beside the bar's own 44 buttons reads as too thin. A pair of glyphs
  keeps the closer padding, so the bar's title holds the middle.
- Work that takes a while has a place of its own, where it waits, fails and is tried again. It never
  shares the row of a page's buttons, and how it ended stays on the page, not in a toast alone.
- A picture or a clip holds its shape and shows a small still before it loads. Never an empty player,
  a first frame that may be black, or a layout that moves when the file arrives.
- A picture beside a name in a menu stands `sm` from it, however large the picture.
- What opens or closes in place does it in an `Unfold`, so nothing beneath it jumps, and every
  picture that is pressed answers the pointer.
- A thing with several facts is a page with a sentence, never a sheet of fields, and several of them at once
  are the same sentence said of all.
- Buttons in one row are one height, the one that leads included: all of them `Button`, never one
  drawn by hand beside it. A way to another page among them is a `ChipLink`, not a text link.
- Buttons that act on one section sit `xs` apart. Cards stacked in one shelf column sit `sm`
  apart. Leave the larger steps for the space between groups.
- Filters belong to what they filter: chips stand `sm` above the cards or rows they narrow, and the
  larger step goes between them and the tabs or header above. On a phone a filter starts its
  line, over the first card; it stands at a line's end only from a tablet's width up.
- In a list set as cards, a card's title stands alone on its line, with no author or date run on
  after it, where the page it opens says both.
- The sentence under a page's or a section's title is `Lede`, close beneath it, on a page that draws its own title too. Never body text a block away.
- That someone may manage what a page is about is the last row of its facts (Managed by, You, the seal and a small button), or where a page has none, one line of the same (`YouManage`), never a card. Names with what each means are `Facts`, not a grid of cards with a glyph over each.
- A statement or a lead sentence is the lede: light or regular, at the width of what holds it.
  Bold is for a title. Check the measured width, since `Lede` caps itself unless told its room.
- An action is never pushed down by what can grow. Remove stands beside the record's other acts at
  its head, in a sheet's fixed foot or in an ellipsis menu, never after the content. A section's
  Add is a round glass button at the trailing end of its heading, its plus in the accent (`SectionAdd`),
  wherever a section can be added to. While it is empty its Add says so in words, and the plus is not drawn.
- What a record is (Live) is said in its sentence, and an act on one part stands on that part. The
  way to its public page is a button named for where it goes ("Open in music"), its arrow before the
  words, in a new tab, on what the public sees.
- A name and the sentence under it stand `xs` apart, wherever a page or a part opens with the two:
  `FlowIntro` on the dashboard, which sets their buttons `md` below. Never a stack of its own at `md`.
- A list's own name stands `md` above what adds to it (`FlowBody`'s `name`), never a section's step away.
- A card's title and the line that explains it touch, as a row's do. A gap belongs between them and what
  is pressed.
- On a record's page the trail is close above the name (`xs`), as the way back to what holds it. An
  empty band there reads as a button that failed to draw.
- A search field answers the pointer and the focus with its glass alone, a small swell and more light, with no ring drawn round it.
- The light on a glass control's rim holds still. It never turns toward a pointer that is elsewhere on the page; the control under the pointer answers with its swell.
- Where files come in is a well with a dashed edge (`UploadCard`), the same in every section, which lights as files are dragged over the page. Where they could go to several places the place is chosen before the well is shown, and files are never sorted by a guess.
- A list that will grow is parted into sections by kind, the newest first, each name opening all of it. Filters narrow, and are not the only way through.
- A picture or a clip shown whole has nothing drawn behind it: a frame of another shape shows as bars.
- What a thing is, said in a word or two under its title, is a `Pill` drawn by its nature: a fact
  quiet, a permission in the success ink, a condition plain, each with its glyph. One that answers a
  press is a small glass button, so it moves as one. Never one
  square box for all of them.
- Where a thing stands (Live, Unlisted) is one button that says it and changes it, Delete last in
  its menu. Never Take down beside Make live beside Delete.
- A picture beside a page's name starts level with the name, and what follows runs down on its own.
- A set of doors (Studio's categories) is a glyph and a name on the one card surface: no color each, no pattern, no pictures.
  With only one or two of them, each keeps the width of a column and never stretches across the page.
- A bar that repeats choices already on the page waits until those have scrolled past.
- A page without a header opens `lg` beneath the bar, never a section's step (`Page`).
- In a row of a trail and its marks, the words, chevrons and glyphs share one center line, and the
  last glyph ends where the page does (`justify-end` on a `Hint`).
- What can be changed where it stands says so at rest, not on hover alone: the wash under it and a
  small pencil after its last word, on the corner of a picture. Look at the wash in dark, where the
  hover's tint disappears against the page. A word that leads somewhere
  carries a chevron instead (`InPlaceText`, `Statement`, `FlowPicture`). On a sheet where every line can be
  changed the pencils stand alone and the wash waits for the pointer, or the page is boxes of every width
  (`among`). Each fills its column there, and two in a row stand at least `md` apart, since a wash reaches
  past its words and would run into the next. Where the sheet holds several records, each is a `Card`
  under a `heading`, with a hairline between its fields: space alone reads as one crowded column.
- Something long to review is skimmed before it is read: on the page with no card, at the size of text, a line
  for what each part holds and the rest behind a press. All of it at once, in a reading size, is heavy.
- A word still to answer, in the accent, answers the pointer as the others do. A utility class for its wash
  outranks the shared hover, so a state's color is set in the same place as its hover (`.statement-word`).
- What is answered for the person reads as answered: full ink and a green filled check, not a gray invitation
  with a pencil. It can still be typed over (`SetupText`'s `settled`).
- The chosen one of a set is told at a glance on the white page and on the black: white on white says
  nothing, and near white on black is too stark for anything larger than a chip (`CardTabs`).
- Where a card is for saying something, the field leads it: a heading over it, words a step larger than
  the rows beneath, and a wash that shows where to type (`Line`). A row's own words are never larger than
  the choices beside them.
- Among takes, the one in use is told apart from the newest at a glance, whichever is open: what each is stands
  in a `Pill` in the same place on its card, never a loose line of gray words.
- A press that makes something, or spends, never stands empty beside the choices already made: it waits for
  words, and the ways to choose or add come first.
- A chip's words sit level with its ×, in a row of its own as among others, and a long value is cut
  inside the chip, never run past the page.
- On a phone a recording's picture and player have the page's width, as they do in public.
- A row that leads somewhere answers a press anywhere on it, its picture and empty room included.
- A field in a row is never a step larger than the words beside it.
- A name of one word never breaks: under a picture it reaches into the gap on either side, and shrinks a
  little before it is cut.
- Rows are ordered by a grip, or by a place typed, and a row alone in its list keeps its grip so lists
  beside each other line up. A section with a list of its own is moved by an arrow up and an arrow down
  before its Add, on the sections themselves, never in a second list made to order them.
- A section never opens on a button that deletes. What takes something away waits behind an ellipsis at
  the end of the heading or the row (`MoreMenu`), or behind the picture it takes away (`ActsMenu`), and what a section holds is a row, not a sentence under
  a line of buttons.
- Where a thing stands is a pill in its row and a button that changes it on its page, never words run
  into its note, and it can be changed from either. A list of parts to finish shows what is done, begun
  and empty at a glance: a check, a bar, neither.
- What chooses a sheet's view stays in sight while the content scrolls (`Sheet`'s `bar`).
- A thing built from several choices, with a picture of the result, is built in a sheet and kept
  by the one action at its foot (a reciter's portrait). Set on the page, the button beside the
  preview read as one more control.
- What a builder writes on a thing is a field with a sensible start, never a string it forces. A
  part that varies comes in styles, with None among them, never as a switch for one of them.
- The way back is a round glass Back and the trail beside it, Music and then the name (`BarTrail`),
  never a chevron alone.
- A control in a bar stands in glass of its own, the engine's, as the navbar's glyphs do, with
  its swell and its give. Bare at rest it is a ghost beneath them. A page's own name in its bar
  and the way back beside it are the exception: bare, with glass under the pointer.
- What scrolls sideways beside a sidebar stops at its own column, never over the sidebar.
- On a phone the trail over a record stands close under the bar; its row already brings room.
- A section's header never drops out between two of its pages: it folds away and back.
- A button is as wide as its label. In a column it never stretches across the page (`w-fit`).
- A number, a key or a grip that leads a table is as wide as what it holds. The room goes to the
  column that names the row (`nameIndex` in `packages/ui/src/table-columns.ts`).
- Links in a row or a panel wrap as one compact run with each chevron against its name. Never
  stretch them across the row.

**Say a thing once**

- A long ID or address beside a copy button is whole on one line that scrolls sideways, fading at
  the trailing edge (a `Rail`), in the row beside its name. It is neither stacked under the name,
  wrapped over several lines nor cut in the middle.
- Nothing is listed twice on one page. What a card holds is not laid out again under it, and what
  is new is not on its shelf as well (`beside` in `apps/web/lib/studio/catalog.ts`).
- Two fields that could hold the same answer say which leads and which follows: each named in sight
  after something is typed, and the one that follows says where it comes from while it is empty.
- Do not repeat what the bar, the header or the title already says: a count line under a title
  that names the place, a date beside a pill under a dated heading, a label over chips that say
  what they are, a sentence that restates the title.
- Finished work asks for nothing. No meters that are all full, no Continue with nothing to go on to:
  the sentence says it is complete and what it holds.
- A button that only leads to where a thing is changed (Correct in Data), or to a page the list
  below already opens (Read from 1:1), is left out. Change it where it stands, or let its row lead.
- A control stands in one place. If the toolbar has it, the dock and the sheet do not.
- An empty value shows nothing. No heading for an absent list, no chip row for a work without
  topics. "None yet" is written nowhere: an empty section is its Add, in words, and a fact that
  must have a row reads Not given beside its plus.
- When one presentation is always the right one, set it and remove the switch.

**Surfaces**

- Look at every card, chip and glass control on the ground it will stand on. On a band they
  must lift as they do on the page. If they read as gray on gray, the ground is wrong; change
  the ground's token, not the components.
- A drawing behind a list is quiet enough to read every title and field over it, in both
  appearances.
- Keep section icons in the expanded menu. The desktop navbar shows section names alone.
  Mark the current section with the accent and keep the weight steady so the links stay put.
  Leave enough space to read each name separately. Hover changes the text color only. The
  current section stays distinct as the pointer or keyboard focus moves across the row.
- Check an open menu over a filled button. Its chips must never pick up the shape or color of
  the button underneath.
- Glass controls that sit together respond alike. If one swells under the pointer and gives under
  a press, its neighbor does too.
- The choices a glass control raises (iOS's dialog of places or times) read in ink, as the control
  does, never the accent, which is faint on gray glass. On iOS the `.confirmationDialog` hangs
  before `.glassAction`, inside its tint.
- A list in the apps is the system's grouped list unless the feature document records why not:
  each group's rows in one panel, the groups set close.
- Text meant to be read at length (a verse, its words) stands on the page with room around its
  parts, not a card a verse: a column of cards, each holding several kinds of text at once,
  reads as crowded. One entry is parted from the next by a hairline and its own address, not by
  space alone.
- Things of differing length set side by side (a verse's words) flow at their own widths, as a
  line of text does. Equal columns read as a table.
- No excess gap. A grouped list under a search field, a pinned bar or a sheet's title sits close
  under it (`closeUnderBar`, iOS), not the grouped style's own inset down, which reads as an
  empty band, most of all over one row. Look at the first thing under every bar before handoff.
- An app's first tab is a home: where the person was, and the ways in. It does not open inside
  one piece of content (a sura).
- A front page is composed, not listed. A large title over a search field and one grouped list,
  or the same card of figures twice, reads as a starter app. Set it as the fronts already are:
  sections on the page and the band in turn, a row that swipes, shelves of the things' own
  pictures, tiles in the tile tones, and content drawn from what the data can already answer.
  The grouped list stays for what is long and searched (every sura, every root).
- Tabs are few, each for a use that demands a place of its own. Screens that belong to another
  (a drill, its scores) open inside the tab they belong to. Asked for fewer tabs, cut to the
  few; do not remove the tab bar.
- A thing tapped to learn more of it (a word) raises a sheet at half the screen that draws up,
  not a popover: a popover has no room for what relates to it.
- A list to choose from is that list alone, in the row its kind already has elsewhere. Controls
  for something else (a range, a jump) set among its rows read as crowded and demanding: they
  go behind the screen's menu or into the field.
- Quran Study draws its own primitives (`apps/study/QuranStudy/Design`), never the
  WikiSubmission app's glass, violet, toned tiles or paintings, and a tab's page there opens on
  the app's own head (`PageHead`), never the system's bar title, which read as generic.

**Behavior that reads as a flaw**

- The first paint is the final state. A kept mode, view or filter is read before rendering,
  never corrected after it.
- Pictures a page opens on (Studio's works) never stand as empty frames while they load. They are
  asked for with the page and fade in together.
- Choosing something never makes its container scroll, shift or clip.
- A list and the record it opens are one place. The frame, the trail and the sidebar stay, and no
  skeleton or blank stands between them: a record's route has no `loading.tsx` of its own.
- A pointer over a filled control lays a tint over its fill (`hover-tint`). A hover that replaces the
  fill turns the control the page's color, which reads as its opposite. Open a menu once with a
  slow click and once with press, drag and release: the light follows the pointer in both.
- A panel that scrolls down never scrolls sideways too: a row's swell room past its edge would
  draw a bar under the last row on Android. Text with no space in it (a scan's rule of asterisks)
  breaks at its card's edge.
- A row that scrolls off the screen cuts its cards straight at the edge, never on a curve.
- Text that holds an address shows a link, on every platform that shows the text.
- A verse's card never stands as its key alone while its words are read. A page built on the
  server is sent with them; elsewhere the verse is read before its card is shown.
- A verse's number or key heads it on a line of its own, on a card and on the page alike. A
  column or a margin for it beside the text takes that width from every line on a phone and
  stands empty under it.
- A verse key or a range set after a name on one line has a direction of its own: `dir="auto"`
  on its element on the site, a left-to-right isolate in a string an app builds. After a sura's
  name in Persian, Urdu or Arabic the digits take the name's direction, and a range reads from
  the right ("4-112:1" for 112:1-4). Check such a heading in a translation written from the right.
- Controls for the whole page stand with the header. They do not get a strip of their own under
  it.
- A sample person in the gallery or a demo has a plain invented name (Grace Miller, Daniel Reed),
  never a member's and never Rashad Khalifa's.
- Where the mark is shown for its own sake, it stands in both drawings, each on its ground, and
  once with no ground.

- Text that scrolls inside a sheet fades at both ends and shows no bar. A line is never cut hard.
- A title has the width of its sheet. What acts on the whole sheet stands in its bar, not beside
  the title.

**Before reporting**

- Compare the changed screen with a sibling that already has the pattern (another heading with a
  chevron, another field with a button) and match its spacing and ink. Measure in the browser;
  do not judge spacing from the code.
- Look at your own screenshot for empty room, a clipped edge or a mismatch before sending it.
- Make the same change on the site, iOS and Android, or say why one differs.

## Documents

A document (a policy, a statement, a long page of prose) is one paragraph in plain words, then
the text. Decided 2026-10-01 on the policies, revised 2026-10-02, and the pattern for every page
of prose. It is data (a `Document` in `apps/web/content`) rendered by one component,
`DocumentPage`; the policies and the transparency page use it (About left the pattern on 2026-10-02).

- It opens as every page does, on the band with the meridians drawn on it, and beneath the title
  what the document says, in plain words (its `summary`; the bylaws' description).
- The sections follow in the second ink, each one or two short paragraphs. A section whose particulars are a list sets
  them as `Facts` before its paragraph, once.
- A link lives in the sentence that needs it, as `[words](href)` in the text, and nowhere else: no
  list of links beneath a paragraph, which reads as footnotes. A place a reader goes without a
  sentence to carry it is a `Facts` row with an href. A source or a verse a sentence rests on is a
  footnote: a raised numeral in the text, the note at the foot of the document (`Footnotes`; the
  mark goes back into the package with the first document that cites).
- The contents sit beside the text as an `Article` at reading width and follow the reader: the
  section whose heading has passed under the bars is the current one. Beneath them, the date the text
  changed, which links to its history in the repository, the document's provenance.
- Nothing on the page is sticky but the bars and the contents. A heading is a hash link.
- A founding document (the bylaws) is the one exception to the interface face: it is set in the
  reading register, with the `document-*` styles; the introduction and the appendices are set
  plain.
  It reads as a document, not as a web page; see `docs/Features/bylaws.md`.
- The text is short, broad, and about the reader. Name no vendor, system, or internal tool unless
  the reader needs it; "an AI provider" over its name, "the providers that run the site" over the
  stack. Leave out what can be left out. What belongs to the people who run the site (staff tools,
  uploads, records of their work) belongs in the handbook, not the policy.

## Sheets and actions

A sheet's actions are anchored at its bottom edge in an enclosed row: a hairline above them
spanning the sheet, and a card padding of air between the rule and the buttons. Only the content region between the heading
and the actions scrolls; the heading and the actions never move. This is the policy for every
sheet and dialog-like surface, on every platform.

On the web, sheets open in the center of the screen at every width. A search field can hang from the top
edge instead (`anchor="top"`): its content changes as you type and the keyboard takes the bottom
half, so the field must not move. The field marked `data-autofocus` takes the caret inside the tap
that opened the sheet, which is the only focus a phone raises its keyboard for. A sheet's
affirmative action is disabled until the draft differs from what is on the page.

On the web, `PageHeader` defaults to `regular` and draws the title in the `hero` role.
Use `small` for a place already in context or a long search query. The title may wrap.
