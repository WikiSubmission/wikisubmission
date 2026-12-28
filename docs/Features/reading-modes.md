# Reading modes and study sheets

Two ways to lay out a sura, the verses word by word as one of them shows, and a sheet for any verse or root, each at an address of its own. Update this file in the same change that makes it stale.

## What it is

A sura reads in one of two modes. The sheet's second row is three controls: the modes as a
segmented control (Verses, Reading) at the leading end, centered where the row has room (from the
narrow breakpoint up), and together at the trailing end the language behind the globe (a press
opens the languages as rows, Primary and then each one read with it, the last row adding the
next; its name on a desk, its code on a phone) and Show behind the eye,
what each verse carries besides its translation (Arabic, on unless turned off, with Word by word
beneath it while it is on; Transliteration; Subtitles; Footnotes; and More translations, which unfolds its list in the menu), with a
count of every switch that is on and each more translation. On a phone Show is the eye and the
count alone. Reading's Show holds what stands beside each paragraph, a set of its own that starts
empty (`with=arabic,translit,french`): Arabic, Transliteration and More translations, with the
Subtitles and Footnotes switches the two modes share. Reading's language list offers the original
Arabic first (`original=1`), which sets the book right to left in the Arabic face, without the
translation's subtitles and footnotes; the book in the original stands alone and has no Show.

- **Verses**, the reference: every verse a soft card headed by its full key ("44:31") on a row
  that also holds its actions (`components/reader/verse-actions.tsx`): recite from it (where a
  recitation is published), copy, share and About this verse (the info glyph, which opens the
  verse's sheet) as glyphs, then an upright ellipsis whose menu holds Bookmark, Text (the words in
  a plain sheet to select or mark up, kept nowhere) and Ask. Reading's floating row is the same. The actions show
  while the card is hovered, holds the focus or has one of their menus open, and always on a
  touch screen. The translation, the added languages, the Arabic when shown, and the footnotes
  follow. Each Arabic word is a button: under the pointer it opens the same glance as Word by
  word, and a click opens its root's sheet. The sura's words are read only while the Arabic is
  on; until they come the Arabic is plain text. The card itself does nothing, so its text reads
  and selects as text.
- **Reading**, the sura as a printed book: one continuous column read by scrolling, in the voice
  with its figures, hyphenated lines with hanging punctuation, justified from a desk's width and
  ragged on a phone, where a line holds too few words to justify, a word broken only where it
  leaves three letters on each line, paragraphs run on with the next indented and
  one that opens a section flush. A section's verses are one paragraph (a long section broken into
  paragraphs of a comfortable length, at a verse with notes where one falls, so a paragraph is
  never a lone verse), with a drop initial only when the opening paragraph can fill its two
  lines, and a verse's footnotes beneath the paragraph its mark is in under a short rule, ragged. Verse
  numbers are small raised old-style figures set against their first word, each the link to its
  verse's sheet with a target the height of its line; subtitles and the
  first line after each are in small caps. A click or a tap on a verse's words focuses it: it
  takes the highlight and its actions float in glass over the line pressed, until a press
  elsewhere, Escape or a scroll (`components/reader/reading-actions.tsx`). Select verses in the
  sheet's menu chooses several, with the same bar as Verses (`verse-selection.tsx`). The iOS app
  sets the same book through TextKit (`apps/ios/WikiSubmission/Features/Quran/BookText.swift`):
  ragged on a phone held upright and justified beyond it, a word broken only with three letters
  each side, a paragraph that opens a section flush, notes ragged, and the space before a
  verse's number part of the number's target. The Android app sets it in Compose
  (`apps/android/app/src/main/kotlin/org/wikisubmission/android/features/quran/Book.kt`) the
  same way, with two differences that are the platform's: its hyphenator takes no limit, so a
  word breaks where the system breaks it, and a tap anywhere on a verse opens it, so its number
  needs no target of its own.
