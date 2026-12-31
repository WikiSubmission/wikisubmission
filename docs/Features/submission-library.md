# The Library

One catalog for the works WikiSubmission holds or links to, arranged on shelves, edited directly
under Contributor, and shared by public browsing, search, readers and SubmissionAI.
[AI positions](ai-positions.md) builds on it.

## What it is

A work holds its own credits, files, text and how it is published; there are no drafts, versions
or approvals. Every change applies at once and `content_changes` keeps its history. Generated
passages and embeddings are rebuilt from the works.

| Record | Meaning |
| --- | --- |
| Section | A top shelf (Books, Archives, Community, Scripture, International). The search scopes, the AI's narrowing, its switches and weights by shelf and the developers' library makeup read the sections from here, so adding or reordering one changes them all (`search.md`) |
| Series | A shelf within a section: Audio, Sermons, Programs, Newsletters; the Quran Talk Blog |
| Work | A book, recording, newsletter issue, article or Quran chapter, on one shelf |
| Resource | A file hosted here (the work's own copy: a recording, a PDF), or a link to where the work also lives (a backup) |
| Text part | One page, paragraph or transcript moment of a work's text, in order |
| Topic | A subject works are filed under, across shelves, written by `pnpm db ai:write topics` (`ai.md`) |
| Author | Who made a work, a record of its own credited on any number of works, each credit in a role: author, translator, editor or speaker. The catalog's one-line credit is joined from them: "Dr. Rashad Khalifa (Translator)" |

A section without series holds its works itself (Books). A shelf sorts its works its own way: by
title, by number, oldest first, newest first, or a custom order. A work's kind (book, recording,
newsletter, article, document, scripture) says what it is and how its text is located; its shelf
says where it is found.

The Quran stays in its typed tables and reader. Its works reference a chapter, the introduction
or an appendix and read it there as it stands. A Quran correction is a new revision of that
work, which the AI embeds again; its AI use stays as it was.

The site caches the shelf list and home page rows by the public database URL so that a local
preview and a production preview never share their catalog.

## Where it lives

- /library, /library/<section>, /library/<section>/<series>: public browsing.
- /library/work/<slug>: a work's page.
- /library/file/<file>/<name>: a kept file, inline unless `?download`. The name is the work's
  title with the file's extension; only `<file>` is read, the file's code or, from before codes, its id
  (`dashboard.md`). The page's facts show and copy it without the name; its buttons keep the name, which a
  browser's tab and PDF viewer may show.
- /library/captions/<work>: a recording's timed text as WebVTT, by the work's code or its id.
- /library/sitemap.xml: the index, and every section, series and work that holds or is a
  published public work.
- /dashboard/contributor/library: Works, with `new` to add one, `<work>` for a work's sheet
  (`text` and `text/<position>` beneath it) and `shelves` for shelves, topics and authors.

| Path | Holds |
| --- | --- |
| `packages/db/src/library.ts` | Shared reads: the catalog, facets, counts, gaps, visibility |
| `packages/db/src/library-media.ts` | `LIBRARY_MEDIA`, the file types the Library keeps |
| `apps/web/app/library/layout.tsx`, `library-bar.tsx` | The Library's bar, its search and Bookmarks |
| `shelf-tools.tsx`, `shelf-search.tsx`, `shelf-grid.tsx` | A shelf page's order, search and grid |
| `components/library/work-card.tsx` | The three looks a work is drawn in, and a card's glance |
| `app/library/work/[slug]/media.tsx`, `pdf-pages.tsx`, `work-prose.tsx`, `work-contents.tsx` | A work's page: the player, the PDF reader, prose and contents |
| `apps/web/lib/library/labels.ts`, `place.ts`, `transcript.ts`, `files.ts` | Looks and labels, the bar's place, the timed transcript, the file route's rules |
| `apps/web/app/library/file/[...file]/route.ts` | The kept-file route |
| `apps/web/lib/dashboard/tools.ts` | Dashboard routes and gates |

Every write is a role-checked database function. The AI service's `library` folder holds the
source readers, import preparation, file extraction, the indexer's reader of works, and
retrieval. The app's Library is in `WorkArticle.swift` and its neighbors (`ios-app.md`).

