# Quran reader

Reading the Quran on the web: the front page, the reader, search, the topics, and the introduction
and appendices. Update this file in the same change that makes it stale.

## What it is

The authorized English translation with the Arabic beside it, footnotes and subtitles attached
to their verses, in twelve translations. Search by word, phrase, verse key, or chapter. A sura
reads verse by verse or as prose, with every word and root open to study; see
`reading-modes.md`.
In Reading mode on wide web pages, the two columns share a first baseline. The taller line sets
the space below the subtitle so highlighted Arabic stays clear of it.

The 114 chapters fill three rows on Home and four on the Quran front page, ordered down each column,
each a list row: its painting with its number over the lower right, its name and its name as it
is said. On a phone a column takes a tile's share, the next column's names showing at the edge.
Pointing at a row gives it a soft fill. On Home, the Chapters and Appendices chips carry
a book and a page. The Quran page gives each shelf its own heading.

The introduction and the appendices are wide, quiet cards in two rows, read down each column in
turn, the introduction over appendix 1, then 2 over 3, as the suras' columns read
(`DocumentShelf`): on the card's surface, a small upright thumb of
the painting, 52 wide, with the appendix's number on it as a sura's row carries its own (`Thumb`),
then the title, whole, and the opening words (`preview`, read with `getDocuments`) in the third
ink, two columns to a wide screen. On the site the two share three lines, so a title on two leaves
the words one, and a row's cards stand at one height with no empty line at the foot. The apps keep
room for two lines of each. The introduction has no number, and with no stored preview it opens on its first
paragraph.

A thumb is the plain fill until its painting has loaded: no number and no shade stand on the
empty square, and they come in with the painting (`CoverImage` marks it, `.artwork-edge`). A thumb
asks for its one size and its double, so each row carries two addresses, not the fifteen a
painting that fills a fluid box lists.

The iOS and Android apps' Quran tab and Explore set both shelves the same way: the chapters
four to a column with the number on the painting, each row padded to its own height and the
shelf adding none, so they stand as close as the site's; the documents as the same cards in two
rows (`DocumentCard`), the introduction opening on its first paragraph. An iPad pointer lights a row,
as the site's hover does. The full directories and the apps' sheets and search keep the number
beside the painting.

## Where it lives

Routes, all under `apps/web/app/quran/`:

| Route | Holds |
| --- | --- |
| `/quran` | The front page, the base every other route is pushed over. |
| `/quran/[chapter]` | A sura (`?verse=` lands on a verse). The old site's `/quran/2/255` is answered by `app/quran/[chapter]/[verse]/route.ts`. |
| `/quran/chapters` | Every sura as a row with a small square of its painting, found by number or either name (`chapters/sura-grid.tsx`). `?view=list`, which the front page's list glyph asks, reads the same. |
| `/quran/search` | Results (`?q=`, `&c=`, `&n=`); see `search.md`. |
| `/quran/introduction`, `/quran/appendices/[number]` | A document (`?block=` lands on a block). |
| `/quran/appendices` | The introduction and every appendix as a row with a small square of its painting (`appendix-grid.tsx`). |
| `/topics`, `/topics/<slug>` | The Library's topics as a directory, and one topic, theme or figure: pages of the site's own, outside the reader. `/quran/topics` and what is under it redirect there for good. |
| `/quran/figures/[id]` | A document's picture, by the hash of its bytes. |
| `/quran/daily`, `/quran/bookmarks`, `/quran/history` | Pages of the Quran with their own documents (`daily-reading.md`, `bookmarks.md`, `history.md`). |

The chat is a sheet over any of them (`?open=chat`) and a page of its own, `/chat`. `/search` is
the site's results page: a verse key or sura number goes on to the reader, and anything else is
answered there (`search.md`).

The code:

- Domain: `packages/quran` (typed reads, verse keys, translations, sentinel stripping).
- Web data layer: `apps/web/lib/quran/index.ts` (one client, a day of cache per query, per-request
  dedupe); `apps/web/lib/quran/topics.ts` reads the topics.
- Primitives: `PageSheet`, `Dock`, `Verse`, `WordRow` and `BookFlow` from `@ws/reader`; the rest
  from `@ws/ui`. `page-sheet.md`, `dock.md` and `geometry.md` describe them.
- The frame, in `apps/web/app/quran/`: `layout.tsx` fetches and draws the front page
  (`_explore/explore.tsx`) and holds `_shell/reader-shell.tsx`, which keeps the base, the sheet
  and the dock across every navigation. `_shell/frame.tsx` is the wrapper every route renders: it
  registers the page's place and hands the dock the sura and appendix lists. `_shell/dock.tsx` is
  the reader's dock. `_document/document-view.tsx` is the introduction and appendix pages.
- The sheets raised over a page: `apps/web/components/reader-sheets/`, drawn through one
  registry, `sheet-content.tsx`, which the frame and the site's citations
  (`components/site-verse-sheets.tsx`) both render. `ai-markup.ts` reads an AI answer's text and
  `ai-text.tsx` draws it; `verse-parts.tsx` holds what a verse offers on a card and in its sheet.
- What a sura's page and its sheet share: `apps/web/components/reader/` (`sura-body.tsx`,
  `sura-row.tsx`, `sura-menu.tsx`, `sheet-menu.tsx`, `settings-sheet.tsx`, `hold-place.tsx`,
  `verse-in-view.ts`, `scroll-to.tsx`).
- What is not a component: `apps/web/lib/reader/`. `work.ts` is the `Work` the frame reads,
  `params.ts` every parameter a reader URL carries, `href.ts` the Quran's URLs with the `Place`
  type and the `ReaderState`, `links.ts` the one rule every link follows, `suggestions.ts` a
  query read into suggestions, `overlay.ts` the sheets over the page, `tabs.ts` the kept tabs,
  `places.ts` what the sheet's bar says for a place, `find.ts` a link that asks for a set's
  field.