- **Reading with texts beside it**: with anything chosen in Reading's Show, each
  paragraph is followed by the same verses in each text, every verse under its number. On a phone
  they stack (the translation, more translations, the Arabic, its transliteration, then the
  notes); from the wide breakpoint two columns face, the translation with more translations and
  the notes in the first, the Arabic and its transliteration in the second, their first lines
  level (a second translation faces the first when no Arabic is on). Paragraphs are shorter
  (30 to 80 words), stand flush with room beneath, and the opening takes no drop initial. A
  verse hovered, pressed, chosen or recited is marked in every text. With Subtitles off a
  section still opens a new paragraph; with Footnotes off the marks go with the notes. The apps
  have the same, from the reader's menu and the Languages sheet under With each paragraph, the set
  kept on the phone as `pairs` beside Verses' `additional` (`ReaderSettings`): the iOS app sets
  each text through TextKit (`Book.beside`) and faces the columns on an iPad, the Android app in
  Compose (`BookPair`) from the wide breakpoint's width. A press on a verse in any text opens
  the verse, as a press on the translation does. On Android the facing first lines are not
  leveled.
- **Word by word**, a choice of Verses' Show: every verse word by word on its card, the Arabic
  large over its gloss, right to left, the word's transliteration between them, the translation
  beneath, then what the reader has on with each verse. A word opens its root's sheet; the info
  glyph on the key's row opens the verse's. A word card out of view waits to be drawn
  (`content-visibility: auto`, the only cards that do); once the page settles, the cards are
  drawn a few at a time in idle moments, never while the reader scrolls, so the page keeps true
  heights (`components/reader/warm-cards.tsx`).

These kinds of sheet rise over whatever page is open, one of each at most:

- **A verse's sheet**: a switch (Verse, Word by word) kept for every verse's sheet, over the
  verse with the Arabic and its transliteration, or its words over its translation; Copy on the key's row,
  Read in Sura N (the main action) with Share, Recite (inside the Quran, where the player is at
  hand: it opens the sura at the verse and plays from it), Text and Ask about this verse, its
  footnotes, and steps to the verses either side.
- **A sura's sheet**, from Read in Sura N or a search result: the sura as Reading's scroll in the
  primary language, landing on the verse and marking it live. A number opens that verse's sheet.
  When the page beneath is already that sura, Read in Sura N lowers the sheets to it instead. Its
  toolbar carries what the sura's page does: play from the verse in view (`sura-listen.tsx`) and
  the menu's Bookmark, Ask and Select verses (`sura-menu.tsx`).
- **A root's sheet**: the root's letters large and centered over its first senses, its figures
  (words, verses, forms) as three cards, and the word it was opened from, which opens that
  verse's sheet. Then the lexicon's senses; its forms as a table, the most used first and the
  first six until Show every form, a row choosing the form that narrows the verses; and every
  verse that uses the root, drawn word by word with the root's words marked and the translation
  beneath.
- **A document's sheet**, raised when a sheet links to the introduction or an appendix.
- **The chat**, from Ask on a verse's card or its sheet, with the question already asked.
- **Bookmarks** and **History** (`bookmarks.md`, `history.md`).

Every sura opens on its cover, the same in every mode (`SuraCover` in
`components/reader/cover-heads.tsx`, the `CoverHead` primitive): the painting the sheet's width,
on a dark ground whatever the appearance and fading at its foot into it, and over its last
stretch the name, the transliteration and "Sura 2 · 286 verses · Revealed 87th". On an expanded
sheet the painting keeps to the sheet's column, its sides whole. It stands no more than nine
twentieths of the screen tall, cropped a little above its middle. Where the sura has one, the
Basmalah follows, set apart and never numbered "0" (`Basmalah` in `@ws/reader`): ﷽ in the Arabic
face, then its translation as an epigraph, in every mode whatever languages are on. Sura 1 (whose
Basmalah is its first verse) and Sura 9 open on their first verse. The introduction and the
appendices open the same way (`DocumentCover`), on their words alone, with "Appendix 19 · 12 min
read" beneath the name.

## How pages and sheets open

One rule for every link and control in the reader, in `apps/web/lib/reader/links.ts`
(`linkAction`, which `links.test.ts` tests rule by rule; `useReaderLinks` applies it):

