# Primitives

The set that carries the product. New screens compose these. A new primitive is a written
decision here, not a local improvisation.

## Typed composition

The typed layer is named as SwiftUI names it, so a view reads the same in both apps (2026-10-05).

- **Text** takes a `font` (a type role: face, size, leading, weight, tracking and line breaking
  from the manifest) and a `color` (`primary`, `secondary`, `tertiary`, `accent`, `on-tile`,
  `danger`, `success`), plus `weight` (`medium`, `semibold`) for a stressed run. Body is the
  default font, and each font has its own default color: titles and the reading in the primary
  ink, copy and labels in the secondary, captions in the tertiary. Pass a prop only to differ.
  Headings balance their lines and everything else avoids an orphan, in the role itself. `hero`
  and `display` grow with the screen on their own (a phone takes `page-title` and `hero`), so there is
  no breakpoint prop. Every piece of text in an app goes through it.
- **VStack** and **HStack** space siblings by the scale: `spacing` and `padding` take `xs` 6, `sm`
  10 (the default), `md` 16, `lg` 28, `xl` 40. A VStack's children stretch unless `alignment` is
  `leading`, `center` or `trailing`; an HStack centers its children on each other unless
  `alignment` is `top`, `bottom`, `baseline` or `stretch`, and `wrap` lets it flow onto more
  lines. **Spacer** takes the free space in a stack, as SwiftUI's does, in place of a justify.
  **Grid** stacks on a phone and opens to `cols` from the narrow breakpoint; `base={2}` keeps two
  columns on a phone for small cards, and `lg` opens more on a wide desk. In a resizable sheet,
  `contained` uses the nearest `@container` at the sheet and wide widths.
- Glyphs take `color`; **TextLink** and **TextButton** take `font`. Raw role and ink classes are
  for `packages/ui` only and fail the check under `apps/`.

## Grammar

One vocabulary across every primitive, so a prop learned on one is known on all (2026-10-10).
The words are SwiftUI's wherever SwiftUI has one.

- **Props are modifiers**: `font`, `color`, `weight`, `spacing`, `padding`, `alignment`, `width`,
  `size`, `variant`, `selected`, `live`, `destructive`, `disabled`. A prop that is the same idea on
  two primitives has the same name and the same values on both.