- Copy: `apps/web/content/` (`search.ts` the example queries, `assistant.ts` the chat's openings,
  `fallback-suggestions.ts` the questions until the worker has run).

Nothing in `components/`, `lib/` or `content/` imports from `app/`; `scripts/lint-design.mjs`
fails on one that does.

The apps: the iOS reader is `apps/ios/WikiSubmission/Features/Quran/` (`docs/Features/ios-app.md`).
The Android reader is `ReaderScreen.kt` with `VerseViews.kt` and `VerseSheet.kt`: a sura's verses
in English with the Arabic, subtitles, footnotes and the Basmalah, a verse's sheet with Copy,
Share and Bookmark, and the sura before and after at the foot. It has no languages, settings,
Reading mode, words, search or SubmissionAI yet (`docs/Features/android-app.md`).

## How it works

### The frame

- The front page is the base: the layout draws it, so it never leaves. Every other route renders
  in one page sheet over it (`page-sheet.md`), which the Quran presents as a page pushed under
  the navbar (`presentation: "page"` on the work; `"sheet"` raises it as a sheet again). It is
  open whenever the address is not `/quran`: a shared link opens straight into it, the back
  button leaves it, forward brings it back, and a refresh keeps it. The front page keeps its
  scroll position underneath.
- The scripture bar stays above every pushed page, as on the front page: its "The Final
  Testament" leads back to the front page there, the page left kept as a tab, and History and
  Bookmarks rise over the page. The pushed page's own bar stands beneath it: Back, the page's name, its menu and controls, and its own row beneath. Back
  goes where the reader came from when that is another page of the work, and is named for it
  ("Back to Suras" on a sura opened from the grid); otherwise it goes to the front page ("Back
  to Quran"). The browser's own list of entries says which (`lib/history-entries.ts`, the
  Navigation API), so the frame keeps no trail: entries of the open page in another state (a
  sheet raised over it, a verse landed on) are stepped over, and Back moves through history as
  the browser's button would, never adding an entry where one already stands. A browser without
  the API goes to the front page. A page's name is known once it has been seen on this visit;
  before that the control says Back.
- A page that takes another's place comes in from its side (`lib/reader/way.ts`): a later sura
  or appendix from the trailing side and an earlier one from the leading, whichever way it was
  reached; otherwise by whether the reader went back or on. A page gone back or forward to is
  found where it was left, for this visit.
- The sheets raised over a page (a verse, a root, the chat, Bookmarks, History) are sheets
  still, and the page steps back beneath them.
- No reader route has content of its own in the page, so the frame resets the scroll itself when
  the reader is entered from elsewhere on the site, and leaves back, forward and a refresh to the
  browser's restoration.
- Opening from the front page raises the sheet on the click, before the page has arrived, with
  the tracing star at its center; each route's `loading.tsx` shows the same star while it
  streams, and a navigation inside the sheet fades the page under it.
- Any link to the reader, in the base or the sheet, plain anchors included, is taken over and
  followed in the sheet with the reader's languages added. `reading-modes.md` has the rule.
- The sheet's bar names the page ("Sura 2" over "The Heifer"; a document's title over "Appendix 8
  of 38"). Its menu (`components/reader/sheet-menu.tsx`, a page registering its rows with
  `useSheetMenu`) holds Bookmark, Ask, Book and Share for a sura; Share uses the system share
  sheet, or copies the link and says so in a toast where a browser has none. Book opens the
  whole Quran as a PDF in the edition that matches the reader's translation and its Arabic,
  which the row names (`quran-data.md`, The PDF editions).
- Leaving a page for the front page with the bar's Back keeps it as a tab (`lib/reader/tabs.ts`);
  the browser's back button does not, and each row's x closes that tab. Raised as a sheet instead,
  the chevron (Minimize), Escape, the scrim and a pull keep it, and the x (Close) lets it go. A tab is the page's address, without the `verse` or `block` that
  landed on it or a chat's first message, and its scroll. Two tabs never hold one page
  (languages aside), a tab followed elsewhere in the sheet is the same tab, and past twelve the
  oldest goes. The dock's tabs button opens a centered list (`dock.md`) on wider screens only.
- The frame reads a work, not the Quran. `Work` in `lib/reader/work.ts` holds what the shell, the
  dock, the link rule and the sheets' names ask of a scripture: its name and front page (`base`),
  how a path reads as a route and a state as an address (`routeOf`, `readerHref`, `verseHref`),
  the sheets it raises (`overlays`), what its parts are called (`labels`), a verse's element id
  (`anchor`), its storage prefix and its footnotes' links (`noteLinks`). `quranWork` wraps
  `href.ts`, and every value in it is a wire value. A server layout cannot hand a client
  functions, so the layout names its work (`work="quran"`) and the shell reads it from `WORKS`.
  A second scripture is a second descriptor with its own routes and layout.
