# Offline

The apps read the Quran, the Library's catalog and the communities from the phone, and the network
only keeps the phone's copy current. Update this file in the same change that makes it stale.

## What it is

Content that is the same for everyone travels as versioned packs that each app imports whole into
its own database, so a phone with no connection reads, browses and searches the Quran, walks the
Library up to a work's files, and lists the communities. What needs the network says so: a
recitation, a track, a Library file or recording, SubmissionAI and the search's overview and
ranking by meaning. Every shape that crosses the wire is in the shared contract, so the Android
app implements the same thing against the same server.

## Where it lives

- Contract: `packages/db/supabase/functions/_shared/contract/packs.ts` (`PACK_IDS`, `PACK_FORMAT`,
  `PACK_TABLES`, the manifest, the pack's lines), which the apps follow.
- What each pack holds and how it is read: `packages/db/src/packs.ts` (`PACKS`, `packManifest`,
  `buildCurrentPack`).
- Versions: `content_revisions`
  (`packages/db/supabase/migrations/20261214120000_content_revisions.sql`), each content table's
  revision and its newest change in the content change log.
- Routes: `GET /api/packs`, the manifest (`apps/web/app/api/packs/route.ts`), and
  `GET /api/packs/<id>?v=<version>`, one pack (`apps/web/app/api/packs/[id]/route.ts`), both
  through `apps/web/lib/quran/packs.ts`.

## How it works

- The packs: `quran` (every sura, verse in every language, the words, footnotes, subtitles,
  verse notes, the introduction and appendices, the published reciters), `library` (shelves, the
  catalog, each work's resources, topics and where a work of scripture is read, and the counts the
  shelves and topics show), `community-reference` (the areas of the world and the kinds of
  gathering, a pack of their own because an app holds a pack to its tables, so a table added to
  `communities` would have an older build refuse the whole pack), `communities` (the published
  communities, their meetups and places, and the online groups) and `library-text` (every visible work's text). The people to contact
  stay online, read as the public reads them (`Backend.reader`), never kept on the phone.
- A pack is read through the public key, so it holds what a stranger may read and nothing more.
  A signed-in reader who may see more (a private source) sees it online.
- A pack's version says what its bytes are: the newest change among the content tables it depends
  on, the id of that change in `content_changes` (time ordered), and the sum of those tables'
  revisions, which `content_revisions` answers without showing what changed, then a dot and a
  short hash of the pack's definition (its sources
  in `PACKS` and the format), so a change to the columns or tables a pack reads makes a new
  version though no row changed. Every source names the columns it sends, checked against the
  generated types, and a pack carries those alone (`packTable`): a column a migration adds reaches
  a phone only once it is named there, which is a new version, never new bytes under a version a
  phone already holds. An edit in Studio, on the dashboard or through
  `pnpm db prod:run` is logged there, so it reaches the apps with nothing more to do.
- A table's revision is raised once in each transaction that changes it, on its first changed
  row, by `<table>_raise_revision` (`raise_content_revision`), even with the change log paused.
  The raise holds the table's revision row until the transaction ends, so a second writer to the
  table raises it only once the first commits: every commit moves the version. The change id
  alone did not, since an edit takes its id as the row changes, and one that took its id first
  and committed after a later edit left the newest id where it was, one version naming two
  contents. The id stays in the version so one is new after a restore takes the revisions back.
- A pack is read in many statements, so its version is asked before and after they run; one whose
  content changed between them may hold rows of both, and is built again, up to three times, then
  fails rather than go out under a version it is not (`buildCurrentPack`). Each table and each
  function's answer is read in pages against the count the same read gives, and a pack that holds
  fewer rows than its source is refused, so a server's page cap can never send a whole-looking pack
  with part of its book missing; the phone keeps the pack it has.
- The manifest lists each pack, its version and its path, which carries the version. The web
  service asks the versions at most once a minute and keeps each pack's newest build gzipped in
  its one process, so an app's download reads nothing of the database. A pack asked at its current
  version answers with an immutable cache header. Any other version, or none, answers 409 with the
  current version's path and is never kept, so an address never takes on other bytes; an app that
  meets it asks the manifest again on its next check. A CDN cache rule on `/api/packs/*` would
  take the downloads off the process when that is wanted.
- A pack is lines of JSON, kept gzipped and sent as plain text that the framework compresses
  for a client that takes it (it drops a handler's own `Content-Encoding` and `Content-Length`,
  and compresses only a type it knows as text): a header line naming the format, the pack and its version, then
  for each table a line naming it and its columns, then each row as an array exactly as wide, and
  last an end line with each table's row count. An app imports it as it reads it, each table
  into a new copy that replaces the old one whole, so a screen never sees half a pack.
- Built locally, the Quran is 12.7 MB gzipped, the Library 0.5 MB, the communities 3 KB, and the
  Library's text 15 MB, which takes about 40 seconds to build the first time.

## On the phone (iOS)

- The sync (`apps/ios/WikiSubmission/Offline/Packs.swift`): at launch and each time the app
  comes to the front, in the background, the app reads the manifest and takes each pack whose
  version differs from the one it holds, in `PACK_IDS` order. A check that took every pack it
  needed is not repeated for two minutes in passing, so a community added on the site reaches
  the app soon; one that missed a pack runs again on the next coming to the front. A reader who
  turns to what a pack carries is checked for at once, whatever the two minutes, which then
  count from that check (`Packs.engaged`): each time a screen that shows a pack comes into view
  (`readsPacks` in `Design/Surfaces.swift`: Communities, a community, a vicinity, the Library's
  front, a shelf, a work, a sura, with Explore and the Quran tab), and as a row of Explore's is
  worked (Physical or Online, a region folded, See all, either search), since the app may stand
  in front on one page long past the last check. Those screens read again when a newer copy of
  their pack lands (`Packs.changed`), and a pull to refresh checks at once (`Packs.refreshNow`)
  before it reads again. A newer Quran pack is read again as it lands: the sura that is open,
  and the sura names, reciters and documents the app holds in memory, which had kept a corrected
  title until the app was closed. So is a newer Library pack: the Library's front, the shelf
  open, a work and Explore's Library rows. Android does the same (`LibraryReads.revision`). The
  site keeps its manifest a minute, so an edit made within the last minute may wait for the
  check after. The Library's text is
  fetched only off cellular and outside Low Data Mode, and waits for the next check otherwise. A pack is read as it is sent, a line at a time from the
  downloaded file (the gzip is undone by the HTTP layer, which the answer's
  `Content-Encoding: gzip` tells it to), each table into `<table>__new` in batches, then swapped in with its
  indexes, its Boolean and JSON columns noted in `pack_columns` and its version in `packs`, all
  in one transaction.
- What a pack must be before it is kept (`PackReader` in `PackImport.swift`): the header of this app's
  format, naming the pack and the version the manifest named; each table one the pack carries
  (`PACK_TABLES`), once, its columns each named once; each row exactly as wide as its columns;
  then the end, whose counts match the rows read and whose tables are every one the pack carries,
  and nothing after it. A line over 8 MB or a pack over 200 MB is refused. A pack refused, or one
  that stops short of its end, is rolled back, the phone keeps the version it held, and the check
  counts as incomplete, as does a manifest that lacks a pack or names a path off the site.
- The connection (`Offline/Connection.swift`): the system's path is watched from launch, so the
  app knows it has no connection before a read fails. While there is none, a read with a copy on
  the phone answers from it without asking (a kept answer, a picture, and the Library's store for
  a signed-in reader, who otherwise asks the network first). When a connection returns, or a
  costly one gives way to Wi-Fi, every screen that failed to load reads again by itself
  (`LoadState`), the packs are checked whatever the interval, the account is synced again where a
  step had failed or a bookmark or favorite is waiting, and waiting history goes up. A read that
  failed for the connection says so in the app's words (`loadMessage`) rather than the system's.
  The path says a network is there, never that the site answers, so each read still handles its
  own failure.
- What the phone holds, said in Settings (`PackStatus`): one Offline row with how much is ready
  (Ready, Downloading, Waiting for Wi-Fi, or how many of the four), opening a page of each: the
  Quran, the Library, the Library's texts and the communities, each On this phone, Downloading,
  Waiting for Wi-Fi or not here yet, with what always needs a connection beneath. Where the Library's texts
  wait for Wi-Fi, Download now takes them on cellular (`Packs.refreshNow(anyNetwork:)`).
- Shared with Quran Study: `PackImport.swift` (the contract's format and tables, the import and
  `PackReader`) and `ContentDatabase.swift` are also compiled into `apps/study/StudyContent`,
  which keeps the `quran` pack alone in a file of its own (`docs/Features/quran-study.md`). They
  name nothing of this app's: its address, its preferences and its sync stay in `Packs.swift`.
- The store (`ContentDatabase.swift`): one SQLite file, a reader for the screens and a writer for
  imports. `ContentDatabase.local` answers a read from it where the pack is held and gives way to
  the network where it is not (a first launch before the sync) or the read fails.
- What reads it: the suras, verses in every language, words, footnotes, subtitles, verse notes,
  reciters, the introduction and appendices, a verse's sheet and the bookmarks' texts (`quran`);
  the Library's sections, counts, shelves, works, resources, topics, where a work of scripture
  is read and the search's scopes (`library`); a work's text (`library-text`); the communities
  with their meetups and places, the online groups and the onboarding's choice of community
  (`communities`). A signed-in reader of the Library is read from the network first, since the
  pack leaves out what only they may see, and from the store when the network fails or has not
  answered within six seconds (`ContentDatabase.patience`), so a request that never answers
  never holds a screen.
- Search (`Offline/LocalSearch.swift`): the verses, subtitles, footnotes and the introduction and
  appendices are matched on the phone as `search_quran` and `search_quran_documents` match them
  (folded text, every word, the phrase first, then whole-word matches, then the book's order);
  passages by reference read the store. The ranked search and the overview stay online; with no
  connection under Everything, the word search stands in. A ranking that failed says nothing
  while word matches stand: Best matches is left out when it holds nothing, and the first set
  with results is shown.
- What stays online: recitations and music, a Library file or recording, SubmissionAI, the
  ranked search and its overview, community contacts and the people to ask in an online group
  (left out with no connection), a picture never seen before, and everything an account keeps
  beyond its bookmarks, favorites and history, which the phone holds.
- What is kept (`Offline/Kept.swift`): reads the packs do not carry but a screen needs to open,
  the last answer as JSON in `Application Support/WikiSubmission/Kept/`, given back when the
  network fails: Explore's day and suggestions, Music's tracks, genres and artists, and what a
  reader has opened before of a sura's or a document's overview, a root's study and the pages of
  its verses read, a Library topic's page and a work's record (its standing, editor, articles and
  credits). What a signed-in reader read of the Library is kept apart, under the account
  (`Kept/Account/<id>`), never given to a guest or another account and removed at sign-out, since it may hold a private source; the account's
  profile is kept there too (as `profile`), shown at launch before the sync reads
  it again, and a sync that misses it leaves the copy shown and the step failed. Music's catalog
  and the day's verse and questions are read once a launch and again each time the reader turns
  to them, with no interval to wait out: the catalog as the Music tab comes into view
  (`Music.engaged`), the day's as Explore or the Quran tab does (`Suggestions.engaged`), where a
  new day's questions are dealt in place of the ones standing and its verse goes on to the
  widget. A read again that fails leaves what stands. A copy not
  written again in 60 days is removed at launch. A track tapped with no connection pauses rather
  than seeming to play.
- Pictures (`Offline/RemoteImage.swift`, called as `AsyncImage` is): a picture seen before shows
  with no connection from the phone's HTTP cache, however old its copy; `AsyncImage` asks the
  server again once the copy's hour is up and draws nothing.

## On the phone (Android)

- The `quran`, `library` and `library-text` packs; Communities reads the network, so it has no
  check to wait for
  (`apps/android/app/src/main/kotlin/org/wikisubmission/android/offline/`). `Packs.kt` checks
  the manifest at launch, on coming to the front and when the connection returns, at most once in
  two minutes after a complete check, and at once, whatever the two minutes, each time Explore,
  the Quran's front, a sura, the Library's front, a shelf or a work comes onto the screen
  (`EngagesPacks` in `app/AppRoot.kt`, `WikiSubmissionApp.packsEngaged`), and takes a newer
  version; `PackReader.kt` holds it to the
  contract as the iOS app's does; `ContentStore.kt` keeps it in `no_backup/content.sqlite`, each
  table swapped in whole in one transaction, its Boolean and JSON columns noted in
  `pack_columns`.
- The screens' reads are PostgREST's, answered from the store first where the pack is held
  (`PackedTables.kt`), and from the network where it is not or the read fails, so a screen is
  the same either way. `quran_chapter_words` and the word search (`LocalSearch.kt`) are worked
  out on the phone as on iOS. The day's verse, recitations and everything an account keeps stay
  online; bookmarks are kept on the phone (`LocalStore.kt`).
- Music's catalog is read once a launch and again each time Music's front comes onto the screen
  (`MusicCatalog.engaged`), as on iOS. The day's verse is read each time its card is shown.
- Settings has the Offline row (Ready, Downloading, Not downloaded yet, Needs a connection), with
  no page behind it while there is one pack.

## What it stores

On the server, nothing new: the packs are built from the content tables and kept in memory. On a
phone, each app's own database holds the packs' tables under their own names and the version of
each pack it holds; on iOS, `Application Support/WikiSubmission/content.sqlite`, and the kept
copies beside it in its `Kept` folder, a signed-in reader's in `Kept/Account/<id>`; on Android,
`no_backup/content.sqlite`.

## What it touches

The content tables and `content_changes`, the web service, and each app's reads of the Quran,
the Library and the communities.

## Fields a pack carries beyond what a screen shows

A pack holds what a stranger may read, but a field public on the site is not for that reason worth
keeping on every phone for as long as the pack stands. What each pack carries that the apps do
not show, and why it stays for now:

| Field | Pack | Read by the apps | Lifetime on a phone | Why it stays |
| --- | --- | --- | --- | --- |
| `library_catalog.ai_allowed` | library | Both | Until the next Library pack | Says whether a work can be asked about |
| `locations.email`, `phone`, `instagram`, `website` | communities | Both | Until the next communities pack | A meeting place's public contact, shown on its community's page; a removed one leaves at the next pack, and an installed copy cannot be called back |

A field goes from a pack once no build in use selects it by name, since a pack read that names a
column the pack lacks fails over to the network. `extraction_error`, `attention`, `ai_weight` and
`ai_enabled` went on December 14, read by neither app and, per Sarim, by no build still in use. The
contacts of people stay out of the packs altogether, read online as the public reads them.

## Decisions

- 2026-12-23: The pack's import and `PackReader` moved out of `Packs.swift` into
  `PackImport.swift`, and the store takes the file it opens, so Quran Study compiles the same two
  files and no second importer is written. Nothing of what the app does changed.
- 2026-12-14: Measured before changing how packs are served: production's packs are 17.2 MB
  gzipped (Quran), 1.17 MB (Library), 7.7 KB and 1 KB, with 0.7 to 2.2 seconds to the first byte;
  undoing the kept gzip and compressing again per request runs at about 239 MB/s of text, so it is
  not what a slow download waits on. A download's speed could not be measured from a connection
  that took 147 KB/s from Cloudflare itself. Publishing packs ahead to Storage waits on a measure
  from a fast connection. A Cloudflare cache rule now keeps the versioned pack addresses
  (`/api/packs/<id>?v=`), which never hold other bytes, as the origin says (immutable for a year),
  so a repeat download is served from Cloudflare, not the web process; the manifest and a refused
  version are never kept.
- 2026-12-14: On iOS a signed-in reader's kept copies (a topic, a work's record, the profile) are
  filed under their account (`Kept/Account/<id>`), and each read takes its owner as it starts: an
  answer that lands after a sign-out or a switch of account is neither kept nor shown, where it
  had written itself back into the folder the sign-out had just cleared. Copies an older build
  kept with no account go at launch. Android already checks the profile's owner.
- 2026-12-14: A pack's version carries the sum of its tables' revisions beside the newest change
  id (`content_revisions`), so a commit that lands after a later id still moves it. The version
  stays an opaque string to both apps.
- 2026-12-14: The Library pack is versioned by `library_topic_passages` and
  `ai_position_evidence` too, which `library_topic_counts` reads: a figure's first passage, or the
  last evidence of a position withdrawn, had changed the answer without a new version. A pack read
  short of its source's count is refused rather than sent. iOS lists a theme or a figure with
  passages alone, offline and online, as the site and Android do; Android reads the subjects from
  its pack when offline.
- 2026-12-11: Turning to what a pack carries checks at once, past the two minutes, and the two
  minutes count from that check, on both apps. A community listed on the site had waited for a
  pull where the last check in passing was recent: the screens asked as they opened but kept to
  the interval. Sarim asked for the same of the other synced data, so the Library's and the
  Quran's screens ask as the communities' do. What is read once a launch and has no interval to
  cut short (Music's catalog, the day's verse and questions) is read again as its page comes
  into view, which Sarim asked for next. No least time stands between two such reads.
- 2026-12-10: The account's profile is kept on the phone on both apps, so a signed-in reader's
  name, picture and role show with no connection: on iOS with the account's `Kept` copies, on
  Android sealed in the vault beside the session, under its owner's id.
- 2026-12-10: Android takes the `quran` pack and answers PostgREST's reads from it as SQL, so its
  screens read one shape online and off (`docs/Features/android-app.md`).