1. On the front page, a link opens its page in the sheet.
2. A link that only changes the sheets over the page raises them: a verse's info glyph, a word,
   a verse in a root's list. Stepping to the next verse in a verse's sheet replaces that sheet.
3. A link to a verse of another sura raises that verse's sheet over what is open, wherever it
   is: a citation in the chat, a verse in a document. Search results and a set of passages are
   the exception (`data-in-context`): a result raises its sura's sheet at the verse, and a sura
   in the results raises its sheet at the top, so the results stay beneath. A verse past its
   sura's end is a link to the sura, and no address names one in a sheet. From a sheet, a verse
   of the page's own sura raises its sheet too. A footnote's reference (`data-reference`) to a
   verse, an appendix or the introduction raises that sheet the same way, from the page itself
   as from a sheet, and keeps the sheets already up.
4. From a sheet over the page, another page opens as a new tab and the page beneath is kept as
   a tab, its sheets with it. Read in Sura N is the exception: it raises the sura's sheet.
5. On the page itself, a link replaces it, as a link in a browser tab does: the next sura.

Sheets stack over the page, all the same size as the page's sheet (`page-sheet.md` has the
stacking); Escape, the chevron, the scrim, a pull, and the back button lower the top one. A kind
already in the stack gives way to the new one on top; an address read with two of a kind keeps
the later one, on top, as raising it would have written it. Raising the chat also keeps it as a
tab, so it can be found once lowered. The dock is the chat's composer while the chat is on top.

## Where it lives

- Addresses, all shareable:
  - `/quran/2`: the mode the reader last chose, else Verses. The proxy reads the choice and
    serves the address from the form in that mode, so the page arrives in it and the address
    stays bare. Where a page arrives in another mode all the same (a shared cache's copy, one the
    router fetched before the choice changed), the address takes the mode on in place
    (`?mode=reading`, or `words=1` for a kept `words`) and the sura reads again in it, the verse
    in view held (`app/quran/[chapter]/kept-mode.tsx`). `?mode=reading` and
    `?mode=verses` name one, and an address that names a mode keeps it on every link built from
    it. `words=1`
    sets Verses' Arabic word by word; the Arabic is on unless `arabic=0` turns it off;
    `?mode=words` reads as `?mode=verses&words=1`.
  - `/quran/2?verse=30` lands on the verse and marks it live, in every mode.
  - `?open=verse:2:255&open=root:rHm:2:255:3&open=chat` on any reader address: the sheets, from
    the bottom. `root:` takes the root's slug and the word it was opened from; `&ask=` carries
    the chat's first message, set in the composer for the reader to send. `sura:27:40` is a
    sura's sheet landing on a verse, `sura:27` at its top. `document:0` is the introduction and
    `document:19` an appendix. A root's slug is one Latin letter a letter (`rootSlug`, after
    Buckwalter with its symbols swapped for letters); a root with a letter outside the table
    keeps its Arabic.
- State: `READER_MODES`, `ReaderMode`, `Overlay`, `raise` and the rows for `mode` and `open` in
  `apps/web/lib/reader/params.ts`; `ReaderState.mode`, `stackFrom`, `withStack`, `withSettings`,
  `routeOf`, `studyHref` and `askAbout` in `apps/web/lib/reader/href.ts`. What a sheet is called,
  in its bar, the dock and a citation's sheet alike, is `sheetBarOf` in
  `apps/web/lib/reader/places.ts`.
- The sheets, in `apps/web/components/reader-sheets/`: `verse-study.tsx`, `sura-study.tsx`,
  `root-study.tsx`, `document-study.tsx`, `chat-view.tsx`, and `study-section.tsx`, the part the
  study sheets are built from; they read through `lib/use-async.ts`. `sheet-content.tsx` is the
  one registry of them by kind. `lib/reader/overlay.ts` is the address as the stack
  (`useOverlay`); its `dropOverlays` lowers a sheet of one kind wherever it stands, or every
  sheet. The frame (`apps/web/app/quran/_shell/reader-shell.tsx`) draws the stack, leaving out a
  kind its work does not raise (`overlays` in `apps/web/lib/reader/work.ts`).
