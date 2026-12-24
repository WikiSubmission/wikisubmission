# Landing page

The front door at `/`. Update this file in the same change that makes it stale.

## What it is

The way into the Quran, what WikiSubmission believes, and its apps. The app's devices lead.
Next come the Final Testament with SubmissionAI, Communities, Studio, Topics and the Library. Then what the site alone holds here: Music, What we believe, the
scriptures' own words, and the app.

## Where it lives

| Path | Holds |
| --- | --- |
| `apps/web/app/page.tsx` | The page |
| `apps/web/components/devices.tsx` | The app's renders (`apps/web/components/renders/`) on the grids `apps/web/lib/devices.ts` sets: `SuiteDevices` for the hero, `PairDevices` for the app section |
| `apps/web/app/_landing/home-sections.tsx` | The Final Testament, SubmissionAI, Studio, Topics, Music and the Library's sections |
| `apps/web/components/shelf-choice.tsx` | The book's chips and the row they choose |
| `apps/web/app/_landing/recently-read.tsx`, `apps/web/app/_landing/pill-rail.tsx` | Recently read and the row of pills it sits in |
| `apps/web/app/_landing/communities-globe.tsx`, `apps/web/app/_landing/communities-near.tsx` | The Communities section: read on the server, ordered and drawn in the browser |
| `apps/web/components/beliefs.tsx`, `apps/web/content/beliefs.ts` | What we believe and its tenets |
| `apps/web/components/scripture-passages.tsx`, `apps/web/content/scripture.ts` | The passages |
| `apps/web/content/quran.ts` | The book's short name (`BOOK_SHORT`) and the call to read it (`READ_BOOK`), which the not-found page shares |

## How it works

- **The hero** is centered over the meridians: the line, two calls (Read the Final Testament,
  and Our belief, which goes to `#beliefs-title` with a scroll offset that clears the navbar),
  and the devices beneath with the App Store and Google Play badges. The Apps page's link card draws the same
  suite (`devicesPicture` in `apps/web/lib/meta/card.tsx`).
- **The Final Testament**: its name with a chevron (`NavLink`), the way to the Quran's front
  page; then the Chapters, Appendices and Explore chips (`ShelfChoice`), ending, while Chapters
  is chosen, on the suras' order (`SuraOrderButton`, a row's `control`), choosing what the row
  beneath holds: every sura, each a row with its number over its painting (four rows), or the introduction and the appendices as quiet cards of their title and opening words beside a small painting (`DocumentShelf`);
  or Explore, with 48 random subjects in three rows of compact tiles.
  The grid button opens the full directory. The rows are drawn on the server, so every link is in the
  page, and the ones not chosen are hidden. Beneath, one row of pills that scrolls: the languages (`LanguagesButton`, "EN · FA", raising the languages sheet), first as on the Quran front and in the app; Bookmarks; Random (`RandomVerseButton`); then Recently read. The section closes, under SubmissionAI, on the Quran front's day row
  (`QuranHead`), the same height as on the Quran front page. Last, Recent
  (`QuranRecent`), a shelf of low cards as the app's Explore and the Quran front hold it, nothing while History is empty.
- **Recently read**: History, the way to all of it, then the latest eight looks at the Quran,
  each thing once, each opening where the reader left it. Rows are named as History names them
  (`apps/web/components/history/visit-row.ts`) and chosen by `latestReadings` in
  `apps/web/components/history/facts.ts`. A Library work is left out. Nothing while History is
  empty or paused. History is read again as the page opens.
- **SubmissionAI**: the way in as a card, the sparkle and Ask SubmissionAI on the meridians with
  a chevron at its end, as the app's Explore has it (`AskPrompt`, the app's `WayCard`); a press
  raises the chat over the home page. Beneath it, and the day's questions (`getChatOpenings`) as one looping row of chips (`Bricks`), each
  starting a conversation. Shown only where the site has an AI service.
- **Communities**: the name with a chevron, the way to `/communities`; Physical and Online as
  the communities page's own switch where there are groups online. Search stays on the
  directory page. Physical lists every area by
  nearness (`byNearness` in `apps/web/lib/communities/near.ts`). The person's own area shows its
  places as a row of tiles, their community first; every other area starts folded
  (`FoldTitle`). Where nothing places them, every area opens. How a person is placed is in
  `docs/Features/communities.md`. A guest's city is kept in the browser (`useHere`), so for a
  guest the page first stands in the areas' own order and then moves. A read that fails leaves
  the heading. The cards match the directory's size. Below the last area, a divider
  introduces three ± notes about the growing list, the listing standard and how to write to us,
  and the link to the full directory. Explore on both apps uses the same notes and keeps its wider cards for touch.
  The town drawing sits behind the section's heading.
- **Studio**, the site's alone, since neither app has it: its name, its line, and seven of the newest
  pictures cut to shapes ([Studio](studio.md)). It appears once Studio holds seven, and the grounds
  of the sections after it take their turn either way.
