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
| `apps/web/app/_landing/recently-read.tsx` | The History button beneath the shelf |
| `apps/web/app/_landing/communities-section.tsx`, `apps/web/app/_landing/communities-map.tsx` | The Communities section: read on the server, ordered and drawn in the browser |
| `apps/web/lib/communities/world.ts`, `apps/web/scripts/world-land.mjs` | The map's projection, and the script that draws its land once (`world-land.gen.ts`) |
| `apps/web/components/beliefs.tsx`, `apps/web/content/beliefs.ts` | What we believe and its tenets |
| `apps/web/components/scripture-passages.tsx`, `apps/web/content/scripture.ts` | The passages |
| `apps/web/content/quran.ts` | The book's short name (`BOOK_SHORT`) and the call to read it (`READ_BOOK`), which the not-found page shares |

## How it works

- **The hero** is centered over the meridians: the line, two calls (Read the Final Testament,
  and Our belief, which goes to `#beliefs-title` with a scroll offset that clears the navbar),
  and the devices beneath with the App Store and Google Play badges. The Apps page's link card draws the same
  suite (`devicesPicture` in `apps/web/lib/meta/card.tsx`).
- **The Final Testament** opens the Quran page from its heading. Chapters and Appendices
  switch between five rows of painted suras and the introduction and appendices. The order
  menu appears with Chapters. A single row of glass buttons under either shelf holds Languages,
  Bookmarks, Random and, when History has Quran readings and is active, History.
  The daily cards, Continue and Recent stay on the Quran page. Topics has its own section below.
- **SubmissionAI** opens the chat from one illustrated card below the shelf when configured.
  The native apps keep Explore, suggested questions, the day's cards and Recent for now.
- **Communities** opens the directory from its heading. The line beneath counts the published
  communities and their countries. The areas are a
  list beside a map of the world in dots, over the hero's meridians laid flat, and each community
  is a point of light on it in the accent, rimmed in the page's tone so near ones stay apart. Choose an area
  and its points brighten in a halo; its places appear by name beneath the map. Communities that
  share a vicinity go by its one name (Greater Los Angeles), in the names and on the map, with a
  line to each point. A dot and its name open the same sheet. Where dots are close together,
  the nearest one takes the click. The centered sheet keeps the location under the name and
  shows the directory picture and counts, followed by the description and next gathering
  when listed. The button opens the community page. An area or a vicinity with several
  communities lists the places with links to each and a button for the whole area or vicinity.
  Choosing an area also updates the names beneath the map.
  One name stands on the map with its cities and the gathering it holds next: the one pointed at or
  focused. While none is, the map wanders: it opens on the reader's own or the nearest, then every
  few seconds that name fades for one in another area, picked at random, or in the chosen area once
  one is chosen. Asked for less motion, it stays where it opened. The list opens on the reader's
  area and ends with a divider before the link to Online groups.
  Every area's names keep the same room, so nothing beneath moves. On a phone and a tablet the
  areas are a row that scrolls, and on a phone the name stands above the map. A place past the
  map's crop (the far south, the mid Pacific) goes by its name alone.
  The directory keeps its full layout and the apps keep their folding areas.
- **Studio** appears on the site alone. The banner reads WikiSubmission Studio, on two lines on a phone and on one from a tablet up, both words in the same font at the same weight, Studio in the secondary ink. The same
  icons as the Studio opening surround the name. Up to five pictures fill angled panels behind it; until all are in, the banner is the plain fill with its words in the page's inks.
  A line under the name says what Studio is for (`STUDIO_LINE`). The whole banner opens
  [Studio](studio.md). Beneath it are the newest works in a row that scrolls sideways, then Browse
  Studio and a glass button for each category that holds something. With no pictures, the next section takes its place.
- **Topics**, as the apps' Explore holds it too, in the same place. The heading opens the directory. The first 48 subjects
  in directory order fill three rows of large cards that scroll together (`SubjectWall`). Each opens its own page.
  Shuffle beside the heading draws another 48 from the full directory and returns to the start
  of the shelf (`apps/web/app/_landing/home-topics.tsx`).
  On the web, Topics uses the larger cards from Scripture. Both native apps keep their compact cards.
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

Sections use the large vertical padding except Communities, which uses medium. Headings sit close to their content and scale with the screen on phones.
The book keeps the controls close to the shelf and leaves a larger gap before SubmissionAI. In the Library, the first shelf as far under the section's line as each shelf
stands under the one before (`lg`), a shelf's row `md` under its name.

The sections' grounds alternate band and page, the band first under the opening, counted over
the sections actually shown, so two never meet in one tone where SubmissionAI is left out
(`turn` in `apps/web/app/page.tsx`).

Copy that names what an account does says what is built today; reading position across devices
is not.

## What it stores

Nothing of its own. The History button reads the account’s history or the browser’s for a guest. The page is drawn ahead and kept five minutes (`revalidate`),
then drawn anew, the music, the Library and the subjects drawn at random with it; a Library save
refreshes it through the Library's tag. A failed read leaves its section out. The passages are data in
`content/scripture.ts` and the tenets in `content/beliefs.ts`. The book's suras and appendices
are read from the Quran package through the day-long cache.

## What it touches

The Quran reader, through verse links and the doors, and the Quran's cached data. History, saved
chats, music favorites, and the communities with their nearness
(`docs/Features/communities.md`). The navbar and the footer frame it like every page.

## Decisions

- 2026-12-27. At the owner's request the Communities map is points of light in place of houses with a window. The houses were
  translucent, so near ones ran together, and their windows smeared at a phone's size. The land's dots fall as a halftone, every other row set in.
- 2026-12-27. At the owner's request the Studio banner loads as the plain fill. Its shade had shown alone as a gray glow.
- 2026-12-25. At the owner's request the Studio banner's name takes two lines on a phone. Held to one it was too small to lead.
- 2026-12-24. At the owner's request WikiSubmission on the Studio banner is in the same font and weight as Studio, no longer light. The serif and the sans's wide cut were tried and were not right.
- 2026-12-24: At the owner's request, the Communities map wanders between places while nobody points
  at it, since it looked stuck on the first, and Online groups is the last of the areas in place of a
  count in the line above.
- 2026-12-24: At the owner's request, the Studio section says what it is for and shows what is new.
  The banner alone was a card with no message.
- 2026-12-24: At the owner's request, Communities is a map of the world with a house for each
  community, named by vicinity. It replaced shelves of place cards, which the page already had
  enough of.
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
