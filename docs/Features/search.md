# Search

One search for the whole site, the Quran reader's dock called up anywhere, over every body of material the site holds, ranked by relevance, with SubmissionAI's overview above the results. Update this file in the same change that makes it stale.

## What it is

The navbar's magnifier, Cmd or Ctrl K, and `/` open search on every page. Inside the Quran the
reader's own dock answers, over the whole Quran: a search is never narrowed to one sura. Across the site,
search opens in a centered glass panel over the page. The field stays put as suggestions
appear below it. On iOS and Android, Search keeps its own tab.

One field reaches everything. Its trailing slot is the scope: Everything (the default), or one
of the Library's sections. The scopes are the sections themselves, read from the shelves
(`library_shelves` without a parent, in their order) by the ai service once a minute and by the
site, so a section added, renamed or reordered on the dashboard is a scope at once and nothing
in code names one. A scope's id is the section's slug, its label the title and its note the
description. A search in a scope reaches the works shelved under that section, through the
Library (`only_sections` on both search functions), whatever connector read them in; how a
shelf weighs and whether it answers are in `ai-library.md`. Inside the reader the scope starts
on Scripture. The same scopes narrow the overview and the chat, so a search, its overview and
the conversation that follows draw on the same material. If the service cannot read the
sections, it uses its last list. A request for a section missing from that list gets a
temporary error until the service can check it. Everything stays available.

## Where it lives

- `packages/db/supabase/functions/_shared/contract/search.ts`: what a scope is (`Scope`,
  `EVERYTHING`, `scopesOf`, `scopeIn`), a search's results (`SearchHit`, `SearchPlace`), the
  match marks, `SEARCH_PRIORITY` and `SCRIPTURE_LEADS_WITHIN`. The ai service and the web app
  both read it.