- The front page, a sura, the introduction and each appendix are rendered once and kept in Next's
  cache, for five minutes (the suggestions' time) or until the `quran` tag is revalidated
  (`prod:revalidate`, the dashboard), and answer with `s-maxage`, so the edge may keep them too.
  None of them reads the request. The proxy (`apps/web/proxy.ts`, `lib/reader/page-cache.ts`) sends
  an address on to one form of its page, and the address in the browser stays as it was. A bare
  address, or one whose query only the browser reads (the sheets other than a sura's own verse
  sheet, `ask`), is the page itself, so a link to a root's sheet previews as its sura. One
  translation, and for a sura one layout the mode writes (`mode=reading`, `mode=verses`, `words=1`)
  beside it, is a kept form under `~` (`/quran/2?t=french` renders as `/quran/2/~/<key>`). The kept
  set is closed: 12 translations, times 4 layouts for a sura, at most 5,952 pages in all (about 5 GB
  on disk when every one is kept, 0.86 MB a page at least and 2.1 MB for sura 2), and Next's file
  cache never drops one. Anything else the server reads (more translations, the display switches, a
  verse to land on, a sura's verse sheet, a document's `block`) is the live form, `~live`, rendered
  per request from the address as before and never kept. So is a path the sura or appendix route
  answers that is no kept page (`/quran/god`, `/quran/002`, `/quran/115`), whose redirect or 404 the
  route would otherwise keep under its segment, so a made-up address adds nothing to the cache. The
  proxy's matcher leaves out nothing under `/quran` but a figure's own address, so this holds for
  a made-up path that ends as an image or a text file does too. A
  kept or live form asked for by its own path is a 404. A response that refreshes a signed-in
  reader's session is `private, no-store`, whatever page it carries. So is a sura served in the
  mode the reader last chose: the proxy reads that choice for an address that names no mode and
  sends it on to the form in that mode, the same forms as the address that names it
  (`reading-modes.md`). The reader's own day is read in the browser once the page is in (the front
  page below), so a reader whose day differs from the server's sees the page change just after it
  paints. Search, the grids, topics, bookmarks, history and the Daily reading still render per
  request. A sheet raised over a page reads in the browser, kept for the tab (`lib/use-async.ts`).
- The built server listens on 0.0.0.0 in the image and on `localhost` in local runs (`scripts/smoke.sh`,
  `.claude/launch.json`). Next keeps the proxy's rewrites on the server only when their origin is
  the one built from the listening host, and its adapter writes a loopback address as
  `localhost`, so a server bound to 127.0.0.1 or ::1 would proxy every Quran rewrite back to
  itself. The proxy refuses at once on such a server and names `HOSTNAME`.
- A CDN rule keyed on the address alone must leave `_rsc` addresses out, or key on the `RSC`
  header: Next answers a navigation's payload only where the query has `_rsc`, but an `_rsc`
  address asked for without the header answers the page's HTML, also with `s-maxage`.

### The address

- Every parameter is a row of `PARAMS` in `lib/reader/params.ts`: how its text is read, how a
  value is written back, the longest text read, and its class. Settings (`t`, `also`, `arabic`,
  `translit`, `subtitles`, `notes`, `words`, `original`, `mode`) ride on every reader link; page
  parameters (`q`, `c`, `n`) name the page beside its path; landing marks (`verse`, `block`,
  `ask`) say where a link lands and are not part of which page it is; `open` lists the sheets
  over the page. Tabs, the frame's test for one page, and every URL the reader writes are derived
  from the classes, and `pnpm test` covers the table.
- Languages are URL state; no account setting holds them. `?t=` is the primary language: the
  reference for subtitles, footnotes and sura names. `?also=a,b` appends further languages, which
  add only the verse text beneath the primary, in that order. English alone stays a bare URL so
  the cached pages match. The Arabic is on unless `arabic=0`; `translit=1` sets the
  transliteration beneath it.
- Every Quran page reads its URL through `quranQuery`: a repeated parameter counts once, a query
  is cut at 200 characters and 12 words (a reference list is kept whole up to 20 parts), rows per
  result segment (`n`) at 500, the chat's first message at 1,000, and a translation must be one
  of ours by its own name. Malformed input reads as its nearest sensible value and never as a
  server error; `scripts/smoke.sh` asks the built site the awkward URLs.