- **Sizes** are `small`, `regular` and `large` (`ControlSize`), as `controlSize` names them.
  `regular` is every control's default and is never written: `<Button>` is 32, `<Button
  size="large">` 44, `<Button size="small">` 26. A primitive that is not a control adds
  `extraLarge` above (Avatar at 96, Shelf's two wide cards) and keeps the same words beneath.
  Icon sizes are the manifest's own `sm`, `md`, `lg`, which the glyphs read and callers never set.
- **Variants** name a look, never a use: a Button is `bordered` (the default, the panel with its
  hairline), `primary` (the one action that leads, tinted glass) or `glass` (the floating glass,
  over a page, a picture or a bar). A chip is `bordered` on a page and a glyph `plain`;
  both take `glass` over the dock. The default is never written. `destructive` is a flag on a bordered or
  glass control, never a variant: it sets the label in the danger ink and nothing else.
- **Alignment** is `leading`, `center`, `trailing` across the main axis and `top`, `center`,
  `bottom`, `baseline`, `stretch` along the cross axis, in every primitive that has one (a
  stack, a page header, a popover, a table's column, a word row). Never `start`, `end`, `left`
  or `right`.
- **State**: `selected` is the one chosen, or where the reader already is (a chip, a segment, an
  option, a table row); `live` is what is playing or being read now (a verse, a row, a pill).
  There is no `current` and no `active`.
- **Sections** are `page` or `band` (`treatment`), with `padding` `sm`, `md` or `lg`; a Card's
  `padding` is `md`, `lg` or `none`. Nothing else is called `pad`.
- **A link is an `href`**: a primitive with an address inside the site (one starting with `/`)
  renders the app's router link on its own, from the `LinkProvider` the app puts once at its root
  (`apps/web/components/links.tsx`, which also names the addresses that are not pages, such as
  a stored file, so they stay plain anchors); another site, a hash or a mailto is an anchor.
  `as` names the element only when it is not the router's link: `as="button"` for a choice,
  `as="a"` to insist on an anchor. `as={Link}` in an app fails the lint.
- **Defaults are the common case**, so a call site that says nothing is right more often than
  not, and a prop written out is a decision the reader can see. The lint fails on a default
  written out (`size="regular"`, `variant="bordered"`).
- **Words on a tile pass no color**: a fill tile, a backdrop tile and a ToneBanner set every ink
  tier to the tile's white for their subtree (`on-tile`), so a `Text` inside them reads as it does
  on the page. `color="on-tile"` is for a surface of the app's own on a tone (a device mockup, a
  figure tile drawn around a bare `Geometry`), nowhere else.
- **`className` places, never styles**: a `self-start`, a `hidden md:block`, a `w-full`. A role,
  an ink, a width or a look written in an app fails the lint and belongs in the primitive.
- **A new value is a manifest change**, typed through the primitive, listed here and shown in the
  gallery, so autocomplete offers it everywhere and the iOS app can draw it.

## Skeleton

- **Page** is the one page frame: the header on the page ground, a shade toward the band by its foot, with a backdrop
  drawn on it where the area warrants one and no fade, or a picture over it; then content on the page with the same rhythm on every route. Pages never set their own band or padding.
  Beneath a header the content starts close; the shade's end is the only edge between them.
  A page whose content is sections of one kind sets them as `Bands`, each a `Band` given its
  place in the run: the first on the page ground, every second on the band, as the Quran's front
  page alternates its sections. A band's ground reaches both edges of the window while its
  content keeps the page's column, and the last runs to the page's foot. Communities (a stripe a
  region), the Library and Music are set so.
  The dashboard, a frame with a bar and a column of its own, draws its own main (`TabMain`)
  rather than a Page.
- **Page** takes a `picture` behind its header in place of a backdrop (2026-10-08): the image
  covering the band, darkened at its head and foot as a tile's picture is, the header's words on
  it in white through `onPicture`. A community's own page opens so.
- **Shell** is the one alignment authority. Widths `reading`, `narrow`, `full` nest inside
  the page margin so every section shares a left edge. Never add a nearby max-width.
- **Section** carries vertical rhythm (`padding` of `lg`, `md` or `sm`). On a full page,
  `Bands` starts the content on `page` and alternates with `band` (`panel-surface`).
  The band edge needs no rule. Inside the dashboard, use `Group` from
  `apps/web/app/dashboard/_frame/tab-page.tsx`. The shared divider separates adjacent groups.
- **Article** is a document on the page: its sections in a column two thirds of the page wide,
  and beside them an aside a third wide that keeps its place beneath the bar as the sections
  scroll past it from the narrow breakpoint, and comes first on a phone unless `asideOnPhone` is
  off, as the documents keep it, so a phone reads the sections alone. The aside is the
  **Contents** (one navigation link a section, in the interface face; `selected` marks the section
  in view in the accent) with a caption beneath, or a
  standing title with its lede. **ArticleSection** is one section: its heading in the interface face,
  anchored by id with room above it for the bar, then its copy in the interface face. Beneath a
  section bar the Article takes `under-bars` and each section `scroll-mt-bars`, so both clear two
  bars. A document's text column is a `VStack` at reading width inside it. The policy pages use
  it; see Documents in `design-system.md`.
- **Feature** is a thing shown beside what it is: the picture in one half and the words in the
  other, centered on each other, the picture first on a phone; `picture="trailing"` sets it at the
  trailing side from the narrow breakpoint, so pictures alternate down a page. The home's app
  and open source sections use it.
- **Backdrop** sits behind a context's content: the hairline drawings `meridians`, `lattice`
  and `dots`, or a drawn scene: `canopy`, `shelves`, `town`, `roots`, `echo`, `dawn`,
  `window`, `doorway` or the `flourish`. Pass it to a
  Section as `backdrop` (with `fade` where that one section should settle into the page at its foot), or render it first inside a container carrying `BACKDROP_HOST`. The accent
  kinds draw in hairlines on the page ground. A Section that opens a page sits on the page, never the
  panel band, while a `Page` header stands on the page ground; a top-level area's takes one of them, once per page. See `docs/Features/backdrops.md`.
- **PageHeader** uses `hero`, which a phone draws as `page-title` (40), a clear step over the `title` headings (32) beneath it, beside its aside (the Arabic name, a mark, or the
  page's one control), then the lede (**Lede**, which every section's line under a `title` or larger heading, the beliefs, the footer and the not-found page use too; both apps have their own, and the header's shade as `pageHead`). The lede is the title's second line: what the
  page is, in one sentence, directly beneath the title in `heading` (22) at the light
  weight and the second ink, as the front page's line is, or `label-sm` in the second ink in a
  `small` header, so it reads as part of the heading rather than as body copy (2026-12-16). `small` (until 2026-10-17 `compact`) names a
  place the reader is already in, at heading size: a search for a long phrase. No grid behind it,
  no context row, no facts row, nothing above the title.

## Presented

- **Verse** is the signature object, in the book order the apps share: a centered subtitle in
  the accent when a section begins, the verse's number on a line of its own at the reading edge (a link where the page gives
  it one), the translation across the full width beneath it with
  its footnote marks as raised asterisks, other translations and then the Arabic beneath, then the footnotes in italic, each
  led by its asterisk and key. Never a margin or a column for the number beside the text. Live is one accent hairline on the start edge plus the wash.
  `surface="card"` is the reference register: a card's glass without the blur (`card-flat`), since a
  sura stands hundreds of them, headed by the full key on a row of its own whose trailing end holds the verse's
  `actions` (GlyphButtons, and a quiet GlyphLink to the verse's sheet), its subtitle above the
  shape. A card that shows its verse out of the sura (Learn, a flashcard, a verse's or a root's
  sheet) takes `contextHref`: the key is then a link to the verse in its sura, in a new tab, its
  arrow after it while the card is hovered and always on a touch screen. Otherwise the actions
  are the card's only controls; its text reads and selects as text, so it
  holds still under the pointer. Live is the wash over the glass. `words` sets a WordRow above
  the translation, whose words stay their own buttons above the card's link; `anchor={false}`
  leaves the key as an id to the verse on the page when the verse is quoted in a sheet over it.
- **BookFlow** is a sura as printed prose in one scrolling column: a section's verses run on as
  paragraphs, raised verse numbers, a drop initial where the opening paragraph can hold it,
  subtitles in small caps, and a verse's notes beneath its paragraph under a short rule.
  Justified and hyphenated in the page's language. A paged layout was tried and retired on 2026-09-28.
- **Document** sets a document as the book's prose is: the introduction and the appendices
  (`DocumentBody`) and the bylaws. **DocumentTitle** names it; each block is a **DocumentBlock**
  whose `shape` decides the room above it, so paragraphs run on. Inside a block:
  **DocumentHeading** (`level` heading, or subheading in small caps; `plain` sets a subheading
  as a label in the primary ink and its own case), **DocumentParagraph**
  (justified, `opens` on a line of small caps, `initial` dropped two lines, `cite` beneath on
  the trailing side), **DocumentCaption**,
  **DocumentSignature**, **DocumentDisplay**, **DocumentQuote**, **DocumentNote**,
  **DocumentDivider**, **DocumentList** with **DocumentItem** (a value at the end of a dotted
  leader), **DocumentTable** and **DocumentTotal**. They know no document's
  data, and an app never writes a `document-*` class (2026-10-06).
- **WordRow** is a verse word by word, in the Arabic's order from the right: the Arabic over the
  gloss (the transliteration between them with `transliteration`), centered on each other, with
  no fill behind a word, a
  button each whose Arabic takes the accent on hover (the gloss keeps its ink) and whose tile grows
  a little, the one studied in the accent wash. A word is one class and no handlers; the row
  listens for its words by `data-i`, since a long sura draws thousands. As the old site set them, the
  gloss wraps on a narrow measure (5.5rem) so nearly every word has about the same width and a
  verse keeps one rhythm, and the room between words is each word's padding; the row gathers from the Arabic's starting edge and grows to its tallest word. The browser wraps
  it in one pass; it does not measure and reset the lines as a card reaches the screen. A
  Basmalah keeps its centered row. One tab stop; the arrows follow the script. `glance` shows a card
  above a word on hover with a pointer, after a moment and then at once for its neighbors, or on
  keyboard focus, and the word keeps the accent ink while it is open; `onChoose` takes a click, a
  tap, Enter or Space. `layout="line"` sets the Arabic alone as the verse's line, each word a
  button wrapping as text does, the gloss left to the glance: Verses' Arabic.
- **Footnotes** are the notes a page's citations point to, as Apple sets them: gathered at the
  foot of the page above a hairline, each its numeral in the third ink and its text in the
  subhead role, each numeral linking back to its mark. A source or a verse a sentence rests on
  is a footnote, never a link list beneath the paragraph. The policy documents take them
  (`apps/web/components/document-page.tsx`). The mark in the sentence, FootnoteMark, was removed
  on 2026-10-08 with no caller; the first document that cites comes back for it.
  Standalone notes (`numbered={false}`) use a ± mark and light captions below the same divider.
- Group headings are `Text` at `label` in sentence case. There is no overline or eyebrow component; the one
  overline is the owner's, over the artists in Music's Prompt.
- **Card** is the only container: glass over the content behind it, its edge light rather than a line.
  Everything else is a Card with a different filling. If it reads as a flat slab, it is wrong.
  A borderless card set inside a white panel or sheet takes the `inset` tone, a step darker, as a
  grouped list does inside a sheet on iOS, so it never vanishes into its container.
  **CardLink** is a Card that is one link: the same surface and padding with the focus ring. Hover
  steps its frost and swells it a little, and a press swells it further with a light beneath the
  finger (`.swell`, which every card that opens something wears, TileLink, CoverLink and a linked
  MemberCard among them, and a picture with its words beneath: MediaTile, PersonTile, a recording's
  card; a card that only holds words does not, but for a verse's, whose glass alone moves behind
  its words: `.swell-within` on the card, `.swell-glass` on the layer); its title is a **CardTitle**, the
  primary ink that steps quieter while the card is hovered (a TileLink's too). With `as="button"`
  it is a button that opens something in place. `selected` marks the page the reader is on with
  the stronger hairline at rest, as a tile in the navbar's panel does. `foot`, on a CardLink and a
  TileLink, holds links or buttons of the card's own at its foot, inside the card and outside its
  link (a Library card's topics); the words above it are one element. Chips in a tile's foot are
  the `glass` ones. What belongs to a card stands in it, never under it, or a card without any
  stands taller than its row.
- **Geometry** is a line pattern from six (`star`, `rings`, `rays`, `petals`, `steps`, `waves`) in one of six tile tones, picked by a seed or named,
  behind a card's content. **TileLink** is a card that is one link with its geometry and no edge:
  `fill` is a colored tile with white words in `heading` (every ink inside it is white, so its
  words pass no color), for a set of things to browse; `line`
  is the card's fill with the lines faint in a corner, for an index. `dots` swaps the lines for a
  field of dots that fades from the top leading corner; `plain` drops the pattern for the tone
  alone, strong words on a color. `backdrop`
  takes an image address (a public link from the artwork bucket) and sets it behind the words in
  place of the pattern, the tone beneath it and washed down from the top so the white title
  reads; a tile with a backdrop is a fill tile. Hover brightens the lines and nothing else. See
  `docs/Features/geometry.md`.
  **ThinkingStar** is every wait but one: the star's one line traces point to point in `ink-3`
  and lets go. By default it fills a glyph's slot (the dock, a button); `large` holds the middle
  of a surface (a sheet's page on its way). `messages` beside it type in letter by letter as the
  star draws and fade as it lets go, in a shuffled order. There is no spinner and no skeleton.
  Still under reduced motion. The one other wait is a chat's answer on its way:
  **TypingIndicator**, three `ink-3` dots in the fill bubble a reader's message stands in, each
  rising in turn over `--duration-typing`, as Messages shows a reply being typed.
  It says its wait to a screen reader from a status region of its own, which mounts with the wait
  and some screen readers skip, so where a region that stays on the page says it instead (the
  reader's dock, a page sheet's frame) the star takes `announce={false}`.
  **PromptSamples** is a prompt that suggests what to type, in the star's time and letters: its
  lead stands ("Search") and a sample types in after it in quotes, holds and fades, then another,
  shuffled. The closed dock's search prompt uses it with the search examples, and a front page's
  search field (`PageSearchField`) with words of its own. The lead alone under reduced motion.
- **Shelf** is one row of cards that scrolls sideways, freely: on a phone it runs to the
  screen's edges with the next card peeking in; on a desk a round glass glyph sits at each end with
  more past it. The row fades out at each end that has more past it, so a card cut
  short never reads as misaligned, and stops short of a sidebar beside its column (`--shelf-lead`), with
  room above and below for focus rings. `extraLarge` holds two wide cards whose title sits on one line, `large` fewer,
  larger cards and the regular row more, smaller ones, so rows of different kinds differ in shape
  without a label. `fit` keeps each card at its own width, close together from the column's
  edge, for cards narrower than a share of the row: the artists' pictures. `rows` stands the cards
  in that many rows that scroll as one, filled a row at a time, the glyphs at their middle: the
  suras. With `flow="column"` they fill a column at a time, and a swipe settles a column on the
  margin rather than freely, as the app's `RowShelf` pages (2026-12-10). Its cards carry no blur:
  they slide over a flat color, where a blur shows nothing and cost most of each frame.
- **List** and **Row** are the index register, for lists a reader browses (a table of contents,
  results): a leading number in a 20 column in `subhead` with tabular figures, the title in
  `label`, caption meta beneath it, a dotted leader when `leader` is set, and a trailing figure in
  `subhead`, tabular (never the instrument face). `live` is the accent wash with
  an accent numeral. `selected` reserves a 20 checkmark slot. `wrap` lets the title and its caption wrap.
  `artwork` is a 44 square at the control radius inside a hairline rim (`.artwork-edge`, the
  `card-edge` ink), as every artwork is (2026-12-10): a **Thumb**, which a card takes too, upright
  at 52 wide with `shape="cover"` (an appendix's card). A Thumb is the plain fill until its picture
  has loaded, and its `number`, on a shade in the lower trailing corner, comes in with the
  picture. Rows
  are 44 minimum, separate by hairline only, and change color on hover without scaling. Records
  that explain or are managed are a Table; choices in a sheet are an OptionList. The `note` line
  was retired.
- **OptionList** and **Option** are choices in a sheet, as the system lists them: rows on the fill
  panel at corners 20 with inset hairlines, each the title in the interface face (`body`) with its
  subtitle stacked beneath in `subhead` and the second ink, never beside it, a leading number where
  the set is numbered, and the check in the first ink at the trailing end in a kept slot; where
  several are chosen together (`multiple`, More translations), the SelectionMark in its place,
  a ring until chosen, so the list reads as more than one choice (2026-12-10). The choice that
  plays now (the voice reciting) is `live`: the accent wash and its check in the accent, as a
  Row's `live` (2026-12-29); a choice only made keeps the first ink. At least 44 tall;
  hover darkens a step. A button, or a link where the choice is an address. A choice that ends or
  removes something is `destructive`, its title and leading glyph in the danger ink (the account
  menu's Sign out, 2026-10-10); a row may lead with a number, a glyph or a person's picture. A glyph
  is drawn at `icon-md` in the second ink, whatever size it is given, so it holds its own beside the
  title. A row that opens a
  picker rather than choosing (the reader's settings) takes `value`, what it is set to in the
  third ink, and `opens`, a chevron in place of the check, as Settings draws one. **OptionHeading**
  names a group of rows inside the list, a caption in the third ink centered on its row (a
  region, a role). Use `alignment="leading"` to align it with the rows' inset. On phones
  the dashboard groups its links by the work they open. Each link has the same leading
  glyph as its sidebar counterpart.
  **OptionGroup** is one section of a menu, as the system's menus group their items (2026-10-17,
  the account menu): its rows carry no hairline between them, a hairline across the whole card
  parts it from the section before, and a `heading` names it with a leading OptionHeading and
  labels the group. In a Menu its rows light and take focus as a rounded row held in from the card's
  edge, with nothing set by the caller. A menu with sections puts every row in one.
- **Table** is the one register for records wherever there are many and they change, a real
  table element (since 2026-09-27) so a screen reader hears each value under its column: columns
  declared once (`grow`, `flex`, `fit`; `primary`, `text`, `mono`, `control`; `wide` columns go on
  a phone; `wrap` lets a sentence wrap). A column is sortable with `sort`: a client list gives `onSelect`, a server
  page that reads its own search params gives the `href` of the order a press leads to; the current order
  carries `direction`, and the heading shows a chevron for it and an up-down mark for the rest. A **TableRow** is a link (the router's link, from the
  app's `LinkProvider`), opens a `detail` from its chevron or a press anywhere not on a
  control, is a choice (`onSelect`, `selected`), or holds controls in its cells. A link row's link is its name stretched over the row, so a
  control in another cell (a dismiss, a switch) stays its own target above it. A name with a
  line beneath it (a person, then their email) is a **NamedCell**: one
  column, the lines set apart by the type's leading alone, never a stack with a gap of its own,
  which put the space of a row between them. A `toolbar` sits
  above the head, a `footer` line beneath, `rowProps` on a row for the drag handlers of a table
  whose rows are reordered by a grip (the dashboard's groups online), and an `empty` sentence
  stands in for no rows, with `emptyAction` beneath it (the Add or Choose that fills it): with no
  rows the table draws no panel, only the `EmptyState` cutout in its place (2026-10-11; it was a
  cutout inside the card, a box in a box beside every other empty list). Density
  is a console's: rows 36 on a desk and 44 on a phone, and a control in a cell never makes a row
  taller. Every cell is one size, 14: what the row is in `subhead` at a medium weight in the first
  ink, values and figures in `subhead` and the second ink with tabular numerals (never the
  instrument face), and the head a small semibold gray `caption`. It stands on a card's glass,
  at corners 20, on the page and in a sheet alike, with one hairline between every row
  running edge to edge. The hairlines never move: a hover darkens the row a step and `selected` is
  the fill, both beneath the lines. A column's `alignment` is `leading` or `trailing`. A count
  is `mono` at the trailing edge, written with `count` (`apps/web/lib/format.ts`); a date or a time
  is `mono` at the leading edge, drawn by `When` (`apps/web/app/dashboard/_frame/local-time.tsx`),
  or by `dayOf` for a day without a clock, so the columns read alike on every screen (2026-10-11). `List` and `Row` stay for indexes a reader browses (a
  table of contents, results); the dashboard uses Table only.
- **Facts** and **Fact** are what one thing is (an account, a source, a document, the build): a
  name in the third ink in a column as wide as the longest name, its value beside it in the first
  ink, on the same panel with the same rows and hairlines as a Table and no head. A value wraps
  rather than cut short, may be a control (a switch), and with `href` makes the row one link. A
  long ID or address beside a copy button stays one line in a **Rail** (`scrolls`).
  With `detail` a fact is a setting: the name in
  the first ink with what it means beneath in a caption, taking the row's width and wrapping, and
  the control fitted at the trailing edge. A setting spans both columns, so its label
  never squeezes values in other rows. Check a long setting description alongside an
  editable value with a unit and a longer value that can wrap. In Writers, “7 days”
  should stay together when there is room and the prompts should use the available
  width. Fix column sizing in the primitive if it fails across those rows.
- **MemberCard** is a person as a pass, as one sits in Wallet: a band across the top in a tile
  tone with its star across it, and beneath it on the card surface the picture stepping down over
  the band's edge, the name in the heading with the email in the second ink, and at the foot the
  role (`roleLabel`, so the element's own `role` stays the ARIA one) as a quiet `Pill` beside the
  date they joined (2026-10-07; it had been a whole tile in the
  tone with white words). With `href` (and the router link through
  `as`) the whole card opens the account, a chevron at its trailing edge, hover brightening the
  star; without it, it is a record. The verified seal after the name (`VerifiedBadge`) went on
  2026-10-09 with the contact persons it marked.
- **PersonTile** is a person on a page of people: the large Avatar over the name and one caption
  line, centered, a button that opens the person or a link. It grows with a longer name to a
  section figure's width and cuts the name short past it, so a run of them wraps evenly. One
  caller, the team page; it stays a primitive because a page of people is a pattern the
  directory and the board are expected to take next.
- **Flag** is a country's flag as one image from flagcdn at two densities, four by three, `sm` at
  a small icon's height inside a line and `lg` at a large icon's at the head of a page. Never an
  emoji, so it is the same flag everywhere; it reads as the country's name. A code that is not
  two letters draws nothing.
- **Meter** is a value against its whole as a capsule track, with the count read aloud from a
  hidden `meter`. On a tile, a balance against its allowance: the track a fifth of the tile's white
  ink, the remainder in the ink itself (the AI allowances). On the page (`surface="page"`), how far
  a span has run or how much of a whole is there: the track in the fill, the part in the accent,
  what is live (Practices' head, from one prayer to the next; a reciter's sheet, what is
  recorded). Both apps draw the same track from one view each (`Meter`).
- **Help** is a short explanation beside a label: a `HelpGlyph` in a 26 capsule in the third ink
  that shows the words in a Popover on hover, keyboard focus or a tap, and lets go on Escape. It
  reads "About" and the label. One caller, the AI limits; it stays because a setting whose name
  cannot say enough is a pattern every settings screen meets.
- **Tooltip** names a control in a small capsule of the floating glass beneath it, as the system
  names a toolbar's glyphs: after the pointer rests on it, or at once on keyboard focus, gone on a
  press, the pointer leaving or Escape, never on a touch. The control keeps its `aria-label`; the
  capsule is for the eye. The navbar's glyphs take it. When it shows is `useGlance`, the one rule
  for anything a resting pointer or the keyboard's focus reveals beside an element; a Library
  card's glance at what the card leaves out takes the same rule with a Popover of its own words.
- **Bricks** lays many short chips as a wall of brick: dealt into three rows of near one length
  (the longest chip first, to the shortest row), each set in from the one above, scrolling
  sideways together without a bar, faded over a chip's length at both ends. A wall wider than its
  place drifts slowly in an endless loop (drawn twice, the copy hidden and inert; each row shares
  what it lacks of the longest between its chips, so no row shows a hole at the seam; the scroll
  takes whole pixels and a transform the rest, so the drift is smooth), resting under the pointer, while a chip has focus, and for a moment after a
  hand scrolls it; under Reduce Motion it stands still at its middle. `shuffle` deals the chips
  in a new random order each time it is shown, in the browser, the wall fading in once dealt. For a set too large to wrap into a block:
  the chat's openings, in the sheet and on the home page.
- **PromptButton** is the way into a composer drawn as the composer: a 52 capsule of the glossed
  glass, the glyph in the accent, the prompt in the second ink, and a send arrow in the tinted
  glass. It leads a section where typing is the action (Ask anything), so it never reads as one
  more tile. A button, or a link with `href`.
- **Pill** is a capsule badge, 24 tall, padding 10, in `label-sm`; the `small` size is 16 tall in
  `caption` so it sits at a caption's line height. `quiet` is the fill, `accent` only when the
  state is real, `live` (wash plus a 6 dot) only for what is playing or being read now, and
  `danger` the danger ink on its own wash (`danger-wash`), no border, for the exception on a page:
  a run that held back among forty-nine that did not. `success` is the success ink on its wash
  (`success-wash`) for a standing condition that is as it should be, such as the backend a tool
  is on; it is never a mark on a page where things worked, which should carry no marks at all.
  `live` is a tone rather than the Grammar's `live` flag, a recorded exception (2026-10-17): a
  pill wears one color set at a time, so a live state and a danger one cannot both be asked of it.
- **Avatar** is the person as a circle, the way Contacts draws one: their picture (the one they
  chose, else the provider's; `docs/Features/accounts.md`, Pictures) over a
  monogram, the first letter of their name in bold white on a tile tone the name picks, with the tile's sheen, so
  the same person is always the same color. At 24, 32, or 44. `fill` takes the width of
  what holds it, in a PickTile. The name always sits beside it, so
  the circle carries no text of its own. While a picture loads the circle is the plain fill; the
  monogram is for no picture, or one that failed. It earns its place only where a face identifies someone faster than a name does.

## Played

What plays a catalog (music) is drawn from one set, as Apple Music draws it
(`packages/ui/src/media.tsx`, `docs/Features/music.md`):

- **Artwork** is square (`aspect-artwork`): the picture, or where there is none or it failed a
  stand-in, a note on a tile tone the seed picks; the plain fill alone while the picture loads; inside a hairline rim in the `card-edge` ink so it keeps its edge on the page in both
  appearances, as the app's `artworkEdge` draws it (2026-12-10). `small` 32 in a mini player,
  `regular` 44 in a row, `fill` on a tile, `head` at the head of a page (an artist's), `stage` in a player.
  An Unsplash photo comes at the width it is drawn, as a tile's does. `eager` asks for the picture
  with the page, for what a page opens on.
  `making` is a cover not made yet: its plain tone and a light that breathes at its middle, with no
  drawing.
  `portrait` shows a person's picture in black and white, so photographs from different places read
  as one set. `glyph={false}` leaves the note off where the artwork stands behind words (a featured card).
  `drawing` puts a set's own line drawing in the note's place, for a piece known by the set it
  belongs to (a track by its sound, on the dashboard).
- **TrackRow** is a track in a `List`: artwork, title on one line, who it is by, length. The row is one press
  (play, or with `href` the way to its page, a chevron at its end); a control of its own stands after
  it, apart. The live track takes the accent's wash.
- **MediaTile** is a track on a `Shelf`: artwork at the tile's width, its words beneath, no card. With
  Words cut by its width are read whole in a glance beneath them (`useGlance`), under a resting
  pointer or the keyboard's focus; a tile with nothing cut shows none. With
  `chosen` it is picked rather than opened, its mark on the artwork's corner. With `onChoose` as
  well it opens, and the mark alone picks it.
  `mark` is what it is, as a glyph or two on a small glass pill over the artwork's bottom trailing
  corner, for a list of several kinds.
  `action` is one glass GlyphButton over the artwork's top trailing corner, under the pointer or the
  focus and always on a touch screen, pressed apart from the tile.
- **PlayButton** is play or pause in the tinted glass: the one control that leads a player. It is
  `regular` or `large` (the full player's) and has no `small`, since the control that leads is
  never the smallest on its bar (2026-10-17). `variant` is `accent`, the default; `ink` on a page
  whose accent is another act; or `quiet` for one of several recordings not chosen.
  **PlayerToggle** is a setting on or off (shuffle, repeat, lyrics, the queue), `pressed` while
  on, as `aria-pressed` says it: the prominent glass of a choice made, so on and off differ by
  more than a color; `available` draws it in the system's orange while off, for what only some
  have (a track's lyrics);
  **RepeatButton** is off, the list, or the one track.
- **MediaScroll** is what scrolls in a player's stage, in the artwork's place: lyrics, a transcript, a
  recitation's verses, the queue. Its head and foot fade, with no scroll bar, and the first line
  stands close under the heading. The keyboard scrolls it.
- **Slider** is a value along a track, as the scrubber's: the share in the first ink on the fill,
  a range input over it in hundredths for the press, the drag and the arrow keys, its ends the
  caller's (2026-11-12, for a photo's zoom, from VolumeSlider's track).
- **VolumeSlider** is how loud, a Slider between mute and full, shown only where the browser lets
  a page set it.
- **Scrubber** is the place in what plays: a track with the part played in the first ink, the time
  gone and the time left beneath, a range input over it for the press, the drag and the keys.
- **DockMiniPlayer** (`@ws/reader`) is the mini player in the dock's accessory: artwork, title and
  who it is by, before (on a desk), play or pause, after, and a hairline of progress that glides,
  read every frame while it plays; a press opens the full player. Alone in the accessory it takes
  the capsule's row, as tall as the capsule (the Dock's `yields`). The Quran's recitation takes it too, its reciter's language boxed before
  the name (`mark`), the x saying what it stops (`stopLabel`).

## Presented, continued

- **PullQuote** is the one reserved italic beside a recording's transcript in a result: a quoted
  verse bracketed by hairlines, cited by key;
  with `href` the key opens the verse.
- The interface glyphs (**SearchGlyph**, **ChevronGlyph**, **BookGlyph** and the rest) are
  Heroicons' 24 outline set, drawn in the current ink at a manifest icon size. They are never
  redrawn: a name in `packages/ui/src/icons.tsx` maps to one of theirs and nothing else, so the
  set stays internally consistent and updates with the package. Each is wrapped rather than used
  directly, so the app keeps one vocabulary (SearchGlyph, not MagnifyingGlassIcon), so `color`
  works as it does on every other primitive, and so the size is the manifest's. Each is drawn
  once, in the sprite the root layout sets (**GlyphSprite**), and a glyph is a reference to it,
  since a long sura sets a few on each of hundreds of verses; a document without the sprite (a
  new root layout) shows no glyphs. Waiting is
  not a glyph: it is ThinkingStar, drawn from the geometry's star.
  On iOS the same names map to SF Symbols.
- **BrandGlyph** is a third-party mark (GitHub, Discord, YouTube, X, Apple) from simple-icons,
  drawn in the current ink at a manifest icon size. Never redrawn, never in the brand's color.
  The App Store and Google Play badges are the stores' artwork in `packages/ui/assets/badges`,
  never a glyph.

## Disclosed

- **Disclosure** opens an answer under its question rather than on another page: a 44 summary
  row, the browser's own marker hidden, the focus ring, and a chevron that turns when it opens.
  It is `details` and `summary`, so it works before hydration and with no script at all. The
  summary takes arbitrary content, because a footer group's summary is a label and a run's is a
  row of columns. The chevron is the affordance; a row that expands never also says "view
  details". Callers pad the panel, since a panel inside a list and a panel inside a footer sit
  against different edges. As a section's title (`heading`) its chevron follows the words in the
  accent, as the app's `FoldTitle` draws it. Pass supporting copy through `subtitle`. It stays below the title and chevron
  in both states. Keep the summary to the title itself. A separate link in supporting
  text belongs outside the toggle, as in Communities. A row's chevron stands at the
  trailing end in the third ink.

## One flow

What a page is made of when it is one thing changed where it stands, in place of a sheet of fields.
The dashboard's frame for it is `apps/web/app/dashboard/_frame/flow/`
(`docs/Features/dashboard.md`, One flow). All are in the gallery's One flow chapter.

- **Line** is the one place a person says what they want, in their own words. `placement="head"`
  is a card that opens a section and makes a thing, with `children` for what it can be said with, a
  `note` of what was heard so far and an `accessory` for the other way in. `placement="foot"` floats
  over the page and changes it, or asks for the word that was pressed. It rises from the edge as it appears, and one swell of accent light
  goes round it then and each time it takes up another question or part; with `asking` the page also dims
  behind it, since the press may be far from it, and a press on the page lets go as Escape does (`sheet` is the same row in a sheet's
  footer, over its actions, for what the sheet shows); `about` names the part it
  speaks of, `whenEmpty` what sending nothing does and `icon` the glyph before its button's words. Use `submitLabel` to keep a paid action named while typing. At the head the field is a wash two lines deep in the `statement` role, with
  `name` over it as a heading (Prompt), so what is typed is still told from the rows of the Setup beneath. Enter sends, Shift Enter starts a line,
  except in `lines`, a deep field for text of many lines that its button sends; `modes` across from the name are the ways it may be filled (Inspire, Provide lyrics);
  Escape lets go. A page or a sheet shows one Line; words that must be exact stand in its Setup.
- **Setup** is what a thing will be made with, seen and settled before it is made: rows that are a
  **SetupChoice** (a few answers, all in sight, the standing one chosen) or a
  **SetupText** (words typed where they stand, its placeholder saying what happens if it is left empty; it is never
  narrower than that hint, and with `lines` it keeps one width and opens once to its depth, so it holds steady as it is typed in;
  `settled` where that is answer enough, which then stands in full ink with a green filled check, a
  pencil in its place under the pointer), in the size of the choices beside it, or a control
  of their own in a **SetupRow**, its chips in a **SetupNames**. It opens in the Line at a section's head once there is something
  to make, and in a card where a made thing is made again, filled with what that one had. Five rows
  or so. What the service would otherwise guess at the cost of a wrong result belongs here.
- **Stages** is work made in steps: a bar each, those done full, the one under way filling at the
  pace it usually takes and never reaching the end by itself.
- **Statement** is what a thing is, as a sentence in the `statement` role. A word that can change
  stands on a wash with a pencil; `leads` gives it a chevron, since it opens a list; `missing` asks
  for what is needed in the accent; `still` is only read. Two or three short sentences at most.
- **InPlaceText** is a name or a run of words edited where it stands, in the role it already has,
  on the same wash with the same pencil, a step stronger in dark than the hover's tint. It saves as it is left; a name saves on Enter; Escape
  puts it back. A name whose save is refused goes back to what is stored; lines stay as typed, so
  nothing long is lost, and are tried again as the field is next left. `among` is for one of many on a sheet, such as a draft's lyrics: the pencil stands and the wash
  waits for the pointer. `color` quiets what stands beneath another.
- **PickTile** is one of a set chosen by its picture, in place of a menu of names, in a row that is
  **PickTiles**, with **PickAdd** last. The chosen one rounds into a circle where it stands and the
  rest step back, so nothing moves. Under the pointer a tile swells, lights where the pointer is and
  starts to round toward that circle. One that is `standing`, chosen until another is, leaves the
  rest as they are. One that `plays` is heard as it is picked and paused when pressed again, as a
  phone's ringtones are, with a play mark over its picture. Its `action` is one glass glyph clipped to the
  corner, the way to the thing itself without picking it. Choices without pictures are Chips.
- **CardTabs** switch among a few things of one kind where each has more to say than its name: a
  **CardTab** has a small picture, a label and a note of where it stands ("2 to hear"), the chosen one on
  the prominent glass of a choice made (a raised gray in dark, where near white is too stark at a
  card's size), and the rest on the fill, and what follows on the page is the chosen one's.
  **CardTabAdd** is last. A name is never cut short; the row scrolls sideways and never wraps. Views named by a word are a
  Segmented.
- **Unfold** is what opens in place and closes again, with what is beneath making way at the same
  pace: the Setup under a Line, a row only one answer needs, a word's choices, a search's overview
  as it `arrives`. Its children are given while it is closed too, so they are seen folding away.
  `spacing` is that of the stack it stands in. Anything that would push a page down in one frame
  goes in it.
- **Waveform** is a recording drawn as it sounds, where the recording is the work being judged; a
  player's own is Scrubber. `parts` are named beneath and pointed at by a press; `making` is
  a sketch with a light passing over it.
  Both lay **Seek** over what they draw: under a pointer a line and its time say where a press
  lands.

An editable thing always says so at rest. A wash only on hover is invisible on a phone and has to
be found on a desk (the owner, 2026-12-22).

## Entered

- **Switch** is a setting that is on or off and acts at once, as the system's switch: a 52 by 24
  capsule, tinted glass (`tinted`) while on, as the primary button is, deep enough in dark for
  the white knob to read (2026-10-10; a second violet, `accent-control`, did this before), the fill while off, its
  white capsule knob at the end of the state. Held, the knob grows past the track and turns to
  clear glass, then settles back on a spring (the Liquid Glass switch, 2026-10-08). A setting
  that needs a Save is a field, not a switch. A switch whose on stops something (Pause all
  notifications) is `destructive`: its track takes the danger fill while on (2026-10-12).
- **Checkbox** is agreeing to a sentence before a Save (an affirmation, a term), where a switch,
  which acts at once, would be wrong: a round box at the leading edge and the sentence beside it
  in the first ink, the whole row its label. Empty, a ring in the third ink, which holds over 3:1
  on the panel in both appearances where a hairline does not; ticked, filled in the first ink with
  a check in the page's tone, as a choice made is, never the accent (2026-10-08). That box is
  **SelectionMark**, the one drawing for whatever is among several chosen (an Option's `multiple`
  too), as the app's `SelectionMark` is its one (2026-12-10). The box is the browser's own, clear
  over the mark. One caller, the religion affirmation; it stays because it is a
  missing control of this group, and the next term or consent needs it.
- **Input**, **SearchField**: 44 tall capsules of solid glass with a hairline at
  rest. An Input takes an accent hairline on focus. A SearchField draws no ring: its glass swells a
  little and brightens under the pointer and while it is typed in. A SearchField in a bar beside a segmented control is
  `small`, 32 tall as the segments are and at most the status width, its words in the subhead,
  the segments' size; on a touch screen its words are 16, as every field's are, since an iPhone
  zooms the page into a field set smaller. **TextArea** is the same field for paragraphs (a prompt),
  at the row corner since a capsule cannot hold lines, resizable in height.
- **DashboardSearch** in `apps/web/app/dashboard/_frame/dashboard-search.tsx` wraps
  `SearchField` for dashboard lists and pickers. Use the regular field above a table and
  the small field in the sidebar. Escape clears a nonempty query before dismissing the
  surrounding sheet. Leave composition keystrokes to the input method.
- **ToneBanner** opens a record's own page in a tile tone: the plain tile at its full width, the
  record in white at the top, its state at the bottom trailing corner, not a link. The record and
  add cards it once stood beside were removed on 2026-10-08 with no caller.
- **DisclosureGroup** sets disclosures as a grouped list, as the system's settings do: one panel
  on the fill at the card corner, 44 rows parted by hairlines, each label at the leading end and a
  chevron at the trailing end that points on and turns down as the row opens. What opens is padded
  to the row's text, and a table inside drops its own panel. For a page's optional parts, folded
  away until wanted. **DisclosureSwitch** is a row of the group that only turns: its label at the
  leading end and a `Switch` at the trailing end, the height of a summary, for a setting that acts
  at once (added 2026-10-03 for Transparent in Graphics). A plain **Disclosure** keeps its
  down chevron, for an accordion such as the
  footer's. **Select** is the system's pop-up button: a capsule in the
  fill with no edge, the value in the label face, the up and down chevron (`UpDownGlyph`) at its
  trailing end, and the platform's own list when it opens, the whole capsule the control and the focus
  ring round all of it however wide it stands; at 32 by default or 44 when requested, sizing to its content so
  it can stand in a row beside a button. Its `size` is a control height, as it is on Button, and
  not the native attribute. Same height empty, filled, and focused. The search field carries a
  leading glyph and always reserves its 20 clear slot. **ClearButton** is the control in that
  slot, a 32 target drawn as a 20 dot that scales in once there is something to clear (`shown`);
  it and `searchInputClasses` are exported so the dock's field and a kept page's x are the same
  control. **DismissBadge** is the x that ends or forgets a whole surface: a 26 target over the
  surface's top trailing corner, drawn as a flat 16 dot of the third ink with the x in the page's
  tone, with no lift or glow. The dock's mini player carries one always; a Recent card shows its
  own only under the pointer or the keyboard's focus.
- **Dock** is the one bar at the foot of the viewport: a 52 capsule of floating bar glass between
  round glyph buttons of the same glass, all without an edge. Closed, `DockStatus` says where the reader is (a glyph,
  the place over a caption, a mono readout led by an accent progress ring, a
  magnifier); open, `DockField` is the
  search field, the glyph buttons fold away, and a centered glass panel holds the field,
  a plain fill there since the panel is the glass, above a scrolling `DockOptions` list. The marked `DockChipOption` has an accent border. `DockLoading` is the capsule while a place is on its way: a
  sheen and a centered magnifier, still a tap into search. `DockField` takes a leading `glyph` when it
  does something other than search, an `action` (a scope menu) after the words and before
  Clear, which takes room only once there are words to clear (the dock's field holds no empty slot
  for it), and `send` (`DockSend`, or Stop in its place) after it at the capsule's
  end, both shown while the field is in use; `Dock` takes `scrim={false}` when the field writes into the page, as a
  chat's composer does, and `summoned` when it is called up rather than kept: hidden until
  open, as the site search is. `DockAccessory` puts a page's own control above the capsule while the dock is closed and nothing
  else is up (a `DockHost` around the dock and the pages connects them); `DockStepper` is a step
  back and forward around a control of the page's own, in one smaller capsule of the same glass,
  made for it: the sura selector, the documents' selector. `DockToggle` is a setting beside the capsule that is on or off, its glyph
  and name always shown: prominent glass while on, the dock's glass while off (the
  chat's Fast). It rides above a phone's keyboard. While a player is all its accessory holds,
  the closed capsule draws in to a round search button at the trailing end and the player takes
  the rest of its row, as the app's tab bar shrinks beside its mini player (`yields`, on unless
  the capsule is a chat's prompt). One kept dock per page, and only
  where a reader needs it. See `docs/Features/dock.md`. A Swift counterpart is planned for the
  reader on iOS, where the same shape is the system's bottom toolbar with a search field.
- **FieldDialog** is one value changed in the centered card: the title names it, the one field
  (marked `data-autofocus`) sits close beneath the title with no dismiss button, Cancel and Save
  stand at the foot with Save the
  primary button and closed until the words differ from what is saved, Enter saves, and a failed
  save says why above the buttons and keeps the words: the danger ink on its own wash with an
  `AlertGlyph`, as a danger Pill marks an exception (2026-10-11; it was a bare red caption). A value that can be taken away altogether
  (a religion) has Remove at the leading end of the foot (`onRemove`), which opens the question
  below rather than acting. For a value typed and read over, where a
  switch would be wrong and a page too much: a name, a title, a number. Without a field it is a
  question before an act that cannot be undone (removing a passkey), the note saying what will
  happen and the button in the danger register (`destructive`). A step inside the dialog (a photo
  adjusted before it is sent) names its way out Back (`cancelLabel`), and Escape and the scrim
  take it too. The row that holds the
  value shows it as any other and opens the dialog from an **EditGlyph** in a GlyphButton at its
  trailing end.
- **PageSheet** presents a whole page over another: it rises to just beneath the navbar, full
  width on a phone and a reading column wide on a desk, scrolls on its own, floats the page's name
  and a caption at the leading end of its bar (so the page opens on its content, not a title), and
  lowers from its corner chevron, Escape, the scrim, or a pull down on touch. Its bar is the
  navbar's glass floating over the page, its buttons in two capsules (the page's, then the
  sheet's size and close). On a desk it stands a breath under the navbar, and an expand button beside
  the chevron gives it the full screen beneath the navbar, or opens the page's own address where
  it has one (`onExpand`, the chat). A page can add controls to the bar (`PageSheetActions`), a
  round back button at its leading end for a page it pushes inside itself (`PageSheetBack`, the
  chat's History), and a second row beneath its name for its own navigation (`PageSheetRow`):
  the modes, a row of chips, the verses on either side, starting at the leading end. The sheet's
  menu (`actions`) stands after what a page adds, last, as the app's More does. The page beneath recedes a little. A
  sheet stacked over another takes `back`, named for the one beneath, and `depth`, the open
  sheets beneath it, standing a step lower for each so the one it came from shows above it.
  `PageSheetFrame` sets a sheet's page as a page of its own, the bar's name, back and actions at
  its head (the chat at `/chat`).
  A route's `loading.tsx` renders `PageSheetProgress` inside it. See `docs/Features/page-sheet.md`.
- **ArabicInline** is Arabic quoted inside a line of another script: the Arabic face at a touch
  above the surrounding size, its own direction. Arabic that stands alone takes the `arabic` role.
- **SheetButton** is a round glyph on the fill in a sheet's toolbar, before its dismiss and drawn
  as it is, for what acts on the whole sheet (`actions`): sharing the track that plays.
- **Sheet** is the one modal shape, presented as the system presents a sheet: it rises from
  the bottom edge and rests on it, its top corners 24 round and its bottom flush, the home
  indicator's room kept beneath, the whole width on a phone and centered 520 wide above the
  narrow breakpoint (`anchor="top"` hangs a field's sheet from the top instead, and
  `anchor="center"` is the one small card in the middle of the screen, for one value, which
  FieldDialog draws; 2026-10-08, at the owner's request, where a floating dialog had been ruled out).
  Once open the centered card keeps its top edge and grows downward, so suggestions arriving
  beneath its field move nothing above them and never slide a button under the pointer
  (2026-10-11, found choosing a city).
  A sheet with several views takes their picker as `bar`, which stays under the heading while the
  content scrolls, and the one shown as `view`, so another begins at its top.
  Glass-thick over the scrim, edged by light and never a line. The heading and one note sit in a band of their own at the top, the
  heading in the interface `label` face and the note beneath in `subhead`, never the voice face,
  which is for reading, with a 32 fill dismiss circle at the trailing edge; the content begins a
  breath below the band and scrolls under it, the band taking a hairline once anything has
  scrolled beneath it. A pull down from the band lowers it on touch; no drag indicator. On opening
  the sheet itself takes focus, so no control is ringed before it is touched. Dismissal is
  `close` (an x ends a flow) or `lower` (a chevron drops content back down). `open` is the one
  truth: Escape, the scrim, a pull and the dismiss each ask through `onClose`, and a caller refuses
  by leaving `open` true, as a sheet mid-save does. The scrim counts only a press that began on it:
  one begun inside and let go outside, as words are selected, closes nothing. Its content lets go of the scroll at its ends
  and the page beneath holds still while it is open.

## Chosen and offered

- **Segmented** is a choice among a few views of one thing, as the system's segmented control:
  a 32 capsule of floating glass (`bar-float`) tinted with the system fill. The chosen
  **SegmentedItem** rests on a brighter glass lens. Each segment is at least 44 wide. `size="large"`
  is 44 with wider segments, for a page's own choice between views (Physical and Online on
  Communities; `large` in the iOS app's `Segmented`, which Quran Study's tracks take); the 32 sits in the dashboard's bar for a section's tools. The segments not chosen are
  in the second ink, darkening on hover. No accent, since a view is not an
  action. `brief` keeps a segment to its name on a phone, its glyph and count left for wider
  screens (a topic's parts). A track that scrolls keeps the chosen segment in view. Items are links (a view is an address) or buttons. It is a named group (a `fieldset`),
  never a landmark, so a screen reader's list of a page's regions does not offer it. Button
  segments make it a radio group (2026-10-17): the chosen segment is the one stop for Tab, so one
  is always chosen, and the arrow keys (following the reading direction), Home and End move the
  choice. Link segments stay links, the current page marked `aria-current`. A `count` follows the
  label in the third ink (the first when chosen), as a Chip's does. It is never
  wider than what holds it (`min-w-0`, since a fieldset keeps its content's width otherwise): a set
  too long scrolls inside its capsule. Disabled, the set dims and takes no pointer, so nothing
  changes on hover. Where all segments fit, the chosen fill lifts into clear
  glass, travels to the new choice and can be dragged there (`segmented-lens.tsx`); links keep their addresses
  and a set that scrolls changes in place. Check the resting selection with motion off.
  On the web, `.segmented[data-lens]` needs visible overflow above the track's scroll
  utility. Otherwise the browser scrolls to the enlarged canvas. Keep the overflow rule
  scoped to a fitting track. A genuinely long set still needs to scroll inside its capsule.
  Leave room in the parent for the first and last buttons to grow and take focus.
  Raising the button's stacking order cannot undo a parent's clipping.
- **Popover** is the card beside an element that WordRow's glance builds on: the top layer, so no
  scroller clips it and no transform carries it, on the preferred side when it fits, held inside
  the viewport's gutters, following its anchor as the page scrolls. Centered, or hung from the
  leading edge. A glance lets the pointer through. It is floating glass (`glass-float`, the regular
  material, frosted and lifted, alike in light and dark). Menus draw on it. Its `role` is React's
  `AriaRole`.

## Actions

- **Button** is `bordered` by default, the panel with its hairline, for every action that does
  not lead: Cancel, Load more, Retry, Download, the equal choices on the sign-in page. `primary`
  is tinted glass (`glass-tinted`, the accent frosted with a sheen and the glass edge), the one
  control that keeps the accent, one per view. A `small` bordered one is the stylesheet's solid glass,
  with no line. `glass` is the floating glass (`bar-float`), for a
  control that floats over the page, a picture or a bar: the landing page's second action, the way
  back over a community's picture, an error page's way home. `destructive` keeps the variant and
  sets the label in the danger ink, for a loss only (2026-10-10; until then `primary` was the
  default, `quiet` was the glass, `neutral` the bordered and `danger` a variant). Sizes are
  `regular` (32, never written), `large` (44, a hero action) and `small` (26, an action inside a
  table's row, as Revert in a community's changes). Continuous corners, medium labels, the
  primary's a step up at the heading's weight. Swift's `PrimaryButtonStyle(size:)`,
  `BorderedButtonStyle(size:)` and `GlassButtonStyle(size:)` (`packages/tokens/swift`) draw the
  same boxes, `.regular` 32 with 12 padding and `.large` 44 with 20, in `label-sm`. Filled and
  hairlined controls share an outer box because the padding is exact and off the grid on purpose.
  **ButtonLink** is the same shape as a link, the router's link for an address inside the site. The way back from a page to the one that holds it, above the title, is
  a `glass` ButtonLink with the back chevron before its label, the same over a picture as on the
  page; one per page at most (a `BackLink` primitive was folded into it on 2026-10-08). **TextLink** is the one inline link: accent and underlined, the same everywhere it appears in
  copy, including verse keys cited inside a sentence. `no-underline` fails the check. **TextButton** is
its twin for an action inside a line of copy (the chat's Clear chat): the same accent and
underline, a button. **NavLink** is the
  one navigation link, for menus and the site map: the second ink at rest, the first on hover, never
  underlined, in `subhead` and the secondary ink by default. `selected` is where the reader already
  is. It keeps its color on hover and sets `aria-current="page"` unless the caller says otherwise.
  The default is the accent. The desktop navbar uses `selectedColor="primary"` with semibold
  type to mark the current section. One set in the accent (a
  place's name, the way on to its page) deepens to the pressed accent on hover, as a TextLink does,
  never to the first ink. A bar's plain controls are NavLinks
  too, through `as`: the navbar's glyphs, the footer's marks, the account link. It is inline, so
  the text alone is the target. **PickerButton** is a bar's picker (a sura, a document, a
  section): the current choice in `label-sm` with a down chevron, a step quieter on hover, opening a
  sheet or a menu. **MoreLink** is the way from a row to the whole set it samples ("Browse all"), set
  beneath the row: a glass button with an arrow, or the set's own shape, before its label, as
  every button sets its glyph. One per row at most.

## Chips and the parts of the dock and the sheet

- **Chip** is a 32 capsule that narrows or toggles (`size="small"` a 26 capsule in the caption for
  a dense bar, the target still 32), the floating glass at rest: `selected` is prominent glass, `aria-pressed`
  says so, `count` sets a figure after the label in the secondary ink ("Verses 248"), and
  `onDismiss` adds a 32 dismiss target drawn as a 20 dot. A row of chips is a
  **ChipGroup** with a `label`, a `fieldset` read by that name, never a tablist; the chips wrap,
  or with `scroll` sit on one Rail. **ChipLink** is the same capsule as a link, the same at rest
  (until 2026-10-10 it stood on the fill); its `small` size keeps a 26 capsule inside a 32 target,
  and `onDismiss` adds the same dismiss target beside the link, its own control.
  **GlyphLink** is a glyph that goes somewhere, with a required `aria-label`; **GlyphButton** is a
  glyph that does something: a 32 round target with no fill (`plain`), the second ink turning to
  the first on hover, for a row of actions on an object (a verse card's play, copy, share). A chip
  or a glyph takes `variant="glass"` to float in the dock's glass in the first ink, as a page
  sheet's corner buttons and a shelf's arrows do. **OpenMark** is the mark at the end of a card or
  a row that is itself one link: a chevron, or with `out` the up-right arrow for another site, in a
  round of the same glass as large as a copy button. It is never pressed itself: it swells and
  gives when the pointer is anywhere on the link. A ChipLink that is `selected` is prominent glass
  and says `aria-current`.
- **Menu** is the small card of options that opens from a control (the search's order).
  Its floating glass uses the bar's tint to keep labels legible over artwork. The arrow keys move the focus through its choices and round, Home and End to the first and the last
  (2026-10-17), except in a field or a radio group, where the arrows are theirs. Escape, a press
  outside, or Tab leaving it closes it, and the focus goes back to its control unless Tab took it
  on. **Rail** is a row that scrolls sideways without a bar and fades at whichever edge
  more lies past (the search's filters, a row of chips), measured again as chips arrive. The glyph set (`ArrowGlyph` through `UpDownGlyph` in
  `icons.tsx`) is one drawing grid at the icon sizes, each taking a `color`; a new glyph is added
  there, never drawn inline. `cn`, `focusRing`, `searchInputClasses`,
  `geometryFor`, `geometrySvg` and `backdropSvg` are the helpers the composers share, and
  `UI_COPY` (`copy.ts`) holds the words the primitives say on their own (Close, Clear, Footnote
  3), so the reader's twins of them say the same; the reader's and the player's labels (Play,
  Pause, Send, Verse 2:255, Now playing) live there too (2026-10-17).
- The reader also exports the dock's tabs (**DockTabs**, **DockTab**, **DockTabsButton**), **DockProgress**, **PageSheetFooter** (a page's actions at the trailing end of the
  sheet's foot, as a dialog's Save stands), **NoteText** with `NoteLinksContext`,
  `useInPageSheet`, `topSheetBody` (the scroller of the sheet on top, where a lookup by id
  belongs, since a sheet's verses share their ids with the page beneath), `splitInitial` (the
  drop initial a work opens on), and the `BookBlock`, `BookLine` and `BookVerse` types the book
  is set from. `NoteLinks` carries `references`, the app's citation parser, which cuts a note
  into `NoteSegment`s, so the reader knows no work's rules; see `docs/Features/dock.md`,
  `page-sheet.md` and `reading-modes.md`.
- **Highlight** marks the searched words inside verse text; **Verse** and **BookFlow** take
  `footnoteMark` from the app, which has it from the Quran package, since the mark is the data's
  and not the primitive's.
- **DockButton** and **DockChipOption** are the dock's own controls (`docs/Features/dock.md`), and a
  chip over the dock is a **ChipLink** with `variant="glass"`;
  **PageSheetAction**, **PageSheetActionLink** and **PageSheetButton** are the sheet's
  (`docs/Features/page-sheet.md`). They are exported for the two composers and the gallery, not for
  a page to draw a dock or a sheet of its own.

## The gate for adding one

1. Two features need it, or it is a missing member of a group above.
2. It takes tokens only and carries `focusRing`. `pnpm lint` passes.
3. It has a doc comment saying what it is and the rule it enforces.
4. It appears in the gallery, which is the Brand page (`apps/web/app/brand/page.tsx`, a chapter
   under `apps/web/app/brand/_chapters/`), and in this file.
5. It has a Swift counterpart planned or written in `packages/tokens/swift` when it will
   appear on iOS.

Tables put search above filters instead of packing both into a horizontal row. Hover uses the
neutral `hover` token; row dividers remain visible in every state.

A Card's `padding` is `md` for compact content, `lg` for longer copy, or `none` for a caller that
owns its insets. The large size uses sheet margin, including the belief cards on the home page.

TileLink accepts a `caption` below its artwork on a solid card surface. Use it when a tile
needs explanatory text so patterns never run through the copy. Primary Button labels use the
heading's weight; other button variants retain medium labels.

## Bars

Use **TrendLine** for a sequence of dates and **Bars** for discrete runs or daily bills.
Both use **ValueAxis**. Label the guides in the unit the reader sees, including dollars
for source amounts in cents. A one-unit range needs just its endpoints. A flat range
needs one label. The line and its guides must use the same lower bound and span.

- **TrendLine** fits dates to the measured label widths and available plot width.
  Each vertical guide lands on a real observation. Keep today dated. A dashed final
  segment and a breathing dot distinguish a day still in progress. Reduced motion
  keeps the dot still. Pointing, touch and the arrow keys reveal exact values.
- **Bars** names every column up to twelve, then the first, middle and last. A
  press holds the readout and the arrow keys walk the bars. A zero is a quiet stub.
  The danger tone marks a fault. Keep enough space for the axis on the smallest card.
- **ChartFrame** in `apps/web/app/dashboard/_frame/chart-frame.tsx` owns the heading,
  range picker, table button, sheet and light ± footnote. **DashboardTrend** supplies
  the series, metric and view controls. Use the same frame for period summaries that
  have no daily series. See the [dashboard](../Features/dashboard.md) for defaults,
  comparison periods and what may be added across days.

## Dashboard navigation

- **SidebarGroup** names a group. Its title can open the group overview. **SidebarLink**
  leads with the section glyph and marks the current destination. Use its `accessory` for
  a separate menu button at the trailing edge. Keep one hover surface across both targets.
  The button opens the page menu without changing the current page or moving the rows.
- **DashboardTools** in `apps/web/app/dashboard/_frame/dashboard-tools.tsx` keeps the
  page picker and leading action together as the header scrolls away. Let the row make
  space before revealing the compact title. Hide it before the space closes. Test with
  the longest action at the trailing edge and with no action.

## Breadcrumbs

Where the reader is, as the trail of places that holds it (`Breadcrumbs` in
`packages/ui/src/breadcrumbs.tsx`): the section, the tool, the record open over it, each a step
in the label face with a chevron between, the earlier ones links in the second ink, the last the
page's heading in the first ink. A step new to the trail enters as a page does. `trailing` holds a
mark of the place's standing condition, such as a Pill, at the row's far end. With `heading`
(2026-11-09) the trail is a panel's head: the parents in one small row with `trailing` at its end,
and the place's own name beneath them in the title role. Dashboard pages use `heading="hero"` in
the globe header, with the access eye as `trailing`; the description sits below and page actions
share the toolbar.
The landmark's name comes from `UI_COPY`. Added 2026-10-08.

## What came of an act, and what stands

- **Toast** says what came of an act the reader just did where they will see it wherever they
  are: a capsule of floating glass (`glass-float`) at the foot of the viewport, centered above the
  dock, standing four seconds, read aloud as it arrives. A word too long for it breaks inside it. `danger` leads with the `AlertGlyph`, for
  an act that did not happen ("One test a minute"). Words only, except one `action` for an act that leads somewhere ("Bookmarked", View). A page renders
  its one toast from `useToast()`. Why an act did not happen is a toast, never a line of red
  words beside the control (2026-11-18): `Failure` in `apps/web/components/failure.tsx` takes the
  reason a control keeps and says each new one once. Two things stay on the page: a dialog's own
  reason, which stays in the dialog, and a state the page shows (a file that could not be read,
  what a record still lacks), which is not news. An open dialog is in the browser's top layer, above it, so a
  dialog that reports through a toast closes first, unless the toast is the dialog's own:
  `useToast({ inline: true })` draws it inside the sheet, at the foot of the nearest positioned box
  (over the full player's artwork, for shuffle and repeat). It
  is drawn in the body through a portal otherwise, so a page's transform (its fade) never moves it
  off the viewport. Added 2026-10-12 for notification
  tests, which had reported in a line at the foot of a long section, out of sight.
- **CheckSeal** is a standing condition that is as it should be, as a mark beside its words: the
  success seal with a white check (notifications on for a device, on the Profile overview). It is
  the verified seal retired with the vouching (2026-10-09), brought back on 2026-10-12 for this.

## Readouts that keep themselves current

- **RefreshButton** sits inside the caption that says when a readout was last read ("Updated
  12:19 AM"), just after its words: a glyph the size of the line's text, its place kept from the
  start so the line never moves, that fades in once the reading has stood a few seconds and turns
  its arrows once each press, still under Reduce Motion. The readout reads itself again each minute
  anyway; the button is for the reader who will not wait. Added 2026-10-11 for the practices on
  the Profile overview; the allowance's readout is the next to take it. A Swift counterpart is
  planned.

## Results and empty lists

- **Pagination** (`says` for steps through a set, "5 of 114") spans the width it pages: Previous at the leading end, Next at the trailing end,
  in bordered buttons, and the page centered between them, "Page 2 of 10" when the list knows
  its length (`pages`). A direction with no page is disabled, retaining its place. The app supplies its router link so page changes
  keep the surrounding dashboard or public page. Cursor history lives in the address, preserving
  filters and the way back after a refresh or shared link. Added for Library browsing and its
  dashboard on 2026-10-10. A Swift counterpart is planned for paged Library lists on iOS.
- **EmptyState** is every empty list and every value not given yet, on the page or in a group:
  a card's glass (the plain fill where it stands in a card), a quiet sentence and, where useful, the action that fills it, never
  inside a card of its own. An empty Table draws it in place of its panel. A section that has
  nothing yet (a religion, a city, a community) draws it directly rather than an empty table. Tables and sheet lists share it, so an empty Sources,
  Text or Topics section follows the dashboard's existing empty table treatment.
  Added on 2026-10-10. A Swift counterpart is planned for the Library on iOS.
