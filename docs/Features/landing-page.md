# Landing page

The front door at `/`. Update this file in the same change that makes it stale.

## What it is

The way into the Quran, what WikiSubmission believes, and its apps. The app's devices lead.
The Final Testament comes next with SubmissionAI, followed by Communities, Music and the
Library. Then come What we believe, the scriptures' own words, and the app.

## Where it lives

| Path | Holds |
| --- | --- |
| `apps/web/app/page.tsx` | The page |
| `apps/web/components/devices.tsx` | The app's renders (`apps/web/components/renders/`) on the grids `apps/web/lib/devices.ts` sets: `SuiteDevices` for the hero, `PairDevices` for the app section |
| `apps/web/app/_landing/home-sections.tsx` | The Final Testament, SubmissionAI, Music and the Library's sections |
| `apps/web/components/shelf-choice.tsx` | The book's and the music's chips and the row they choose |
| `apps/web/app/_landing/recently-read.tsx`, `apps/web/app/_landing/pill-rail.tsx` | Recently read and the row of pills it sits in |
| `apps/web/app/_landing/music-choice.tsx` | The music row's Featured, New and Favorites chips |
| `apps/web/app/_landing/communities-globe.tsx`, `apps/web/app/_landing/communities-near.tsx` | The Communities section: read on the server, ordered and drawn in the browser |
| `apps/web/components/beliefs.tsx`, `apps/web/content/beliefs.ts` | What we believe and its tenets |
| `apps/web/components/scripture-passages.tsx`, `apps/web/content/scripture.ts` | The passages |
| `apps/web/content/quran.ts` | The book's short name (`BOOK_SHORT`) and the call to read it (`READ_BOOK`), which the not-found page shares |

## How it works

- **The hero** is centered over the meridians: the line, two calls (Read the Final Testament,
  and Our belief, which goes to `#beliefs-title` with a scroll offset that clears the navbar),
  and the devices beneath with the App Store badge. The Apps page's link card draws the same
  suite (`devicesPicture` in `apps/web/lib/meta/card.tsx`).
- **The Final Testament**: its name with a chevron (`NavLink`), the way to the Quran's front
  page; then the Chapters, Appendices and Explore chips (`ShelfChoice`), ending, while Chapters
  is chosen, on the suras' order (`SuraOrderButton`, a row's `control`), choosing what the row
  beneath holds: every sura, or the introduction and the appendices, each a poster
  (`CoverLink`); or the subjects, every kind mixed in one wall of three rows under View all, a
  shelf's name with its chevron leading to every subject as cards (`SubjectWall`), as the app's
  Explore sets it, each tile its tone alone (`plain`), with no geometry. The rows are drawn on the server, so every link is in the
  page, and the ones not chosen are hidden. Beneath, one row of pills that scrolls: the languages (`LanguagesButton`, "EN · FA", raising the languages sheet), first as on the Quran front and in the app; Bookmarks; Random (`RandomVerseButton`); then Recently read. The section closes, under SubmissionAI, on the Quran front's day row
  (`QuranHead` with `compact`), as the app's Explore sets its `TodayRow`: the same cards, as
  wide, standing at least 240 high rather than the front's 280 (`day-row-compact`). Last, Recent
  (`QuranRecent`), as search's panel and the Quran front hold it, nothing while History is empty.
- **Recently read**: History, the way to all of it, then the latest eight looks at the Quran,
  each thing once, each opening where the reader left it. Rows are named as History names them
  (`apps/web/components/history/visit-row.ts`) and chosen by `latestReadings` in
  `apps/web/components/history/facts.ts`. A Library work is left out. Nothing while History is
  empty or paused. History is read again as the page opens.
- **SubmissionAI**: its name, one line, the composer (`AskPrompt`) that raises the chat over the
  home page, and the day's questions (`getChatOpenings`) as one looping row of chips (`Bricks`), each
  starting a conversation. Shown only where the site has an AI service.
- **Communities**: the name with a chevron, the way to `/communities`; Physical and Online as
  the communities page's own switch where there are groups online; and a search button that
  opens the dock on the communities (`openCommunitiesSearch`). Physical lists every area by
  nearness (`byNearness` in `apps/web/lib/communities/near.ts`). The person's own area shows its
  places as a row of tiles, their community first; every other area starts folded
  (`FoldTitle`). Where nothing places them, every area opens. How a person is placed is in
  `docs/Features/communities.md`. A guest's city is kept in the browser (`useHere`), so for a
  guest the page first stands in the areas' own order and then moves. A read that fails leaves
  the heading. Under the last area, a footnote with Write to us (`COMMUNITIES_GROWING`), closing on View the
  full list with its arrow, the way to `/communities` (`COMMUNITIES_FULL_LIST`); the app's Explore
  says the same and opens Communities on its own stack.
  The town drawing sits behind the section's heading.
- **Music**: its name with a chevron, the way to Music, as the Library's is; then chips choose
  Featured, New (the newest dozen) or Favorites, each offered where it holds a track, over a row
  of artwork (`FeaturedShelf`) that plays in the site's player. The sound waves sit behind the
  heading. Nothing published, no section.
- **The Library**: every shelf but scripture's a row of its own under its name, the name the way
  to the shelf, each a row of the Library's cards (`components/library/work-card.tsx`,
  `submission-library.md`); eight works a row, read once a day under the Library's tag
  (`lib/library/front.ts`); then Open the Library. The shelves drawing sits behind the section's
  heading.
- **What we believe**: every tenet a block of its own (`Belief` in `components/beliefs.tsx`):
  its title, its sentence and what more is said of it, and its verse, beside an ink graphic
  (`more` and `graphic` in `content/beliefs.ts`), inverted in dark. They stay in the order
  given. On a desktop pictures alternate sides; on a phone each picture comes first. A belief
  without a picture keeps its place.
- **The passages**, titled "In the scriptures' own words": the original script, the translation
  and the reference, in one reading column parted by hairlines. A Quran passage links to its
  verse in the reader. Nothing cycles.
- **The app** is a `Feature`: the iPad and the iPhone in a hand beside the words and the App
  Store badge. The devices are the app's own renders, still pictures, light in both
  appearances. The hero's first is preloaded; the app section's load as they near the screen.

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

- 2026-12-10: At the owner's request, the Final Testament closes on Recent, as the app's Explore
  does, after the day's row.