## How it works

### Works, in the dashboard

Works opens on the whole Library, ordered by title. Search matches titles and credits.
Choose a section to include all its series, then a series to work on one shelf in its saved
order. A contributor can also sort by title or publication date without changing that order.
Clear filters keeps the words and chosen sort. Each row shows the credit, shelf when relevant,
publication date and source, including links without a hosted copy and works without a source.
The Listed switch stays available to editors. On a phone the details wrap below the title.

Review chips (`LIBRARY_GAPS`, `?gap=`) count works in the current search and shelf scope.
No file means a PDF or recording linked elsewhere with no copy here. The other choices are
Not credited, No description, Not in AI (admins) and Check (marked by an import).
One choice narrows the section and series counts. A selected empty shelf stays open.
Drag handles appear only in the saved custom order on a single unfiltered shelf.

Adding begins above the table. Where does it go? names the sections, and a section with series
opens them; in a shelf the same place takes the files themselves, dropped or chosen, several at a
time, or a link or a title alone (`library/add.tsx`). Each file is kept in Storage under its hash
(`files/<hash>.<ext>`) and becomes an unlisted work of its own, titled from its name and of the
kind its shelf mostly holds, or a recording where it is one (`naming.ts`, `addWork`). One opens on
its page; several are listed under Just added. A file the Library already keeps is refused with
the name of the work that has it, and one that fails leaves the rest alone. A link to a file is
hosted as it is added.

A work is a page in the dashboard's One flow (`library/work.tsx`), with no Save: its title, then a
sentence whose words are changed where they stand (kind, shelf, credit, date, publisher, and AI
use), then whether it is Live, Unlisted or Staff only. A date is typed as people write it, by the
day, the month or the year alone. Beneath are About, Sources, Text, Credits, Topics, Positions and
the AI preface. Only what an import marked Check is said above them. Contributors change anything;
AI use and the AI preface are an admin's; removing a work is a developer's. A part of the text has
a page of its own, with the parts on either side a press away (`library/text.tsx`).

A file's text is read into its work as it is added, where the file can have words: a PDF, a text
or subtitles of at most 50 MB, never a recording. A scan is pictures of its pages, so finding no
words in one is no failure: adding it says nothing, and Read its text, pressed on its page, says
so plainly (`NO_WORDS`). A work without text is not marked as lacking it.

Sources lists hosted files first, each named as its download is over its size, then links as
backups, each named for its host over its address (`libraryAddress`). A link to a file of a
kept kind at a public https address (`linkHostable`) is hosted the moment it is added: the
server fetches it, keeps it under its hash and adds the copy beside the link, which stays as
the backup (`hostLink`). A link without a hosted twin offers Host a copy here. A fetched link
carries at most 95 MB and an upload 100 MB, the most the edge lets one request carry; a larger
file and a YouTube recording are hosted from the command line.

Shelves opens on Sections. A work count opens that shelf in Works. Topics and Authors
have separate searchable tables under the same picker. The toolbar adds the kind in view.
Sections and series are dragged into place (`reorder_library_shelves`, one run of siblings at a
time). In a shelf's custom order the Works list shows a grip on each row and the works are
dragged into place a page at a time (`reorder_library_works`). A shelf's sheet changes its name,
about, order, visibility, what its cards say (Cards, below) and place, and removes it once it is
empty.

### Publication and AI

Listed (`status` published or unlisted), Public (`access` public or staff) and Use in AI are
independent. A work linked to a public page or the Quran reader stays public.

About is the work's description, written for readers and shown under its title; it is not
passed to the model as guidance. The AI preface is the editors' note for SubmissionAI about one
work: search reads the prefaces of the works its passages come from, and each passage block
opens with its work's preface in a `<preface>` tag, apart from the work's escaped words.

The indexer reads listed works allowed for AI. A changed work has a new fingerprint and is cut
again; unchanged passages keep their vectors. Documents carry the work's id, matched by source
and key, so a fresh import relinks the index without new embeddings. Retrieval applies listing,
access, AI use and an optional work restriction before its limits. A stored answer is shown
only while every work it cites is still listed for AI use. Each shelf is also in answers or not
and has a weight (`library_shelves.ai_enabled`, `ai_weight`; a series without one counts as its
section does), set by an admin and read by both searches (`ai-library.md`).