- The sura's parts its page and its sheet share, in `apps/web/components/reader/`:
  `sura-body.tsx` (the bodies and the Basmalah), `verse-actions.tsx` (a card's actions; its copy
  and the word glance come from `apps/web/components/reader-sheets/verse-parts.tsx`),
  `mode-switch.tsx` and `verse-words.tsx`. The page's own `sura-nav.tsx` (the sura's name in the
  sheet's bar, which opens the suras) stays in `apps/web/app/quran/[chapter]/`.
- `apps/web/components/reader/hold-place.tsx` holds the verse in view across a switch of mode
  and across any setting the menus apply (the languages, word by word, footnotes): the settings
  call `holdShownPlace` before they navigate, and `KeepPlace` keys on the whole layout. It looks in the sheet on top alone (`topSheetBody` from
  `@ws/reader`), since a sura's sheet over a results page shares its verses' ids with them.
  `verse-in-view.ts`, beside it, says which verse is being read, finding each verse by the work's
  anchor. On a scroll it checks the current verse and the next first, then searches by halves if the reader moved on. Its hook changes its state only when the verse does, so a scroll re-renders nothing
  until a verse is passed.
- The shared segmented control keeps the fill on the previous mode until the moving glass draws
  its first frame. The lens uses the selected text color even while the labels change color.
- Reading's scroll is `BookFlow` in `packages/reader/src/flow.tsx`; the blocks it is set from are
  in `book.ts`, with the texts set beside it (`BookPair`) and the marks a verse shares with them
  (`markVerse`). Reading's own set is `pairs` in `apps/web/lib/reader/params.ts`.
- When a sheet page has nothing to show, `sheet-state.tsx` draws it: `error.tsx` and
  `not-found.tsx` both use it.
- Domain: `packages/quran/src/words.ts` and `quran.words`, `quran.root`, `quran.rootVerses` in
  `client.ts`. The web layer caches `getWords` for a day.
- `apps/web/lib/quran/chapter-tile.ts` holds how a sura's tile is drawn (`CHAPTER_TILE`,
  `chapterTone`), for the link cards and any sura without a cover; the covers come from
  `@ws/ui/covers`.
- Primitives: `Segmented`, `BookFlow`, `WordRow`, `Popover`, `GlyphButton`, `GlyphLink`, and
  Verse's `surface`, `actions`, `words` and `anchor`. See `docs/Rules/primitives.md`.

## How it works

- The mode rides on reader URLs built from the reader's state (the dock, results, the steps to
  the next sura). The frame's takeover of plain links carries the languages but never the mode:
  the bare address opens in the mode last chosen, else Verses, so carrying the page's mode would
  pin every link to the mode on screen. Tabs key a sura by its path, so a sura is one tab in any
  mode.
- Choosing a mode is a link. As it is clicked the switch notes the verse in view and where it sat
  on screen; the new mode puts that verse back there.
- Raising a sheet pushes an entry without asking the server for the page again, marked as one of
  ours; lowering the top sheet goes back over it, which is what the back button does too. A
  shared link opens its stack over its page, and lowering a sheet the reader arrived on replaces
  the address without it.
- Words: a row is one tab stop, the arrows follow the script, Home and End go to its ends. With
  a pointer, resting on a word gives it the accent ink and opens a glance above it: the gloss,
  the transliteration in italic, then the root and its first senses where it has one. On touch
  a tap opens the glance with Details beneath, as the app's glance has it, which opens the root's
  sheet; a second tap on the word does too. A word opens its root's sheet and stays marked while it is open. Verses' Arabic line is the same row
  with `layout="line"`.
- A subtitle drops the footnote mark the data gives some subtitles; the footnote itself shows
  with its verse.