- A verse link is `/quran/2?verse=255`. On arrival the reader waits for fonts to settle, then
  scrolls (instantly under Reduce Motion) so the verse sits beneath the navbar, and marks it
  live. Every verse carries its key as an element id, so `#2:255` links land too. A `verse` the
  sura lacks redirects to the sura's address without it, the rest of the query kept
  (`lib/old-site/quran-query.ts` does the same for the old site's paths). Both apps check numbered verses against their offline sura lengths.
  A missing verse opens the sura. An invalid verse sheet leaves the underlying link intact.
  Web, iOS and Android test the same reader links in `packages/site/src/app-links.json`.
  A valid verse sheet opens over the page on the web and takes the apps to the verse.
- An address that names nothing (`app/quran/not-found.tsx`) registers a place as a page does, so
  the sheet keeps its bar and the dock. The server answers with an empty 404
  document that the client draws into: the layouts turn it away above the loading state so the
  status can be a 404.

### Languages and settings

A sura's second row holds its modes at the leading end and its language and Show together at the
trailing end; from the narrow breakpoint up, where there is room, the modes stand at the row's
center instead (`components/reader/sura-row.tsx`, `reading-modes.md`). The languages sheet (`components/reader/settings-sheet.tsx`, opened through
`lib/reader/settings.ts`) keeps the sections of the app's reader menu, each choice applying at
once as one navigation that keeps the place on the page: Translations, the one read (a list of
the twelve, its one choice checked) and More translations (a list to add and remove, each row
ending on the selection mark, a ring that fills once chosen, so it reads as several choices: the
site's `SelectionMark` through Option's `multiple`, the app's `SelectionMark`); With each verse,
Arabic, Word by word, Transliteration, Subtitles and Footnotes as switches; then a Preview, 2:20 (which carries a
subtitle and a footnote) drawn as the reader's card in the settings chosen
(`components/reader/languages-preview.tsx`), as the app's sheet shows it. On the site the
translations are rows by their place: Primary, then Second, Third and on for each read with it,
and a last row that adds the next (Add second language), so the set grows a language at a time
and no list is laid out until its row is opened. A row opens one list with one choice, and None
on a row already filled to give the place up; choosing the primary closes the sheet, any other
choice leads back to the rows. A sura's language button raises the sheet on these rows alone,
with a line under them naming every language offered. The button says how its sura is laid out,
so in Reading the primary's list leads with the original Arabic and the others join the set
beside each paragraph, on a page and in a sheet alike; read in the original, only Primary is
shown. The sheet stands at one height through its screens. Show's menu still lists More
translations to add and remove, and the apps keep Translation and More translations.
In the reader the dock applies them; over any other page the site's sheets do
(`components/site-verse-sheets.tsx`), so a sura raised over the home page reads in the languages
chosen there too. The recitation's choices are the player's own (`quran-data.md`).

### Verses, footnotes and glances

- Footnotes and subtitles join on chapter and verse number. The `±` mark in verse text renders as
  a raised asterisk where the footnote attaches; the footnote is led by the asterisk and its key.
  A footnote row is stored under one verse; a note on several verses names them in its English
  head (`±45:6-7`, `±11:40 & 44`). A whole sura shows each note once, under the verse it is
  stored with; a verse or part of a sura read without that verse (`getVerses`) shows it under the
  first verse it reaches that carries a mark (`toVerses` in `packages/quran`).
- A verse with its words holds a `GlossScope` (`packages/reader/src/gloss.tsx`): its `WordRow`
  opens a glance after 32 ms under the pointer. Moving to a neighboring word updates the open
  glance without replaying its entrance or rebuilding the row of words. The row reports the word whose glance is open, and its text marks that word's gloss (`glossTerms`:
  without its bracketed helpers, its punctuation or a joining word before it, three letters or
  more), so hovering "to God" in 1:2 marks "to GOD". Only a gloss found as written is marked. A
  root's sheet marks its glosses the same way (`root-study.tsx`), as does the app.
- Copy on a verse's card and in its sheet shows a check for a moment, or an x in the danger ink
  where the browser refuses the clipboard.
- A sheet that fails to read says so in a line with Try again, which reads afresh. A verse past
  its sura's end, and an appendix the database does not have, say there is none and are never
  asked for.

### The dock and search

The dock (`dock.md`) sits at the foot of the viewport above the sheet.

- Closed, the capsule says where the reader is: "Search the Quran" on the front page; the sura's
  name over its transliterated name, with "Sura 2" in the selector above led by a ring of how far
  through the verse in view is; on a results page the query, over its count when narrowed to a
  sura; the set's name over "5 passages"; a document's title over "Appendix 8 of 38". The verse
  in view is the last one whose top has passed a third of the way down the viewport, found by
  halving the list on any scroll, the sheet's included.
- The sheet's bar names the sura as the app's reader does (`SheetTitlePicker` from `@ws/reader`,
  set by `sura-nav.tsx`): "Sura 2" with a chevron, and beneath it the name and the verse reached
  ("The Heifer · 40/286") with a ring of how far through the sura the reader is after them. A
  press opens the suras in a menu hung beneath it (`_explore/chapter-list.tsx`): the eight read
  lately as a compact row of chips under the field, then the whole book, opened
  on the open sura's row. A
  document's bar does the same ("Appendix 8", "The Myth of Intercession · 25%", the run of
  documents beneath it). Neither keeps steps above the dock: a sura and a document end in steps
  to the one before and the one after (`FootSteps` from `@ws/reader`; the app's `SuraSteps` and
  `DocumentSteps`), "Sura 77" or "Previous" small above the name, each in the floating glass.
- The capsule, `/`, the navbar's search glyph, and Cmd or Ctrl K open it; the dock claims site
  search while it is on screen (`claimSearch` in `lib/search/open.ts`). With nothing typed the
  panel offers example queries. As a query is typed it offers what the words could mean as chips
  (`suggestionsFor` in `lib/reader/suggestions.ts`, which site search shares): the search in the
  chosen scope first, Ask SubmissionAI when the words read as a
  question, then what the words name (a sura, a verse, an appendix, the introduction). The arrow
  keys move the mark and Enter takes it. The reader's dock searches Scripture unless the reader
  widens the scope, and any other scope goes to the site's results page (`search.md`).
- An index query is also a place: "1:3" shows the verse above the text matches, "1:3-5" the
  range, "16" Sura 16 as a row.
- A query that is a list of references ("2:3, 8:4-5, 9:21") or a single range is a set of
  passages: one group per reference under a folding heading, the verses as in the book, and a
  Continue button into the sura at that verse. The passages read in context as results do
  (`data-in-context`): Continue and a verse's number raise the sura's sheet over the set. No text
  search runs for a passages query.
- Results load at `/quran/search?q=` (`&c=` narrows to a sura) inside the same shell. `search.md`
  says how they are ranked, filtered and drawn. A search is read afresh, deduped within a
  request, since a cache keyed by free text grows without end.
- While a navigation the dock started is in flight, the content fades and the dock's glyph turns
  into the tracing star.

### The front page

The page has no page header. A second row of the navbar (`_explore/scripture-bar.tsx`, drawn by
the layout as the frame's own bar) names
Scripture and the open work, with the History and Bookmarks glyphs at its trailing end. Then, in
order (`_explore/explore.tsx`):

1. A short band (`hero.tsx`): the work's name over the `flourish` backdrop (`backdrops.md`).
2. The head (`head.tsx`), a shelf that swipes: the Daily reading's card (`daily-card.tsx`,
   `daily-reading.md`); the day's verse (`day-verse.tsx`) with Another verse, which draws one
   from the whole book in its place (`/api/verse`). The page is rendered on UTC's day; where the
   reader's own calendar is on another, that day's card is read from `/api/verse?day=` once the
   page is in and takes the rendered one's place. And Continue (`continue-tile.tsx`), the
   latest of the Quran in the reader's history (`history.md`). Before history is known, and with
   none, Continue shows the place the browser keeps (`ws.quran.lastVerse`, written by
   `useVerseInView` as the reader scrolls); before anything is read, Begin and the first sura.
