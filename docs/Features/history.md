# History

What a person has read and searched, on the site and in the iOS and Android apps alike, kept so they can find
their way back. Update this file in the same change that makes it stale.

## What it is

Opening a link to a numbered verse records that verse immediately when history is on.
In paragraph mode the reader records the requested verse, even when the paragraph starts earlier.

A **visit** is a look at one thing: a sura, a verse, an appendix, the introduction or a Library
work, however brief, as a browser keeps every page opened, with how long the reader stayed and how
far they got as its facts rather than a bar to clear. A verse looked at within a sura (landed on,
opened, copied, kept, asked about, played, or held in the middle of the screen a while) is a visit
of its own, so a verse glanced at is found again without the sura it was in. A **search** is one
the person ran. Only what passed by is left out: a page left within a moment, every keystroke of a
search.

History belongs to the account where there is one, the same on every device; a guest's stays on
the device it was made on and goes up to the account on sign-in, each visit and search keeping its
time. It can be paused, a visit or a search forgotten one at a time, and the last hour, today or
all of it forgotten at once.

## How it works

Both clients count by the same rules, so a visit means the same thing everywhere:

- **Active time** accrues only while the thing is on screen in front (the app active, the tab
  visible) and the reader is with it: within three minutes of their last scroll, tap or key, or
  while its recitation or recording plays. Time past that, or in the background, is not counted.
- **A visit begins** once the thing has been on screen in front for 3 seconds (2 for a verse's
  own sheet), which leaves out a page passed through or opened by mistake; nothing more is asked.
- **A verse looked at** within a sura begins a visit of the verse at once when the reader lands
  on it (a link, a search, a bookmark, History), opens its sheet, or copies, shares, keeps, asks
  about or plays it; and when it holds the middle of the screen for 10 seconds of active time
  while the sura is read. A sura read in the reader counts as the sura as well.
- **One visit grows** while the reader stays or comes back to the same thing within 30 minutes of
  its last moment: its last moment, active seconds and how far it reached only ever grow. Past 30
  minutes, coming back is a new visit.
- **How far** is the furthest point that was on screen: a sura's highest verse (`reached` its
  number, `progress` that over its verse count), an appendix's or the introduction's scroll with
  the block the reader stands in (`reached` as `block:12`, the block a search result lands on), a
  work's moment, the page of its PDF (its share of the pages the viewer laid out) or its place in
  a text read on its page (`reached` as `t:1234`, `page:34`, `text:3`, `at:120` or `part:120`,
  as its address takes them; the site reads them from the address as it is at the moment it
  measures, which the PDF viewer keeps on the page it shows). Both clients reopen a visit at the
  same place, tested against one list of visits and the address each opens
  (`packages/site/src/resume-places.json`); the app has no page of a text read in pages, so
  `text:` opens the work at its start there. A visit
  at 0.95 or past reads as finished; a sura's only where it also began at its opening, its first
  verse or within its first twentieth (`finished`), since a stretch read near its end reaches the
  last verse without the sura having been read. A sura with no beginning kept is not finished.
- **Listened** marks a visit whose recitation or recording played for part of it.
- **A search** is kept when it is run (submitted, or a result opened from it) with at least two
  characters; running the same words again within two minutes is the same search, and a result
  opened from it is kept with it (`opened`, the site's own path).
- **Sending:** a client keeps each visit's totals and sends them, under the visit's own id, when
  the visit begins, every 30 seconds of active time after, and as the reader leaves or the app
  or tab goes to the background. A repeat or a late send changes nothing, so a client retries a
  failed send freely.
- **Paused**, the clients count nothing and the database keeps nothing (`record_reading` and
  `record_search` answer false). The setting is the account's (`history.paused`), or the
  device's for a guest. Both apps skip daily open, reading, search and listening counts while paused or if they
  cannot confirm the setting. Reading uses a valid visit, search a submitted query of at least
  two characters and listening the player starting playback. Replaying saved history never
  reports these activities. Clearing history leaves past anonymous totals in place.

**The view** is History: one list, visits, searches and (signed in) questions asked of SubmissionAI
together, with All, Reading, Listening (visits listened to), Searches and Questions as chips that narrow it, All first, or the one its address
names (`?view=searches`); each period folds away under the accent chevron at its heading's end,
and its heading stays pinned at the top while its rows pass beneath (a plain list's pinned
section titles in the app). It is grouped by when (Today,
Yesterday, Previous 7 Days, Previous 30 Days, then each month), the latest first, with a field
that finds within it: a row is found when every word typed appears anywhere in its text, in any
order, case and accents set aside ("ibrahim" finds Ibrāhīm). A search's row says Search beside
where it ran. A visit's row names the thing: a sura by the verses read ("2:12-40",
from where it began to how far it reached) over its name in the reader's language, a verse by its
key and text, an appendix and a work by their titles. Then when, how long (from a minute), how far
(`howFar`): Finished once read through, "Page 12" for a work left on a page, else the share read
("40%"), and nothing more for a sura whose verses read already lead the row; a glyph where it
was listened to; it opens where the reader left it (a work at the address its place makes, an
appendix or the introduction landing on its block unless read through). A search's row is its
words and what it searched, and runs it again in the reader's settings of the page it is opened
from, so a Quran search keeps its language. Signed in, a first read of the account's history that
fails leaves the lists unknown, never empty: the view says it could not be loaded, Recent and
Recently read show nothing, and counting goes on until a later read brings the lists. A row is forgotten from its own action; the bar's ellipsis menu, as the app's bar holds
it, forgets the last hour, today or everything (asked first, saying to an account that its chats are
kept) and pauses or resumes history. A
question whose chat cannot be opened says so in the list's status line.