- **Topics**, as the apps' Explore holds it too, in the same place. The heading opens the directory. The first 48 subjects
  in directory order fill three rows of large cards that scroll together (`SubjectWall`). Each opens its own page.
  Shuffle beside the heading draws another 48 from the full directory and returns to the start
  of the shelf (`apps/web/app/_landing/home-topics.tsx`).
  On the web, Topics uses the larger cards from Scripture. The book's Explore chip and both native apps keep their compact cards. Both web shelves share the same read.
- **Music**: its name with a chevron, the way to Music, as the Library's is; then up to twelve
  featured tracks, or the newest tracks if none are featured. Each has artwork (`FeaturedShelf`) that plays in the site's player. The sound waves sit behind the
  heading. Nothing published, no section.
- **The Library**: every shelf but scripture's a row of its own under its name, the name the way
  to the shelf, each a row of the Library's cards (`components/library/work-card.tsx`,
  `submission-library.md`); eight works a row, read once a day under the Library's tag
  (`lib/library/front.ts`); then Open the Library. The shelves drawing sits behind the section's
  heading.
- **What we believe** shows the eight beliefs in order, two cards across or one on a phone.
  Each card leads with the belief under a title, one block of text in the light line (`Lede`)
  beside a small drawing, and at the card's foot a bordered button to the verse in the reader
  (Read verse 3:64). Nothing on the card folds. Ink drawings invert in dark mode.
- **The passages** open each row with the reference. The English translation and original
  sit side by side, stacked on phones. Quran references open the verse in the reader.
- **The app** pairs the iPad and iPhone picture with the App Store and Google Play badges and
  under them an Apps link to the Apps page, where the Discord bot stands.
  Both here and at the top, the Google Play badge opens the Android app's page.
  The pictures stay light in both appearances. The first hero image is preloaded at high
  priority. The closing images load as they approach the screen.

Shelf links are in the initial HTML. Each shelf sets up its arrows and scroll tracking
as it approaches the screen.

Sections use the large vertical padding. Headings sit close to their content and scale with the screen on phones.
Within a section the gaps follow the app's Explore (`ExploreHome`): in the book, the chips close
under the name and the pills close under the row, SubmissionAI a step (`lg`) under them, the day's
row close (`md`) under SubmissionAI and Recent a step under that; in Communities, the areas a step
under the switch; in the Library, the first shelf as far under the section's line as each shelf
stands under the one before (`lg`), a shelf's row `md` under its name.

The sections' grounds alternate band and page, the band first under the opening, counted over
the sections actually shown, so two never meet in one tone where SubmissionAI is left out
(`turn` in `apps/web/app/page.tsx`).

Copy that names what an account does says what is built today; reading position across devices
is not.

## What it stores

Nothing of its own. Recently read reads History (the account's, or the browser's for a guest),
and Favorites the music's favorites. The page is drawn ahead and kept five minutes (`revalidate`),
then drawn anew, the music, the Library and the subjects drawn at random with it; a Library save
refreshes it through the Library's tag. A failed read leaves its section out. The passages are data in
`content/scripture.ts` and the tenets in `content/beliefs.ts`. The book's suras and appendices
are read from the Quran package through the day-long cache.

## What it touches

The Quran reader, through verse links and the doors, and the Quran's cached data. History, saved
chats, music favorites, and the communities with their nearness
(`docs/Features/communities.md`). The navbar and the footer frame it like every page.

## Decisions

- 2026-12-23: At the owner's request, Studio has a section after Communities.
- 2026-12-18: At the owner's request, a belief card is one block of text, cut to the essentials:
  a sentence or two in the lede's style, with no second paragraph in another style beneath it.
- 2026-12-18: At the owner's request, a belief card no longer folds its explanation behind a
  footnote: the explanation shows under the summary and a bordered button goes to the verse.
- 2026-12-17: At the owner's request, the summaries under What we believe and the footer's sentence
  are set as every other line under a title is (`Lede`). They were the last in the body's styles.
- 2026-12-16: At the owner's request, the small subject tiles take a tile's own share of a
  phone (one and two thirds across) on the site and in both apps, where at a little over two
  across a name broke mid-word. From the medium width they are as they were.
- 2026-12-16: At the owner's request, Topics and the book's Explore stand in three rows on the
  site and in both apps, and a tile keeps its shape under a name on three lines, where a long
  name had stood its tile taller than its neighbors on a phone.
- 2026-12-16: At the owner's request, a section's title leads on a phone: `hero` there is
  `page-title` (40), where it had been `title` and read as the headings beneath it. The Final
  Testament stays on one line, taking a little less where the screen is narrow. Every card that
  opens something swells under the pointer and a press, as the filters do.
- 2026-12-15: At the owner's request, the page follows the app's Explore in order and in its
  gaps: the Library moved up before Music, which the app's Explore does not hold, and the book,
  Communities and the Library took the app's steps between their parts. The opening keeps the
  devices, the site's own.
- 2026-12-10: At the owner's request, the Final Testament closes on Recent, as the app's Explore
  does, after the day's row.