3. The languages first (`LanguagesButton`: each by its two letters, the one read first, "EN ·
   FA", raising the languages sheet), then Bookmarks and Random verse (`RandomVerseButton`: any
   verse of the book, each as likely, chosen in the browser after the page loads), in the app's
   order, in glass, in a row that scrolls sideways where the three outgrow a phone (`Rail`), each label
   whole; the app's row does the same.
4. Chapters, Appendices and Explore, each a heading over a shelf that scrolls sideways. The
   heading's title opens the whole set in its sheet; a list glyph at its trailing end
   (`data-find`) opens the same set as a list with its field taking the caret
   (`lib/reader/find.ts`). After the Chapters' list glyph, at the very trailing end, a menu sets
   the suras in Standard or Revelation order (`components/reader/sura-order.tsx`), kept in the
   browser under `ws.quran.order`; the home page's Chapters row follows it, as the app's Quran
   tab, Explore and the suras' sheet share theirs. Explore's subjects are the Library's topics, themes and figures
   together, with no distinction made (`SubjectWall` in `components/book-shelves.tsx`): four dozen
   at random on every visit, in three rows, each title at the heading's size on a phone too. Home
   has a separate Topics section. The apps keep their smaller tiles (`landing-page.md`). Under the Chapters' shelf stands Recent (`components/recent-row.tsx`), every
   kind of history with the latest chats, as a shelf of the app's low cards (`history.md`).
5. Ask SubmissionAI, where the site has an AI service: the composer, New chat, then the day's
   questions as tiles that start the chat (`suggestions.md`).

### Topics

`/topics` and `/topics/<slug>` are ordinary pages of the site, under its header and globe, and
not sheets of the reader; a verse cited or held there opens in a sheet over the page. Playing
a verse and choosing several to copy are the reader's, so neither is offered there. `/quran/topics`, where they were, redirects for good, and the apps still claim and share
that address, since a shipped build knows no other.

The directory (`topics/(index)/topic-directory.tsx`) is every topic, every kind together, across
the page's width: Explore's tiles, or with `?view=list` a list of how many statements readers may
see under each and how many works are filed there. They stand by statements, by name or by works
(`?sort=`), found by name. Every topic is in hand, so finding and ordering take them all in, and
three dozen are drawn at a time as the reader scrolls.

A topic's page is one page for a Library topic, a theme and a figure, read whole by one database
function the app shares (`library_topic`). The header holds the way back to every topic, the name,
and the account's first paragraph, or the entry's where there is no account; the Overview goes on
from there and does not repeat it. Its parts are tabs beneath (`topics/[slug]/topic-tabs.tsx`),
each with how much it holds, each only where it holds something, each an address (`?view=`):

The tabs, and the directory's orders and views, stand in one row with a search at its trailing
end, which finds a topic by name, and that row pins beneath the navbar as the page scrolls
(`components/pinned-bar.tsx`): the glass comes in behind it and the name opens at its leading side,
on a topic's page as one link with the way back, the tabs moving to the center. It is one row
throughout, never a second bar in its place. On a phone the name and the counts give way; on a
topic's page the search is the button that opens the site's search panel on topics
(`components/page-search.tsx`), and in the directory, whose work is finding, it
stands open at the head of the row (`finds`), the orders a menu and the views one button after it. A choice made while it is pinned opens at the head of what it
changed. Words that name no topic are offered to SubmissionAI as a question (`askTopic` in
`lib/search/questions.ts`), set in the chat for the reader to send.

- Overview: the topic's account, or its entry (`ai_topic_entries`) where it has none yet, then
  the way into SubmissionAI (`AskPrompt`). A verse the account cites on a line of its own
  stands there as its card, with the words the account points at marked, as in a chat's answer
  (`AiText` with `cards`); the list of passages that once closed the part is gone, since the
  verses are read where the account speaks of them. `ai.md` says how the account is written.
  The page reads those verses as it is built (`getCardVerses`, from the cached suras) and hands
  them to the cards, so each is sent with its words and nothing fills in after; a chat's cards
  still read their own. The apps set the Overview the same way: iOS reads the account's verses
  before the page stands, and Android holds what follows a card until the card has its words. A build of the app from before this shows a card's
  line as a line of text, `(2:255) "the words"`, and still closes the part with the passages.
- Library: the statements its works make on it (`topics/[slug]/positions.tsx`), a card for each
  work, each statement with its quotes as numbered notes and where it is in the work. A moment
  is written as a time ("33m 51s"), never "33:51", which reads as a verse. Fifty a page, stepped
  from the strip above the dock (`components/library/dock-pages.tsx`, `?page=`). The part opens on
  one line set as the communities' notice is, small in the second ink: the statements are
  SubmissionAI's and not the works' own words, and the reader verifies for themselves, with the
  verse that asks it linked (17:36; `AI_CAVEAT` in `content/assistant.ts`). The Overview and Works do not carry it.
- Works: every work filed under it (`topics/[slug]/works.tsx`), each a card as a search result is:
  its title, and one line on what it has to do with the topic, with no author or date. That line
  (`about`, which `library_topic` writes) is the first sentence of the work's description that
  names the topic, else the first statement the work makes on it, else its description's opening
  sentence. The works that are most about the topic lead: by how strongly the title, then the
  description, names it, then by how many statements it makes, then by title. Fifty a page, as in
  Library.

Library and Works narrow by kind of work with chips (`?of=`), which stand `sm` above the cards they
narrow and a `lg` step below the tabs. No topic, theme or figure carries a picture.