### Visibility

A section or a series has a visibility (`library_shelves.visibility`): Visible, on the Library's
pages, the home page's Library and the app's Explore; Reduced visibility, on the Library's own
pages alone; or Not visible, off every browsing surface (`listedLibrary` in
`packages/db/src/library.ts`, with `front` for the home page, mirrored in the app by
`LibraryAPI.sections` and `LibraryCatalog.shelves(front:)`). A section whose series are all left
out goes with them, while its pages, its works, the search scopes and the AI's narrowing stay.
`listed` is generated from it (not hidden) for older app builds, which show a reduced shelf as a
visible one. The Quran's shelf is not visible, since the Quran has its own reader.

### Imports

Prepared imports read the sources (the books' PDFs, the recordings, the publisher's newsletter
archive, the Quran Talk blog and its GitBook books, the Quran) into `import_library_work` calls,
one per work, each naming its shelf. A source unchanged since the last import leaves its work as
it is, edits included. A changed one replaces its credits, text and links, never how it is
published or its kind, and keeps the work's description and date unless the source brings one.
It leaves every kept file the source does not name, so a hosted recording outlives the next
import. The hourly index run imports the blogs' new posts and writes each one's description in
the same run; a new newsletter issue, and a change to a post already held, arrive only through
`pnpm db library:prepare` and `prod:run`.

The import sets a work's authority where the source settles it: scripture for the suras,
primary for the appendices, the recordings and Dr. Khalifa's two books, secondary for the blog,
and unresolved for the newsletters and the other books, whose authors and authority need review
before positions draw on them. A new work with text is allowed for AI, except a newsletter issue
dated after January 31, 1990, which is the community's and is added with AI off.

### Browsing

The bar sits beneath the navbar on every Library page: All and each section as one segmented
choice. A work's address names no section, so its page tells the bar (`work-place.tsx`,
`lib/library/place.ts`). Its search, before
Bookmarks, is a page search (`search.md`): it opens the site's search panel with the section in
view as its scope ("Search Books").

The Library opens on the shelves drawing on the site and in the app. In the apps the sections
stand below it as tiles in their tones, with no lines (the shelves above are the page's picture),
each with how many works it holds; the site has no such tiles, its bar choosing among the
sections. Recently Added shows the last
twelve works added to listed shelves. Each section heading opens its section. A
series' name opens the whole series. `?q=` on the site finds across every shelf (`libraryFound`).

A work is drawn in one of three looks read from the work itself (`workLook` and `shelfLook` in
`lib/library/labels.ts`, as the apps' `WorkLook` reads them):

- Scripture as a poster on the section's tone, its title at the top and its line at the foot.
- A recording with a picture as its 16:9 thumbnail over its title.
- Everything else, an issue of a newsletter included, as a card of words.

A shelf draws every work in the look most of them take; the row's size and the grid's columns
follow the look (`SHELF_SIZE`, `WORK_GRID`). No card carries a glyph or label for its kind, and
a card's words never change under the pointer.

### Cards

A card says two things: the work's title, in up to three lines, and one line, quiet at the
card's foot (`workWords`; the apps' `Work.words`). The work's topics stand at the card's foot,
inside it, small chips on one line that scrolls sideways and fades where more lies past, each the
way to its topic (`LibraryTile.topics`; the apps' `WorkTopics`, read with a shelf's pictures). A
work with none has no line, and its card still stands as tall as the row's others. A recording's
card has no ground, so there the topics close its words. The apps' search draws its works without them, as without their pictures. The shelf chooses the line on its sheet on the
dashboard, under Cards (`library_shelves.card_line`, `SHELF_CARD_LINES`):

| Cards | The line |
| --- | --- |
| Automatic | Who made the work. Where that only repeats the shelf's name (a blog's posts, each credited to the blog), the next thing the record holds: its date, its publisher, its shelf, its kind. An issue of a newsletter is its issue as the title and its masthead as the line (`issueParts`). A recording, video or audio, is its title alone |
| Author, Date, Publisher, Kind | That one thing, on every card of the shelf, the title whole. A work whose record lacks it says what Automatic would |
| Title only | No line |