- A footnote's references are links, wherever the note is shown: the appendices and the
  introduction in every way the notes name them ("Appendices 1, 2, & 26", "App. 1", "Appendix
  One", "the INTRODUCTION"), the verses they cite ("3:54-55", "6:121, 148, 150; 7:32", "Footnote
  5:38"), and a verse named by its number alone ("Verse 146"), which is the note's own sura. Each
  opens in a nested sheet. A verse the sura does not have (the two false verses of Sura 9) and a
  Bible citation ("Malachi 3:1") stay text. `noteReferences` in `packages/quran/src/notes.ts`
  finds them, checking each verse against the sura's length (`hasVerse` in `keys.ts`); `NoteText`
  in `packages/reader/src/note.tsx` draws them. The app hands it both through `NoteLinksContext`
  (the work's `noteLinks`), so the reader package carries no work's citation rules of its own.
- A form is a word with its vowel and recitation marks folded away (`arabic_form`), so the case
  endings of one word count together. Prefixes stay: وَرَحْمَةً is its own form beside رَحْمَةً.
- Counts and verse lists cover the numbered verses. The unnumbered Basmalah is part of a sura's
  words, so it can be studied where it stands, but never counted.
- Word by word is heavy on the longest suras: Sura 2 draws 6,120 words, about 465 KB gzipped
  against 180 KB in Verses. The word's layout is one CSS class for that reason.

## What it stores

One cookie: `ws.quran.mode` (`MODE_COOKIE`), holding the mode last chosen from the switch
(`reading` or `verses`) for a year. The proxy reads it for a sura whose address names no mode and
sends the request on to the form in that mode; no page reads it, so each form of a sura is one
kept page for everyone. A kept `words` opens
Verses word by word. Its name and values are a compatibility surface. `mode`,
`open` and `ask` are URL state and wire values; so are the `open` entries (`verse:`, `root:`,
`sura:`, `document:`, `chat`, `bookmarks`, `history`) and the ids `with` lists (`arabic`,
`translit`, a translation's key).

Reads `quran_words` through three functions (`packages/db/supabase/migrations/20261011233000_baseline.sql`),
each granted to the browser roles by name:

- `quran_chapter_words(chapter, only_verse)`: one row per verse with parallel arrays, so the
  largest sura is 287 rows and never meets the API's 1,000 row cap; `only_verse` for one verse.
- `quran_root(root)`: the root's forms, most used first, with their usual spelling and gloss, and
  the root's meanings.
- `quran_root_verses(root, form, translation, skip, max_rows)`: the verses using the root, in
  book order, with the root's words in each.

Two roots in the data carry replacement characters in place of a letter (one word each, under
س و and ك ن), a fault from the source; they keep their Arabic in an address until the rows are
corrected.

## What it touches

The reader (`quran-reader.md`), the page sheet's second row and its nested sheet
(`page-sheet.md`), the dock's verse in view (`dock.md`), and the chat (`ai.md`), which a verse's
sheet opens with "Explain verse 2:255."

## Decisions

- 2026-12-21: Reading's Arabic in the apps takes the site's leading, 2.2 times its size
  (`Book.arabicLeading`, `bookArabic` on Android), where the role's own line drew its marks into the
  lines above and below. In one column the texts beside a paragraph stand `md` apart in the apps,
  so the Arabic stands clear of the translation over it.
- 2026-12-17: At the owner's request, a sura whose address names no mode arrives in the mode the
  reader last chose: the proxy reads the cookie and serves that form, where the page had painted
  in Verses and changed once it was in. The answer is that reader's alone (`private, no-store`).
- 2026-12-05: A verse card's About this verse is the info glyph after Share, out of the menu.
- 2026-12-11: Reading's typesetting after a review the owner approved: ragged on a phone, a word
  broken only with three letters each side, the paragraph under a subtitle flush, notes ragged,
  and a larger target for a verse's number. The documents keep their justified page on a phone.
- 2026-12-11: The apps carry the same typesetting. Android cannot hold the hyphen limit: Compose
  hands hyphenation to the system, which offers a switch and no minimum.
- 2026-12-12: Reading with texts beside it, on the site. Reading keeps its own set, apart from
  Verses' Show, so the Arabic that is on with every card does not turn every book into a parallel
  text. Word by word stays Verses' alone. `docs/Rules/tried-and-retired.md` retired a paragraph
  per section with its notes after it as a long web page; the plain book is still what Reading
  is with nothing beside it.
- 2026-12-13: The apps carry it, as the owner asked. In the apps Reading's Subtitles and
  Footnotes switches now act on the book too; before, Reading showed both whatever they said.