The apps show the same two parts from the same read, the line at the head of Library included. They
set the works as the Library's rows, narrow by kind from the bar's menu, and draw either part as one
scroll, so they have neither chips nor pages.

### The introduction and appendices

They open in the reader as one run: the introduction leads into Appendix 1, and Appendix 1 leads
back to it. The sheet's menu offers the PDF, Bookmark (an appendix) and Overview (`DocumentMenu`).
The sheet's bar (`_document/document-nav.tsx`) shows the open document's place and opens a list
of the whole run; the steps to the neighbors stand at the document's foot (`FootSteps`).

The text (`components/document-body.tsx`) is the book's own, read from `quran_document_blocks`,
in one vocabulary for every document, set in one column of the reading measure:

- The document opens on its name, one centered line: "Appendix 8" in the primary ink and its
  title in the secondary; "Introduction" alone.
- Headings are centered, in two levels: a section in the `heading` role, a subsection a `label`
  in the primary ink.
- Prose is plain: the `verse` role (the interface's face at the reading size), left aligned and
  unhyphenated, with lining figures, each paragraph a step from the last, no drop initial and no
  small caps. A citation that closes a paragraph sits beneath it on the trailing side.
- A display line is set apart and centered; one of the book's long constructed numbers takes
  lining tabular figures and wraps anywhere.
- An extract (scripture, an epigraph) is inset from both sides with no rule. Boxed matter sits
  between two hairline rules, with no card.
- A table is ruled as print rules one: a rule above and below, a heavier one under the column
  names, hairlines between rows, lining tabular figures. No card behind it.
- Appendix 23's long two-column table stands in runs: plain tables of 19 rows each, the column
  names over every one, two side by side on a phone and three on a wide measure. The data stays
  one plain table so search and the AI read it as one.
- Numbered items hang their number; an item with a short value sets it at the end of a dotted
  leader, and a value too long for a leader runs on as text.
- Figures are centered and turn light-on-dark in dark mode; they come from `/quran/figures/<id>`,
  cached for good. Arabic the book printed as pictures is text, in the Arabic face
  (`ArabicInline`).

### SubmissionAI in the reader

- Ask in a sura's menu raises the chat about the sura, as Ask on a verse does about a verse:
  "Ask about Sura 2" over the questions to ask of it, and its first question sent naming it
  ("About sura 2: ...", `beginSuraChat`), so the model reads the sura with its tools. The
  introduction and each appendix carry their overview, written ahead (`ai.md`), as Overview. A verse's sheet ends with Related verses, each a compact verse card (`compact` on
  `StudyVerse`, both platforms): its key and the reader's translation alone, with no Arabic,
  other languages or footnotes, to compare with the verse above, and a tap on it opens that
  verse's own sheet for the rest. Then its Topics as chips that search for them. Both are set as
  a community page's sections are: each under a hairline, its title folding it under the accent
  chevron (`Disclosure` with a heading on the site, `FoldTitle` in the apps), open until folded.
  A page or a verse without a note
  shows none of this.
- An AI answer links every verse it names that exists (`components/reader-sheets/ai-markup.ts`,
  tested beside it): a citation as the service counts one (a parenthesis of keys, "(2:255)",
  "(4:29, 17:33)", or a key in square brackets), which is also listed under Verses; a key in a
  sentence ("5:91 says"), which is linked but not listed; and an appendix by its number. A Bible
  reference ("John 14:16", and the references that run on from one), a recording's time ("at
  12:34"), a time of day or a ratio stays text. A prophet's name before a parenthesis stays the
  Quran's ("John (19:7)").
- A Library work's text is weighed as a whole first (`scriptureOf`, the app's
  `AiText.scripture(of:)`): a passage that writes more of its keys as the Bible's than as the
  Quran's links only the keys it writes as the Quran's, in brackets or after the Quran's name. An
  answer is never weighed so.
- A `#` line is a heading, item lines are a list, and numbered items are an ordered list.
- A site with no AI service (`aiConfigured` in `lib/ai/index.ts` false) shows none of the
  reader's ways into it: no Ask, no overview, no scope menu or Ask SubmissionAI in the dock, no
  Ask row on the front page. A figure's or theme's page asks for no account, though one already
  stored still shows.

### Errors

The reader catches errors inside the sheet and reports them to Sentry. Like the rest of the
site, it reloads the current address once if a code file fails to load, or if the tab has mixed
the code of two releases, as can happen in a tab left open across one. A client error during a move to
a new public page can also reload once. The tab allows one automatic reload in 30 seconds
and skips it if session storage is blocked. Try again always reloads the full address.

## What it stores

- The kept tabs, in session storage under `ws.quran.tabs` (the work's storage prefix, then
  `tabs`), for this browser tab only.
- `ws.quran.lastVerse` in the browser, the verse last in view.

It writes nothing to the database. The book's route reads `quran_editions`. It reads `quran_chapters`, `quran_verses`, `quran_footnotes`,
`quran_subtitles`, `quran_documents`, `quran_document_blocks`, `quran_document_figures`,
`quran_overviews`, `quran_verse_notes`, `quran_days` (the day's verse), `quran_suggestions` (the
questions; `suggestions.md` says how the worker fills them, and
`content/fallback-suggestions.ts` stands in until it has) and, for the words, `quran_words`
through its functions (`reading-modes.md`). Translation columns: english, turkish, french,
german, spanish, bahasa, swedish, russian, persian, urdu, bengali, tamil.

## What it touches

The landing page reads verses through the same layer. The dock, the page sheet, the AI (the
overview, the accounts, the chat) and site search are its own parts, each with a document.

## Decisions