A series left on Automatic takes its section's choice, so a section set once speaks for its
series. The catalog carries the choice that applies to each work (`library_catalog.card_line`),
which the site's cards read from the work's own row, on a shelf, among Recently Added and in the
search alike. The apps read it from the shelves (`LibrarySection.cardLine`, `WorkExtras.lines`),
which a pack made before the choice still answers; their search's row of works, which holds no
shelves, says what Automatic would.

What a card leaves out is a step away rather than on the card (`workMore`): the work's kind, who
made it, its date, what it is about, and the first articles an issue lists (`contents` in its
meta, in one read with the pictures, `libraryExtras`). On the site it is a glance beside the card
(`Popover`, shown as `useGlance` shows one: a pointer at rest on the card or the keyboard's
focus, never a touch, which opens the work). In the apps it is the card's long press: on iOS the
system's context menu, the facts as its preview (`WorkGlance`) over Share (`WorkMenu`); on
Android the app's popover with the same facts over Share. A list of works (a section's page in
the apps, a search's rows) keeps its credit, date and description, since a list has the room.

A section or series page is a grid a page at a time under the shelf's tools: its order as
segmented links (`?sort=`), a field that finds a work by title or credit (`?q=`), and chips for
the shelf's kinds of work and the years its works were published (`libraryFacets`; `?kind=`,
`?year=`). Each row of chips is counted under the other's choice and the search, so a pair
never leads to nothing. The tools stand `sm` above the grid they narrow. A `?page=` past the last opens the last. The catalog's search finds a
work holding every word somewhere in its title or credit, in any order (`libraryTerms`), as
Music and the app's Library search match. In the apps a section's search is a button in its bar,
its field staying as the works scroll, and Return runs it.

### A work's page

The page leads with the work itself, under a back button to where it came from.

- A recording hosted here plays in the site's one player, the music's (`media.tsx`), so it plays
  on as the reader moves around the site. Audio is a card with its play button; video is a 16:9
  stage that plays wherever it is pressed, then its picture with the system's controls and its transcript as a captions track.
  The full player gives a recording its credit, Share, fifteen-second skips, Open in Library and
  the transcript lit line by line (`apps/web/lib/library/transcript.ts`).
- A PDF kept here reads in a reader drawn with pdf.js (`pdf-pages.tsx`): a toolbar with the
  page, the pages before and after, the zoom and Full screen (the reader alone on the whole
  screen, where the browser can show one element so; an iPhone cannot and has no control), over a
  frame the pages scroll in, as tall as the window leaves beneath the bars, so the reader is seen whole at once,
  with a scroll bar always drawn; a scroll at its ends goes on to the work's page. Each page is drawn
  as it nears view. Left and Right turn the page while the pages fit the frame, and the zoom
  figure returns them to the frame's width. It reads the file a byte range at a time (`rangesOf`, since the route's
  answers carry no `Content-Length`), and serves the decoders for scanned pages from its own
  package (`app/pdfjs/[file]`).
- Scripture opens in the Quran reader.
- A post, or an issue with no PDF, is set as the article it was (`work-prose.tsx`): headings,
  paragraphs, quotations inset and lists, as the import's `htmlBlocks` kept each part's shape
  in its `meta`, every verse or appendix it names a link into the verse sheet. A hundred parts
  a page, stepped between on the strip above the dock (`components/library/dock-pages.tsx`,
  `?text=`). A table an import kept whole is set as `DocumentTable`.
- A long work whose import marked its contents (`outline` in a heading's meta;
  `libraryOutline`) lists the contents where the text would stand (`ContentsList` in
  `work-contents.tsx`), and each page opens alone at `?at=<position>` (`librarySection`). The
  Library bar names the page once its title has scrolled away. The app does the same
  (`WorkPageView` in `WorkArticle.swift`).
- A recording not yet hosted leads with its link (Watch on YouTube, Watch, Listen or Source,
  `libraryLinkAction`).

The pages a PDF was read into and a recording's transcript are not rendered as text: they are
for search and SubmissionAI (`docs/Rules/tried-and-retired.md`).