**The way there** is an icon-only history button: in the app in the Quran tab's bar and the
Search tab's, both opening on All, and Recent (a row of cards with its chevron to History) on
Search, under the suras on the Quran's front and closing the book's section on Explore and the
site's home, on the site as in the app, and on the site at the trailing end of the Scripture bar
beside Bookmarks, as a sheet (`?open=history`) and a page of its own (`/quran/history`), with
History in the account menu. The site's home page lists the latest four looks at the Quran under
the book as Recently read (`docs/Features/landing-page.md`), a Library work left out; the app's
Recent holds the latest of every kind, works, searches and the account's chats with SubmissionAI
among them (`RecentShelf`, `RecentRow`): eight low cards in the app and on the site's pages,
each what it is from its top on two lines at most and its kind's glyph at the foot's trailing end,
and five chips in the site search's dock. On the site a card's x forgets it, where the app's card
offers the same when held: a badge over the card's top trailing corner, as the dock's mini player
carries its own (`DismissBadge`), shown only while the card is pointed at or the x has the
keyboard's focus. A phone, which points at nothing, shows none: there a thing is forgotten in
History. A card says what it is alone, as the app's does ("15:5-29", a search's words); the
chips in the dock keep what it belongs to after it. A chat's x removes the chat from the account,
asked first as the list of chats asks. Clear, with chats in the row, offers to forget the reading and
searches alone, saying the chats are kept, or everything with every chat of the account, which
asks first; with none it forgets everything. The apps' Recent has no Clear; the apps' cards offer Delete Chat when held, asked first too. Each thing looked at and each search
stands once in Recent, at its latest, however often History holds it (`latestRecents`). A search
kept from the communities' own field says Communities where another says its scope, and leads
to the place opened from it, else to the communities, since it has no page of results
(`keptScopeLabel`, `keptSearchHref` in `apps/web/lib/search/scopes.ts`); the iOS app's History
names it the same (`Scopes.label(kept:)`), and Android's shows no scope. Nothing shows
on the home page while History is paused; Recent then holds the chats alone, which the pause
does not keep. In the app the filters are the
list's first row (`RowChips`), scrolling sideways on a phone.

## Where it lives

- `packages/db/supabase/migrations/20261104200000_reading_history.sql`: the tables, their policies
  and the four functions; `packages/db/scripts/sql/check-history.sql` proves them.
- In the app, `apps/ios/WikiSubmission/Features/History/`: `History.swift` (the visits and
  searches, the account's or a guest's in `Application Support/WikiSubmission/history.json`, the
  sends, the merge up at sign-in, and the pure rules, `HistoryRules` and `HistoryPeriod`),
  `VisitTracker.swift` (the counting, `noteVerse` where a verse is landed on or acted on, and
  `readingVisit` with its `focus` and `countsReading`, set on the reader,
  the verse sheet, the introduction and appendices, a work and a long work's page) and
  `ReadingHistoryView.swift` (`Route.history`, `/quran/history`); Search's recent searches are
  `History`'s (`BeforeSearch`). `apps/ios/WikiSubmissionTests/HistoryTests.swift` proves the rules.
- In the Android app, `apps/android/app/src/main/kotlin/org/wikisubmission/android/features/history/`,
  the iOS app's parts by the same names: `History.kt`, `VisitTracker.kt` (`ReadingVisit` on the
  reader, the verse sheet and the documents), `Recent.kt` and `HistoryScreen.kt`;
  `apps/android/app/src/test/kotlin/org/wikisubmission/android/HistoryTest.kt` proves the rules.
