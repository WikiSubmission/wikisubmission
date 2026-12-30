# iOS

How a screen of the app is decided. The design system (`design-system.md`) holds; this says what
it means on a phone. Short enough to check a screen against before building it.

## The web illustrates

The site shows what a feature is: its concepts, its words, its order. The phone decides how it is
held. Carry over the concepts (the reading modes, a verse's sheet, the voice for scripture,
search over sets, SubmissionAI) and never the chrome (docks, floating rows, filter bars, action
rows drawn on content, cards as containers for text). Where Apple has a shape for the thing, take
it: Apple Books for reading, Apple Music for rooms and search, Messages for the chat, Dictionary
for a sheet about one thing.

## The system carries navigation

- The navigation bar names the place. A reader's bar is inline: the name as the title, where it
  stands as the subtitle ("The Heifer" over "Sura 2"). The content does not repeat it.
- Options live behind one door: a toolbar menu (`ellipsis.circle`) holding pickers and toggles.
  Not a strip under the bar, not a settings sheet with rows, not a bar at the foot. The one choice
  that stands in the bar itself is a page's grid or list, two glyphs in the site's track
  (`Segmented` with `glyphs`), as every topic has.
- Use `SectionHeader` for a shelf. When the title opens the full list, keep its forward
  chevron with the title. Group the trailing glass actions with `WSTokens.Space.xs`
  between them and leave more room between the group and the title. Keep their tap
  areas intact. Use `FoldTitle` when the content opens in place.
- A page's own search is a magnifier in its bar (`BarSearchItem`) that opens a field under the title
  (`barSearch`), where it stays as the page scrolls: Topics, Music, Communities and a Library
  section. A sheet or a list made to be searched keeps the system's field, always shown.
- A screen's own moves live in its title: a tap opens every sura as a short list where the name
  stands, scrolled to the one read and checked, as a menu of chapters is. What follows the content stands at its foot as quiet buttons at the ends (the sura
  before at the leading end, the sura after at the trailing end), as a book's chapters step.
- Nothing floats over content but the system's own bars and the mini player, which rides the
  tab bar. The tab bar stays whole as one scrolls, so the player keeps a full row of
  its own above it; a reader never hides it.
- A study is a sheet with detents, inline title, Close at the leading end, steps at the trailing.
  A conversation is not a study: the chat is a screen pushed on the room's stack, so the way
  back is the bar's, and what it opens (a verse's sheet, a document) stands over or after it.
- A row that opens somewhere to change its value says so: the value in the third ink and a
  chevron after it (`SettingRow`). A switch is a switch, on in the accent's violet from the
  root's `AccentToggleStyle`, never tinted where it stands. Sign out and Remove stand in the
  danger ink. An empty list is the site's `EmptyState`: the fill, one quiet sentence, the action
  that fills it beneath; never a symbol with a headline.

## Text is the object

- In Verses a verse stands on a card of glass (`glassSurface`), tinted with the wash
  while recited or picked: its number small and in the third ink on a row of its own over the
  text, never in a column beside it, the text in the interface face at the verse role across the
  card, the languages beneath in the second ink, the Arabic
  trailing, the footnotes beneath in the subhead. No row of glyphs at rest. Reading is the book:
  its paragraphs stay text on the page. A section's subtitle separates sections.
- A container is glass, never a flat fill: a tile to browse, a sheet, a verse's card, a message
  said, a notice, an empty state. Reading's paragraphs and an answer's text stand on the page.
  A card never takes a gloss that darkens from its top edge, which reads as a shadow. Glass that
  moves is animated flat (scale, offset, fade), never with `rotation3DEffect`, which glass draws
  wrongly.
- The app's tint is the accent, as an Apple app's is its color: the tab chosen, a bar's buttons,
  a menu's glyphs and its checkmarks alike, an alert's buttons and links draw in it. The window
  takes the same accent (`windowTint`), since SwiftUI's tint never reaches what UIKit presents
  (an alert's buttons, the share sheet, a sheet hosted from UIKit), which otherwise fell back to
  the system's blue. A screen never resets the tint to an ink, which set a menu's glyphs apart
  from its checkmarks. A Settings row's glyph beside its words (`SettingRow`), a What's New
  feature's symbol in Notices (`WhatsNewFeatureRow`) and the chevron of a
  section that folds, on a verse's study or a community's page (`FoldTitle`) and a region on
  Explore, take the accent too. A region on the Communities list opens the region, so its
  forward chevron is a heading's that leads on, in the second ink.
  A toggle in a menu draws its glyph and checkmark in the accent as a button there does
  (`AccentToggleStyle`), never apart from them in the ink.
  What is inked by name keeps its ink: a glass button (`glassAction`), a chip, a switch's words,
  a section's chevron elsewhere, a heading's that leads on (`HeadingChevron`) and a history's
  fold by period, in the second ink, a row's trailing chevron in the third, and a glyph
  that only decorates. The tinted button marks the one action that leads, and a live
  state takes the wash (the verse recited or picked; Nearby, Now).

## Acting on content

- A tap on a verse washes it and opens its sheet, which begins on what to do with it; the verse
  stands beneath the actions as Verses sets it (its number, its text, the Arabic where shown),
  then its words, never above the actions. A long press offers
  everything (copy, share, bookmark, recite, text, ask, about, select) as the system's context
  menu. Select chooses several verses, as the system's lists select, and acts on them from the
  bar at the foot.
  Actions in a sheet wrap as a row of chips, never a sideways scroll.
- Words can be selected as any text can. Selecting never fights picking: a selection in hand
  means no pick.
- A result in a list opens on a tap; its long press offers what a verse's does. A data row keeps
  one quiet control of its own (play on a verse found) and nothing else.

## Words

- A screen is a title, then its content. No sentence under a title, no caption under a section,
  no line that explains the control beside it, no example set as a paragraph.
- Where an answer may be wrong the screen says so once, beneath the field that asks, not under
  each answer.
- An empty list says what is missing in one line in the second ink, and nothing else.
- A button's label stands whole beside its neighbors on the narrowest phone, and a symbol stands
  bare (`design-system.md`, Controls and marks).
- American English, no dashes, no exclamation marks.

## Code that compiles

The owner builds; a session does not. So what is handed over has to compile the first time:

- Every type, member and modifier a file names exists, and nothing is declared twice.
- Every `switch` is exhaustive.
- A long view expression is broken into smaller ones before the compiler gives up on it.
- Nothing newer than iOS 17 is called without an availability check.
- Strict concurrency holds: no value crossing an actor that may not.

## Before building

Read the site's feature document for the words and the order, then set the screen as Apple would
set it, then take out everything that explains itself. A screenshot should read as a system app
that happens to hold scripture.