A work's buttons (the way in that leads, Ask, Bookmark, Share, Download and where else it lives)
close its head, after its topics and over the work itself, whatever is played or drawn; the apps set theirs there too. Share
(`components/share-page.tsx`) offers the work's address through the system's share
sheet, or copies it. Download's link carries `download`, so it never stops the player. An issue
whose meta lists its articles (`pnpm db ai:write contents`, or an editor) shows them as In this
issue, each linking by `?page=`. A work's topics link to their pages under `/topics`
(`quran-reader.md`): chips that close the page's head, with no title over them, on the site
and in the apps alike. An address a work's text writes out
(`https://...`) is a link on the site, opened in a new tab, as the apps' text makes it
(`spansOf` with `linked`); an answer's text is never read so. The work's facts stand open under About this work, as a
Studio file's do: what it is, then its address, its ID, and each hosted file's address and SHA-256,
each on one line with a copy button (`CopyFact`). The apps set these last under a title of their
own, Identifiers, and their text is selected to copy. Where the work also lives
waits in a menu of backups named for their hosts (`SourcesMenu`, `libraryLinkLabel`), never the
lead while a hosted copy exists.

A citation lands where it points: `?t=` (or `#t=`) starts the player at the moment; `?page=`
opens the PDF at that page, or the text that holds it for an issue with no PDF
(`citedTextHref`); `?part=` finds the paragraph. As the reader scrolls a PDF the viewer writes
the page back into the address.