- On the site, `apps/web/lib/history/index.ts` (the rules and the guest copy's reader, with its
  tests beside it), `apps/web/components/history/history.tsx` (`HistoryProvider`, mounted once in
  the root layout beside Bookmarks: the counting clock, the sends, the merge up at sign-in, and
  `useReadingVisit`), `apps/web/components/history/visits.tsx` (what the sura page and sheet, the
  verse sheet, the introduction and appendices and a work's page hold), `keep-search.tsx` (a
  results page's search and the result opened from it; the dock keeps its own in `site-search.tsx`),
  `history-list.tsx` (the view, as the sheet `?open=history` and the page
  `apps/web/app/quran/history/page.tsx`) and `history-button.tsx` (the Scripture bar's glyph).
  `apps/web/components/history/facts.ts` holds how far a row says (`howFar`), the field's finding
  (`matches`) and the home's choice of rows (`latestReadings`), with its tests beside it;
  `apps/web/components/history/visit-row.ts` names a visit and where it opens, for History's rows
  and the home's Recently read (`apps/web/app/_landing/recently-read.tsx`) alike.

## What it stores

- `reading_history`: one row a visit, under the id its client made: the kind and reference (as a
  bookmark's are, and `introduction`), its first and last moments, active seconds, `progress`
  (0 to 1), `reached` and `began` (where it began, a sura's lowest verse seen), whether it was listened to, and which client counted it (`web`, `ios` or `android`). An account
  keeps its latest 50,000.
- `search_history`: one row a search: its words, its scope (a search scope's id as both clients
  name it, `scripture` for the Quran or a Library section's, `communities` for the communities'
  own search, or none for everything), its moment, the result opened, the client. An account
  keeps its latest 10,000.
- `preferences` key `history.paused`, a boolean.
- A guest's history on the device: the browser's storage on the site, the app's own file
  (`Application Support/WikiSubmission/history.json`), merged up and cleared on sign-in.

Both tables are private runtime data: only their owner reads them, the clients write through
`record_reading`, `record_search`, `forget_history` and `forget_history_entry`, they leave with a
deleted account, and `pnpm db sync` never copies them.

## What it touches

The Quran reader, the verse sheet, the appendices and introduction, the Library's work pages,
search (the site's dock and search page, the app's Search tab, whose recent searches are the
history's searches), the account menu, `preferences`.

## Decisions

- 2026-12-21: The site's Recent said Clear forgot everything and left the account's chats in the row.
  It now offers the reading and searches alone, or those with every chat, the second asked first
  since it removes the chats themselves. History's own menu still leaves the questions, on every
  platform, and now says the chats are kept.
- 2026-12-15: At the owner's request, a Recent card's x left the card's foot, where it stood on
  every card at rest, for a badge over the top trailing corner shown under the pointer, flat, as
  the mini player's. The mini player's x became the shared `DismissBadge` so the two are one
  control.
- 2026-12-15: A search kept from the communities' field read as Everything in the site's Recent
  and History and in the iOS app's History, and on the site ran an everything search again: its
  scope, `communities`, was looked for among the results page's scopes, which do not hold it. The
  site's Recent also listed a thing or a search as often as History held it; it lists each once,
  as the app's does.
- 2026-12-15: At the owner's request, the site's Recent on the home page and the Quran front is a
  shelf of the app's low cards (`RecentCard`), eight at most, where it was a row of chips; the
  dock's panel keeps its chips, five at most.
- 2026-12-14: Clearing History's reading, over any span, also clears the reading trail the device
  keeps beside it: the verse Continue opens on (the site's `ws.quran.lastVerse`, the iOS app's
  last verse) and the suras read lately on both apps. It is always the latest of the reading, so it
  falls in any span cleared, and on a shared device it is the trail someone clearing expects gone.
  Pausing History still leaves it, as before. Bookmarks are untouched.
- 2026-12-14: What a member removes or clears stays gone. The account keeps a removed visit's or
  search's id alone (`history_forgotten`) and each cleared span as a boundary (`history_cleared`),
  for 90 days (`history_memory`), longer than a device is expected to hold a copy offline; a late
  copy of what they cover is refused at `record_reading` and `record_search`, so the 4.0 app is
  held to it too. A visit still open when a span is cleared keeps only what was read after. A
  guest's history goes up at a sign-in in batches of 500 (`record_history_batch`), one outcome an
  entry, and the browser keeps only what did not arrive. A paused account still keeps none of it,
  as before. The 90 days are Claude's default, for Sarim to change.
- 2026-12-14: On iOS a history file that does not read is moved aside (`history.json.unreadable`),
  and one protected until the first unlock is never saved over until it reads.
- 2026-12-11: The Android app keeps history as the iOS app does, under its own `client`,
  `android` (`20261211150000_history_client_android.sql` widens both tables' check).
- 2026-12-10: At the owner's request, Recent also closes the book's section on the app's Explore
  and the site's home (`RecentShelf`, `QuranRecent`), after the day's row, hidden while there is
  nothing recent.
- 2026-12-06: Recent is every kind of history with the latest chats, on Search and under the
  suras on the Quran's front, in the app and on the site; the chats no longer stand as pills of
  their own beside Ask, where Chats alone leads to the whole list.