- 2026-12-27: At the owner's request, a sura's language button raises the languages as rows
  rather than the list of translations: Primary, each language read with it by its place, and
  Add second language (then third, and on), in place of a More translations row, which read as
  neither the primary nor an addition. The sheet keeps one height, since it jumped between two
  rows and a list, and a line under the rows names every language offered. The Languages sheet
  shares the rows. Show's menu and the apps still say More translations.
- 2026-12-27: At the owner's request, Persian and Urdu are set in Amiri on the site and in both
  apps, in place of the system's Naskh, which looked nothing like the Arabic beside it. Amiri Quran
  itself could not carry them: it lacks letters both need. The printed book keeps its own faces.
- 2026-12-24: The proxy's matcher left out every path ending in an image, `txt` or `xml`
  extension, so a made-up one under `/quran` (`/quran/appendices/x.png`, `/quran/2/~/x.txt`)
  never met the proxy, reached the sura and appendix routes as it stood and was kept as a page.
  The matcher now leaves out only a figure's own address there, and a test beside
  `page-cache.ts` holds the pattern to that.
- 2026-12-23: The owner saw a topic's verse cards stand empty, a key alone, before their words
  came in. The site now reads them on the server with the page, and the apps before or as the
  account is shown, so a card is never seen without its verse.
- 2026-12-22: At the owner's request, a topic's filters stand against the cards they narrow and not
  under the tabs, its Library part says once whose words the statements are and to verify for yourself
  (17:36), as the communities' notice does, where a warning that SubmissionAI can make mistakes
  read off brand, and its Works part, a list of titles by name that read the same on
  every topic, says what each work has to do with this one and leads with those most about it.
  A work's author and date, set beside its title at first, came off: they are on its own page.
- 2026-12-21: Details in a tapped word's glance did nothing in Safari, which gives a pressed button no
  focus: the word lost its own, and its blur closed the glance before the click arrived. A press in
  the glance now leaves the focus where it is (`WordRow`).
- 2026-12-18: At the owner's request, on every platform, a verse's other translations stand
  above its Arabic and are copied in that order. The apps had set them in the order chosen, so a
  language added after the Arabic fell beneath it; the site's card already set them above.
- 2026-12-18: At the owner's request, the two rows of appendix cards in the apps stand a small
  gap apart (`sm`), where they stood a card's gap (`md`), on Explore and the Quran tab alike.
- 2026-12-18: At the owner's request, a verse's sheet no longer sets its verse word by word
  always: the switch over the card (Verse, Word by word) is back, Verse first, with its kept
  choice (`ws.quran.verse`, `sheetWords`).
- 2026-12-17: At the owner's request, from readers' feedback, a verse's sheet sets its verse as
  Verses does or word by word, by a switch over the card (Verse, Word by word) whose choice is
  kept for every sheet after, on the site (`ws.quran.verse`) and in both apps (`sheetWords` in
  the reader's settings). It takes the place of the folded Word by word section. The related
  verses stand alone, their gists gone from beneath them: the verses speak for themselves. The
  apps step between verses with chevrons that point left and right, as the site's do.
- 2026-12-17: At the owner's request, a verse shown out of its sura on the site (its own sheet,
  its related verses, a root's verses, Learn) has its key as a link to the verse in its sura, in
  a new tab (`contextHref` on `Verse`). The apps have no tabs and keep Read in Sura.
- 2026-12-16: At the owner's request, the verse a link lands on is washed for a moment and let go,
  in Verses and in Reading, as the iOS app does; the wash had stayed for as long as the address
  named the verse. The address keeps the verse, so a reload lands on it again.
- 2026-12-16: At the owner's request, a verse card moves as the site's other cards do, its words
  holding still: the glass is a layer behind them (`.verse-glass`) that swells and is lit under the
  pointer, gives under a press, and stays swelled while the verse is chosen or recited. The
  sura's bar keeps its layout and its controls bare at rest; glass comes in behind one under the
  pointer or while its menu is open, and Verses and Reading are a switch with the moving lens,
  which shows the choice at once.
- 2026-12-16: At the owner's request, topics moved from `/quran/topics` to `/topics` and left the
  reader for pages of the site's own, with the brand header; the directory opens as tiles that
  load on as they are scrolled, with a list and three orders, and each page's row of controls pins
  beneath the navbar. On the site only: the apps keep
  their own screens, and their parsers read both addresses.
- 2026-12-16: At the owner's request, a verse card is a card's glass, as the app's is, in place of
  the band's tone and the inset on a sheet. It has no backdrop blur, since a sura stands hundreds
  of them in one scroll, and live, recited and chosen are a wash over it.
- 2026-12-16: At the owner's request, a sura on the front page's and the home page's shelf is a
  small glass card, as an appendix is, its name in the first ink and its transliteration in the
  second; on the site only. The list at `/quran/chapters` keeps its rows. The chips that choose a
  shelf keep all three built and show one, since building the suras anew at each press held the
  page still for over a second.
- 2026-12-15: The site's appendix cards share three lines between the title and the words. Four
  titles wrap to two lines on a narrow screen, and with two lines of words kept under them every
  other card in the rows stood a line taller than it needed. The apps reserve that line by design
  and were left as they are.
- 2026-12-15: As Sarim asked, the appendices' wide paintings, which read as too big and glaring,
  became quiet cards of their words beside a small upright painting, on all three platforms, a
  third as tall. A thumb's placeholder is the plain fill alone on all three: the number's shade
  over an empty square read as a shadow on its side. The site's thumbs ask for two sizes where
  they listed fifteen, which took 290 KB off the home page's markup. The iOS shelf of rows no
  longer pads a row that pads itself, which had stood the chapters, and Music's tracks, twice as
  far apart as the site's; Android's chapters already stood so, and its tracks and genres now do.
  The appendices read down each column in turn on all three, 0 over 1, then 2 over 3, where the
  day before they read along the first row and then the second.
- 2026-12-14: A sura read in a sheet follows its own verses (`useVerseInView` takes the sheet's
  reader), where it had found the page's: with the same sura open under the sheet, the page's verse
  ids came first, so the sheet's place, the verse Listen starts from and the verse Continue keeps
  stayed where the page was.
- 2026-12-14: As Sarim asked, the appendices stand in two rows on all three platforms, Explore's
  heading on the Quran tab is a section's title like Chapters and Appendices (it was a shelf's,
  a step smaller, in the iOS app), and on a phone the chapters' columns take nearly the width,
  since the share before cut the names at the screen's edge mid-word.