A date reads no finer than the Library knows it (`libraryDate`, the app's `Work.date`): a
month's first day is the month, a year's first day the year, except for an issue or a
recording, dated by its month, and an article, always its day.

### Kept files

`apps/web/app/library/file/[...file]/route.ts` serves a kept file from the site's own origin.
It reads the resource as the viewer, then asks Storage for the object with the viewer's token,
so the row and the object each answer only under the work's policy. The viewer is the browser's
session, or an app's token (`Authorization: Bearer`), so staff open a private work's PDF
in the apps too; a token Auth no longer takes answers 401. The bytes stream through, and a single
byte range passes through as a 206; `HEAD` answers the same headers; a range past the end is a
416. The validator is the file's hash, so a repeat visit is a 304. A public work's file may be
cached for five minutes and is then asked about again; anything else is private.

A file's address outlives the file. Replace the file, in a kept source's menu on the dashboard,
puts a newer file of the same type in its place under the same code and id (`replace_library_resource`).
Where a source was removed and another added instead, the old address leads on (307) to the
work's one kept file of that type, else to the work's page (`library_file_led`, read from the
log of content's changes), and says nothing of a work the viewer may not see. A missing file or one the viewer may not read is
404; the database or Storage failing is 503 or 502 and logged. The rules are pure functions in
`apps/web/lib/library/files.ts`, with tests, and `scripts/smoke.sh` proves the ranges on the
built server.

The Library keeps only the types in `LIBRARY_MEDIA`: PDF, text, Markdown, subtitles, and common
audio and video. Nothing a browser would run. The database checks `media_type` against the same
list, the bucket allows the same types, and a test holds the migration to the code. The bucket
allows four gigabytes a file. The dashboard sends a file in one request; the command line
uploads in pieces.

`pnpm db library:sweep [--local] [--dry]` (`scripts/library-sweep.sh`) removes the kept files
no resource names any more. It leaves a file younger than a day, since a file is uploaded
before the row that names it is written. The Quran editions' publish ends with it.

### Hosted recordings

The Library hosts its recordings rather than sending a reader to YouTube. A YouTube address
added to a work lands as a video link (`linkKindFor`). The dashboard cannot fetch from YouTube,
so a contributor's Ask for it to be hosted (`request_library_hosting`) marks the work
(`host_requested` in its meta) for the media run. `pnpm db library:media`
(`packages/db/scripts/library-media.sh`) fetches every recording the Library links to but does
not host, those asked for first, with yt-dlp as an MP4 up to 720p, keeps each under its hash,
and writes a media SQL file beneath `packages/db/.written` for `pnpm db prod:run`, then
`pnpm db prod:revalidate`. `--local` hosts into the local stack; `--limit N` and `--work <id>`
narrow a run.

## What it stores

Nine content tables: `library_shelves`, `library_works`, `library_resources`,
`library_text_parts`, `library_topics` (with its `kind`), `library_topic_passages`,
`library_work_topics`, `library_authors` and `library_work_authors`, with RLS, grants, change
logging and truncate guards, in `CONTENT_TABLES`. `library_catalog` is a view of works with
their shelf and section, read as the viewer. `ai_documents.library_work_id` links the index.
Kept files are in the `library` Storage bucket, which no volume backup covers;
`pnpm db library:backup` copies it.

The index takes each work's text from `library_text_parts`; the archive's `media` and
`newsletters` tables only feed a work's first import and the archive's own pages. An AI
source's `kind` is singular and names what its works are: `quran`, `recording`, `newsletter`,
`appendix`, `file`, `book` or `post`.

## What it touches

Search and SubmissionAI (`docs/Features/ai-library.md`), the chat's work restriction, the Quran
reader for scripture works and topic pages, the music player, and Storage.

## Unlisted

**Unlisted** (a public work not listed) is off every list, search and sitemap and opens by its link, unindexed, for anyone. It holds only for what has been live once (`was_live`): a draft never published stays private. A request names what its link names in the `x-ws-link` header (`createWsClient`, `link_opens` in the database), so no list reads it. The work's own page sends its kept files with `?link=`. SubmissionAI reads listed works alone. The iOS and Android apps open a work's link the same way (`LibraryAPI`, `LibraryReads`), from the network alone since no pack holds it; a build from before this does not open it.

## Decisions

- 2026-12-31: At the owner's request, a work is added in the manner of Music and Studio, from its files,
  and is a page and not a sheet. Text that cannot be read is no longer a warning, since many files are scans and recordings.
- 2026-12-31: At the owner's request, the facts that close a work's page on the site are one open panel,
  as Studio's are, where they had been two folds with addresses that ran to several lines. A file's address there stops at its code.
- 2026-12-30: At the owner's request a kept file is addressed by a short code. The apps and every link
  already shared use its id, which goes on opening it.
- 2026-12-29: At the owner's request, a work's buttons close its head on the site and in both apps:
  title, subheading, topics, buttons, then the work. Where a recording or a PDF led the page they had stood after it, a screen or more down.
  The site's PDF reader is as tall as the window leaves, not as a whole page, which ran past most
  windows. The apps' preview of a PDF keeps its shape; Open PDF shows it whole.
- 2026-12-25: At the owner's request, a work's topics stand on its card, on the site and in both apps,
  since the card alone said little of what a work is about. They stood under the card for a day; beside
  a work with no topics that left a row's cards two heights, so they moved inside it.

- 2026-12-24: At the owner's report, a link to a PDF goes on working once the PDF is swapped: a
  source has Replace the file, and an address whose file was removed for another leads to it.
- 2026-12-24. At the owner's request Unlisted means one thing in every section with pages: off the lists and opened by its link. What was never live stays private.

- 2026-12-18: At the owner's request, a Library card says its title and one line at its foot, on
  the site and in both apps, and nothing else: the description, the kind and an issue's articles
  moved to a glance beside the card on the site and to the card's long press in the apps. The
  issue's own look went with them, since an issue is now a card of words like any other. A
  recording's card is its title alone.
- 2026-12-18: At the owner's request, a shelf chooses what its cards say, on its sheet on the
  dashboard (`card_line`), a series taking its section's choice until it makes its own.

- 2026-12-17: At the owner's request, the apps' work page sets its topics in its head, after the
  actions, without the Topics title; a work with no topics shows nothing there. The site sets
  them the same way, where they had been a line under About this work.
- 2026-12-17: An address written out in a work's text is a link on the site, as it already was in
  the apps.
- 2026-12-17: At the owner's request, the apps' section pages open their search from the bar, in a
  field that stays as the works scroll.
- 2026-12-17: At the owner's request, the PDF reader has Full screen in its toolbar, and its
  scroll indicator is dark over the pages in the dark appearance, where it was lost.
- 2026-12-17: At the owner's request, the site's Library front lost the section tiles with their
  counts and opens on Recently Added. The apps keep theirs for now.
- 2026-12-16: At the owner's request, a recording's card swells under the pointer and its picture
  is lit there, as the Library's other cards are.