- `packages/db/supabase/functions/ai/library/sections.ts` reads the sections for the service;
  `apps/web/lib/search/scopes-server.ts` for the site, from `libraryShelvesKept` in
  `apps/web/lib/library/index.ts` (kept an hour under the `library` cache tag, and read by the
  Library's own bar too) and handed to the client through `apps/web/lib/search/scopes-context.tsx` (`useScopes`).
- `packages/db/supabase/functions/ai/library/search.ts`: `searchForReaders`, the ranking
  (`rankedForReaders`, `mixed`) and the vectors of recent queries. The SQL is `search_library`
  (the reader's) and `search_ai_library` (the assistant's), with `search_quran` and
  `search_quran_documents` for the Quran's word search.
- `apps/web/lib/search/`: `scopes.ts` (`scopedSearchHref`, `asksQuestion`), `targets.ts` (the
  targets that name things as a query is typed, and the options for a query in a scope),
  `quran.ts` and `site.ts` (the two targets), `places.ts` (the words that reach each place of
  the site), `before.ts` (what stands before a search), `open.ts` (who answers search:
  `claimSearch`, `provideSiteSearch`, `openSearch`, `restSearch`), `order.ts` (a scope's Best
  matches), `topics-named.ts` (the subjects a query names) and `results.ts` (`matchWindow`).
- `apps/web/components/`: `site-search.tsx` (the site search and the navbar's `SearchButton`),
  `search-options.tsx` (the list of options, the scope menu `ScopeMenu` and the combobox keys,
  shared with the Quran dock), `search-before.tsx`, `search-hits.tsx` (`StagedSearch`),
  `search-searching.tsx` (`SearchingPlaces`), `search-hit.tsx` (a hit as its card),
  `search-result-menu.tsx` (`ResultMenu`), `result-filters.tsx` and `ai-overview.tsx` (`ai.md`).
- `apps/web/app/search/`: the site's results page. `apps/web/app/quran/search/`: the Quran's.
  Each titles its tab with the query ("Search: mercy"), and both stay out of the index.
- `packages/reader/src/dock.tsx`: `Dock` with `summoned`, hidden until open. The result
  primitives (`ResultItem`, `ResultList`, `ResultExcerpt`, `ResultSection`, `ResultKind`) are in
  `@ws/reader`.
- `apps/web/content/search.ts`: the copy (`SEARCH_STATUS`, `RESULT_ACTIONS`, the scopes'
  example queries).

## How it works

- **Triggers.** `SiteSearch` listens for Cmd or Ctrl K and for `/` outside a field, and the
  navbar's glyph calls the same `openSearch`. A claimed field opens if a page has one; the Quran
  dock claims search while it is mounted. The glyph and the keys open on Everything
  (`everywhere`). A results page opens on its own search.
- **A page's search** (`PageSearch` in `apps/web/components/page-search.tsx`): the button at the end
  of a page's bar, a magnifier on a phone and with the word on a wider screen, so the bar's room is
  its breadcrumb's. It opens this same panel on the page's own search (`openPageSearch`): its
  prompt, a few places to start from, and its own matches, with no scopes and no results page
  (`OwnSearch`). Communities, Music and a topic's page hold one; the Library's opens on the section
  in view ("Search Books"), which is a scope. A front page may open it from a field under its
  line as well (`PageSearchField`, Studio's), which takes no words itself. Words that match nothing get a line saying so, or the one place
  the search names instead (Studio's Browse all). Words that name no topic are offered to SubmissionAI.
  A list narrowed where it stands (the topics directory, a shelf) keeps a field of its own.
- **Scope.** The scope menu is a capsule in the field's trailing slot, opening a `Menu` of every
  scope with a line on each, the chosen one checked. Without an AI service there is nothing to
  rank the library with, so the menu is not shown and every search is the Quran's.
- **Options.** Each target turns a query into what it names outright (a verse key, a sura
  number, "appendix 8") and what its words name by title (suras, the introduction, appendices).
  The list starts with the outright ones first; the search in the scope and Ask SubmissionAI, the
  search leading unless the words read as a question (`asksQuestion`: they end in a question
  mark, or begin with what, why, how and the like and run to three words); the same search in
  Scripture (`scriptureOption`); the search in the open sura inside the reader; the word alone
  in quotes where the query is one word of three letters or more; the titles; and last the same
  search in each other scope. Enter takes the marked one, and the arrow keys move it. At most
  ten rows, as in the app (`Suggestion.list`). Under Everything the site's own target follows
  (`siteTarget`): its places by the words people use for them ("fasting" reaches Prayer times),
  and from three letters music's artists and tracks by name. The Quran reader's own dock does
  not offer those.
- **Before a search** (`BeforeSearch`): Ask SubmissionAI, with Chats beside it while the account
  has any; then Recent (`RecentRow`), history's latest of every kind with the latest chats, five
  as chips in the dock and eight as the app's low cards on the results page, a visit or a search
  forgotten from its own x, the reading and searches with Clear, or those and every chat, and the heading's chevron to History. It stands in the
  site search's dock, before the scope's example queries, and on the results page with nothing
  searched, where an Explore grid of topics, themes and figures in a random order follows
  (`SubjectGrid`). The Quran reader's own dock opens on the way to ask alone, above its
  examples.
- **Ask SubmissionAI** raises the chat over the page it was asked from, in the scope it was
  asked in (`ai.md`, Chat).
- **Relevance.** Results are ranked by what a passage means as well as by its words. The
  `search` task of the ai service embeds the query, keeping the vectors of the last thousand
  queries, and calls `search_library`. Each source gathers the nearest passages by meaning and
  the best by words. The word half wants any of the words and ranks a passage holding all of
  them first. Passages are gathered into their documents: a recording comes back once with the
  minutes that answer the query, an issue with its pages, an appendix with its book pages, each
  place's window of text with the words it matched marked (stems included). A verse is a
  document of its own. It reaches the listed public Library works allowed for AI use, whoever
  asks. Without the embedding it ranks by words alone.
- **A remembered line.** A query of three words or more that reads as a line rather than a
  question (`search_line`: nothing excluded, no question mark and no opening as a question
  does, unless it is in quotation marks) puts every document whose text holds it word for word,
  case and punctuation aside, before every document that does not, and shows that place.
- **Scoring.** A sura the query names by title leads everything, as its own set (`chaptersNamed`
  in `@ws/quran`), and under Everything the topics, themes and figures the words name, three at
  most, stand beside it in Best matches (`topics-named.ts`). Then each passage scores on its
  nearness in meaning (cosine similarity, one measure across every source), then on how strongly
  it holds the words for its length, a quarter of that and a little more where it holds every
  word asked for, a tenth where it holds only some; times the fourth root of its shelf's weight
  and its quality. A document's second place adds a tenth. The introduction and appendices count
  a tenth more (`SEARCH_PRIORITY`). Words that are not a question put the documents holding
  every one of them before those matched by meaning alone (`p_whole_first`). Among those
  documents the sources take turns: each further one of a source counts 0.96 of the one before
  (`SOURCE_TURN`). A scope gathers up to thirty of each source before it is cut to thirty. In a
  scope's one list a verse leads where it comes within `SCRIPTURE_LEADS_WITHIN` of the closest,
  and no appendix stands ahead of the first verse (`order.ts`).
- **In stages.** A search is done in front of the reader, the same on the site's results page
  and in the Quran's sheet. While it runs the row of filters stands at once, each place a chip
  pulsing in turn over three placeholder results (`SearchingPlaces`); once it is in, each chip
  settles to its filter and a place that found nothing leaves. The stages ("Searching", "Still
  searching" past three seconds, `SEARCH_STATUS`) are said to a screen reader alone. A failed
  ranked search says "Matches by meaning are unavailable right now" where the word matches are
  in and "Search is unavailable right now" where nothing is, in the results' place as the
  site's empty state with Try again, as every failed read is said. A read still out at 15
  seconds counts as failed and stops, on every platform, so a connection that trickles ends in
  Try again rather than placeholders that never leave. The results wait up
  to 1.2 seconds from the start for the overview, so one written ahead arrives with them; one
  still being written keeps its place beside them until it comes (on a phone it unfolds over
  them), and one with nothing useful to say gives the place back. A search that found nothing is a state of its own (`WaysOn`): what was searched and
  where, then Ask SubmissionAI and, when narrowed, Search everything, and beneath them each word
  on its own, or for one word a search the scope is known to answer, never a verse key.
- **Results.** The site's results page is `/search?q=`, with `in=` for a scope past Everything.
  On both pages the results start at the page's leading edge, under the filters, and the overview
  stands beside them at the trailing side, holding still as they scroll (`.results-layout`), so
  the first result is at the top of the page. On a phone the overview stands over the best matches
  alone, so a set chosen opens on its first result. In the Quran's sheet the page takes the bar's
  width for it (`data-sheet-wide`). Works the query names lead a Library section; under
  Everything they follow the results, under their title, and in the apps they are a shelf first.
  Best matches under Everything is organized: the closest result under Top match, then each body
  that answered under its own title, the one with the closest result first but Scripture first
  where its best comes within `SCRIPTURE_LEADS_WITHIN` of the closest, each with its best two
  past the top match and a button to that body's filter ("All of Books"). The Quran's verses are
  a set apart from its introduction and appendices. In a scope it is one ranked list of up to
  thirty. The results load in the browser from the ai service, so each reader is held to their
  own share of the day; the browser may keep a search ranked by meaning five minutes, and one by
  words alone is `no-store` (`ai.md`). Places of one document that repeat each other's words, since
  passages overlap, are shown once.
- **Filters.** One row (`ResultFilters`) chooses one set at a time: Best matches, the default;
  then, under Everything, each body of material that answered, with the introduction and
  appendices following Scripture; then, in the Quran's sheet, each set of the word search that
  found something (Verses, Subtitles, Footnotes, Introduction and appendices), with the order at
  the trailing end. No count stands beside a filter and there is no All. Choosing a section
  searches it whole in place, its few from Best matches shown until the rest arrive; Scripture
  opens the Quran's own search. On the site's page the row stands in the header, under the
  query (`FiltersSlot`), and scrolls away with it; in the Quran's sheet it stands over the results
  and the overview, pinned at the sheet's top (`.results-bar`). A search with one set has no row.
  A search narrowed to one sura, or with no AI service, shows the word search's own row without
  Best matches.
- **One card.** Every result is the same card (`ResultItem`), read top down: what it is after
  the glyph of its kind, and beside it where it belongs or who wrote it (a verse's sura, Footnote
  and its sura, a book's author), then each passage it found. A verse is
  its whole text. Any other passage is the sentences around its first match (`contextSpan` in
  `@ws/quran`, through `matchWindow`), then its page where it has one. Nothing is set in capitals
  or in the book's voice. A source is one result however many of
  its places matched. The card opens its first place, its link named for a screen reader
  (`RESULT_ACTIONS`), and a later place that goes elsewhere opens from its own words. The
  kind (`ResultKind`: verse, subtitle, footnote, the introduction or an appendix, recording,
  newsletter, book, blog post) gives the glyph, the verse its face and a recording's transcript its slant; it
  is read from what was found, so another blog or book needs no change. The More menu (`ResultMenu`) holds a verse's
  own actions, or for any other result Open, Copy and Share.
- **Choosing results.** Select results, in the Quran's sheet menu on the site and in Search's
  bar in the apps, chooses any result, not verses alone: a verse, a subtitle, a footnote, a
  passage of the introduction or an appendix, and every other kind the ranked search finds. Each
  card's check stands in place of its menu, and a press anywhere on it chooses it; a result's
  menu holds Select to begin with it. Copy, Share, Text and Ask take them as one text
  (`selectionText` in `apps/web/lib/reader/selection.ts`, `ChosenResult` in the apps): the
  book's own first in its order, a subtitle before its verse and a footnote after it, then every
  other passage under its title in the order it was chosen. Ask is a verse's chat for one verse,
  else a question naming each ("Explain verse 2:255, the footnote to 2:255, and Appendix 1, ...").
  The count says verses while only verses are chosen, else how many.
- **Where a result opens.** In place, as a sheet over the results: a verse as its sura at the
  verse, the introduction or an appendix at the block that holds what matched (`resultSheetHref`
  in `apps/web/lib/reader/verse-link.ts` outside the reader). A recording opens on YouTube at
  its minute and a newsletter page on Masjid Tucson, in a new tab.
- **The Quran's results.** A search in the Quran is the same on the reader's own page
  (`/quran/search`) and on the site's (`/search?in=scripture`), in twelve languages, the
  reader's settings riding in either address: the overview, the closest matches by meaning, and
  every match of the words under Suras, Verses, Subtitles, Footnotes and Introduction and
  appendices. A search narrowed to one sura shows no closest matches and no stages. A verse key
  or a sura number goes straight to the reader, and a range or a list of references ("2:255-260",
  "2:3, 8:4-5") to the reader's page, which reads them out as passages. A key past its sura's
  end ("9:130") is the sura.
- **Verse search.** `search_quran` finds verses, subtitles or footnotes (one segment a call) in
  a translation where every word appears, best first: 100 when the whole phrase appears, plus 10
  for each time a word of two or more letters stands whole. A word in quotes stands whole: a
  quote opening a word means it begins a word of the text, one closing it means it ends one, so
  "read" does not find bread. The app's offline copy (`LocalSearch.swift`) reads quotes the same
  way. Both sides are folded by `search_fold`: curly quotes and apostrophes read as straight
  ones, and the Turkish dotted and dotless i as i. A query's first twelve words are read.
  The fold is one everywhere, held to shared cases (`packages/reader/src/search-fold.json`): the
  database's `search_fold`, the site's highlighting (`foldForSearch` in `@ws/reader`) and `fold`
  in both apps' offline search and query (`LocalSearch`, `SearchQuery`). The replacements come
  before lowercasing, since lowercasing İ alone gives an i with a combining dot, which matches
  nothing the database folded. For the same reason no client lowercases a query before the
  search: the site sends its words as they were typed, for the database to fold (`search` in
  `packages/quran/src/client.ts`), and both apps fold theirs (`SearchQuery.words`), which the
  shared cases hold them to.
- **Appendix search.** `search_quran_documents` finds blocks of the introduction and the
  appendices where every word appears, in reading order, from each block's generated `plain`
  column. Matches are in English whatever the primary language, are left out of a search
  narrowed to one sura, and open the document at the block (`?block=`).
- **Exclusions.** A word the reader excludes ("mercy -anger", `-"two words"`) rules out every
  passage holding it, in both halves of the search, and is never marked.
- **Loading.** The first time search opens on a page, every target loads its lists in the
  browser, once. A target that fails is left out of the options and asked again next time.
- **Scale.** The reader's search is one SQL call over the library's indexes plus one embedding.
  Each passage carries its source (`ai_passages.source_id`, set by a trigger), so each source's
  nearest passages come from the HNSW index. A body of material joins by becoming a library
  source (`ai-library.md`) and a section. The Quran's word searches scan the folded text of
  every row, which a much larger text would want a trigram index for.

## What it stores

- `quran_document_blocks.plain`: a generated column, the block's text without emphasis
  (`document_plain`). It follows `content`.
- The site search stores nothing, and the web service keeps no search results past the request
  that asked. The ai service holds the vectors of the last thousand queries in memory.

## What it touches

The Quran reader and its dock (`quran-reader.md`, `dock.md`), the introduction and appendices
(`quran_documents`, `quran_document_blocks`), the AI library and its index (`ai-library.md`), the
ai service, the overview and the chat (`ai.md`), the navbar.

## Decisions

- 2026-12-29: A query's words are folded, never lowercased first, on the site and in both apps.
  Each lowercased what was typed before the search read it, so a word typed with a capital İ
  (İbrahim, İsa) found nothing in the Turkish text, on the network and offline, while the same
  word in small letters found its verses. The fold itself was held to the shared cases; the
  words made from a query were not, and now are.
- 2026-12-24: At the owner's request, the site's Recent is never seen as addresses. A work stood
  under its address until its title was read, each time the panel opened. The row now waits for
  the names it lacks, and names read once are kept, so later openings show it whole at once. They
  are read shortly after a page has opened, ahead of the search.
- 2026-12-19: At the owner's request, on every platform, every kind of result can be chosen in
  Search, joined after the verses in a logical order, where Select chose verses alone.

- 2026-12-18: At the owner's request, on every platform, a recording's transcript in a result is
  italic, as words spoken, and a footnote's words stand upright as every other passage does.
- 2026-12-17: At the owner's request, the results page's filters stand in its header under the
  query, where they had been a pinned band of their own beneath it. They are no longer pinned on
  the page; the Quran's sheet keeps its pinned row.
- 2026-12-16: At the owner's request, a bar's search is a button that opens the site's search on
  that page, in place of a field in the bar that crowded the breadcrumb and dropped a list of its
  own. It replaced the Library's round button at the foot, the field in Communities and on a
  topic's page, and Music's. In the open panel the field is a plain fill: floating glass inside
  the panel's glass drew a blurred strip along its top.
- 2026-12-16: At the owner's request, results start at the page's leading edge with the overview
  beside them, where it had stood over them and left the first result at the foot of the window;
  and every result is one card. The introduction's and the appendices' results had kept the serif
  and the small capitals their pages gave up. On iOS and Android the cards changed the same way,
  a footnote taking a head of its own; their overview stays over the results, as on a phone.