- 2026-12-14: As Sarim asked, on all three platforms the chapters' columns stand at a tile's
  share on a phone again, since the near full width drew the rows out; the appendices are wide
  cards so a title stands whole, their opening words quieter, and the two rows read in order
  along the first row and then the second. The book's chips and a topic's parts carry glyphs, a
  part's count stands a step quieter than its name, and a topic's bar has a list button to every
  topic. The iOS app tried it first.
- 2026-12-13: Topics, themes and figures are never told apart on screen: no chips, rows or tones
  by kind on the site, the iOS app or Android, as Sarim asked, since we make no distinction.

- 2026-12-13: The book's shelves carry the number on the painting on all three platforms, as Sarim
  asked; the chapters keep the original list rows, four to a column, after larger rows six to a
  column were tried. The iOS shelf of rows is
  laid out whole, since wrapped titles left a lazy row measured
  short and stood the appendices lower under their heading than the chapters.
- 2026-12-11: The sura chooser under a sura's name lists every sura, opened on the one open,
  without the suras read lately above them, on the site, the app and Android, as Sarim asked.
  Recent under the Chapters shelf stays.
- 2026-12-10: At the owner's request, a sura's second row leads with the modes and keeps the
  language and Show together at its trailing end (the modes centered from the narrow breakpoint
  up); the sheet's menu stands after play, at the very end of the bar, as the app's already
  does; the ring after the name in the bar is sized to its line, a notch under the caption,
  where a utility had held it at a glyph's size; and Persian and Urdu stand a notch larger,
  0.35 over the role's size in place of 0.25, on the site and in the app, since at the quarter
  Geeza Pro still read smaller than the English and Arabic beside it. The app has no second row
  (its options are the toolbar's one menu) and no ring in its title.
- 2026-12-10: At the owner's request, More translations ends each row on the selection mark
  rather than a bare check, on both platforms (the site's settings sheet and the sura row's menu,
  the app's languages sheet), so a list that takes several reads as one. Translation, the one
  read, keeps its check: it is a single choice and closes once chosen. The app's reader menu is
  the system's and keeps its checkmarks.
- 2026-12-09: At the owner's request, the Chapters heading ends on a menu that sets the suras in
  Standard or Revelation order, on both platforms, before the list glyph (in the app, glass as
  the list's is, and at the end of Explore's chips, and the site home's, while Chapters shows). One choice serves every
  place the suras stand as a shelf (the app keeps it under `ws.quran.order` in UserDefaults, the
  site the same key in the browser), and the app's suras' sheet reads the same choice rather than
  starting on the book's order each time.
- 2026-12-09: At the owner's request, while the Basmalah is recited (verse 0), ﷽ and its line
  fade into the accent and back on a slow breath (`breathe`, 1.8s each way), on the site from
  the player's `data-recited` mark and in the app from the player's current item; under reduced
  motion they hold the accent still. A verse recited keeps its wash; the Basmalah has no card to
  wash, so its words carry the mark.
- 2026-12-09: At the owner's request, the languages button names them by their two letters ("EN ·
  FA") on both platforms rather than "English and 2 more", which outgrew a phone's row; the
  sheet gathers both translation lists under Translations and ends with a preview of 2:20, the
  owner's choice of verse, as it carries every thing a switch shows.
- 2026-12-09: At the owner's request, a sura's row in the app holds a menu on a long press
  (`SuraMenu` in `VerseActions.swift`): Share (its address), Copy (its verses as the reader copies
  them), Ask and Recite, on the Quran tab's shelf, the book's list and Search. The site's rows
  keep the browser's own link menu; the site's sura menu stays in the open sura's sheet.
- 2026-12-09: At the owner's request, on the branch `exp/compact-suras` to inspect: readers found
  the sura posters handsome but too large to find a sura among. A sura, the introduction and an
  appendix are now rows, each its number, a 44 square of its painting and its name (`Row`'s
  `artwork`), on the Suras and Appendices pages and on the front page's and home page's shelves,
  four rows filled a column at a time (`Shelf`'s `flow`); an appendix's title wraps whole. The
  posters stay at the head of each one's own page. The app does the same (`SuraShelf`,
  `DocumentShelf` and their lists).
- 2026-12-09: At the owner's request, tried on a branch and approved the same day: every
  route over the front page is a page pushed under the navbar, its bar the navbar's second row,
  rather than a sheet. The site only; the app already pushes its pages on a navigation stack.
  Left out on purpose: the sheet's Expand to full screen, and a tab's x in the bar. On review
  the same day: the scripture bar stays above every page, and a verse card on the page takes
  the band's tone, in dark a step closer to the page (as the dock's glass sits on it), keeping
  the inset on a sheet or a band, which are that tone themselves.
- 2026-12-06: Book joins a sura's menu, on the site and in the app, opening the PDF edition
  the reader's choices name. It stands in the menu rather than among the languages, which a
  sura keeps in its row as a list and a set of switches with no place for a file.
- 2026-12-06: A sura's Overview gives way to Ask, the chat about the sura, and a sura and a
  document end in steps to their neighbors, on the site and in the app.
