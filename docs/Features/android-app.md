# Android app

The native app for Android phones, written in this repository beside the iOS app. Update this
file in the same change that makes it stale.

## What it is

A Kotlin and Jetpack Compose app for Android 8 and later. It is public on Google Play as
`org.wikisubmission.app`, and 1.0 is the oldest build that must keep working: what a shipped
build reads from the database is not internal (`AGENTS.md`, Project stage). It began as one
reading flow, whole: a verse link opens the sura at the verse with no account, a tap on a verse
raises its sheet, Bookmark keeps the verse on the phone, and Bookmarks lists it after the app is
closed and opened again. The Quran's front opens as the iOS app's does, the day's verse and the
sura being read on its cover, then every sura on a shelf, and opens the same reader; the
system's Back returns to where the reader came from. The rooms stand behind the iOS app's tab
bar, Explore first, and all five are built.

It is to hold everything the iOS app holds, sign-in included, with the iOS app's look and
experience built natively, so that the platforms stay one product and a feature needs no
handling of its own on each. The iOS app is the model for what a person sees and can do, the
site and the feature documents for what a thing means and is called, and Android for what the
system itself owns. How a screen is decided is `docs/Rules/android.md`.

What it has, against the iOS app:

| | Android | iOS |
| --- | --- | --- |
| The frame | The five tabs floating as on iOS 26, each room's title with Search and the avatar, which opens Settings; the bell for Notices in Explore, the Quran and Practices, its red dot while something there is unseen; History in the Quran's and Search's bars, SubmissionAI in Search's | The same |
| Explore | The greeting for the hour typed over the turning globe, once a launch; the Final Testament with Chapters, Appendices and Explore as chips, the suras' order, the languages, Bookmarks and Random, the day's row and Recent; Communities, nearest first, with its groups online; Topics, the directory's first 48 in three rows of small tiles with a shuffle; the Library's shelves with its search; the work's card on a window's light, Donate, Contact, Share, Review (Google Play's page) and the version; SubmissionAI's card with questions to ask drifting under it; what it opens on its own stack | The same |
| The Quran's front | Chapters first, a shelf of rows with their covers, five to a column, in the book's order or as revealed; beneath it the languages read (raising their sheet: the translation, more translations, what each verse carries, and a preview of 2:20), Bookmarks and Random; the Daily reading's card (opening the Daily reading, Learn the day's study, Flashcards its deck), the day's verse, where the reader is on its cover; Recent; Appendices as cards in wider columns; each heading opens its shelf whole in a sheet, found by number or name; Explore, two dozen subjects drawn on toned tiles, shuffled, and every subject found by name and kind; Ask SubmissionAI last, the deck's cards each with Ask | The same |
| The introduction and appendices | Each on its cover, its title opening every document, "Appendix 19 · 12 min read"; headings, prose with its citations aside, display lines, lists with their dot leaders, quotes, notes between rules, tables ruled and scrolled where wide, figures (inverted in dark), dividers; the document before and after at its foot; the bar keeps an appendix and shares it, and its More holds Overview (the chat opened on the question the document's written overview answers, as its answer) and the printed PDF, each where there is one; a link lands on a block; the list of every document | The same |
| The reader | The sura's cover at its head with its name, which opens every sura, and its facts; verses in any of the twelve translations, with other translations beneath in the order chosen, then the Arabic, its words and the transliteration, subtitles and footnotes each a switch; the Basmalah, the sura before and after; the bar's title with the verse reached opens every sura; its menu keeps and shares the sura and holds the languages and what each verse carries; every sura named in the translation read; Reading, the sura as a book in paragraphs, justified and hyphenated, in a translation or the original Arabic, a verse opened by a tap on it, with the Arabic, its transliteration and other translations set beside each paragraph where chosen (under it on a phone, in facing columns from the wide breakpoint's width); the verses a footnote cites open their sheets, from the reader and from a sheet, and the appendices and the introduction it names open in the app; Listen in the bar, the verse recited washed and followed, on into the next sura, and once the page is taken elsewhere by hand, the way back to it at the foot; the sura's first paragraph with its initial dropped, the opening lines in small caps; Select in the menu, verses chosen by a tap with the tab bar stepping aside, then copied, shared, read as text or asked of SubmissionAI; a verse card's long press, its menu (Copy, Share, Bookmark, Recite, Text, Ask, Select, About); the sura before and after at the foot as glass steps; the menu's Book, the whole Quran as a PDF in the edition the choices name, fetched once per build and kept, read in a sheet and shared; Ask in the menu, a chat about the sura | The same |
| A verse's sheet | Its key over its sura in the bar with steps through the sura; Read in Sura, Recite, Copy, Share, Bookmark, Ask; a switch, kept, between the verse as the reader's card sets it and word by word; Related verses, each opening its own sheet; Topics, each running its search; a word's glance and its root's sheet; Text, the words Copy takes as plain text to select from; a verse that is not in the book said so | The same |
| Search | Its own room and stack: the field under the title, the recent searches, Explore's subjects as the Quran tab shows them, and a few to try, what the words may mean as they are typed; a verse, a sura or an appendix named outright opens, several references set out as passages; the Library's ranked search in Everything or a section, with SubmissionAI's overview over the results (its sources, its citations opening a verse's sheet, and Ask a follow-up opening the chat on it), held back for the overview's grace; Select in the bar while the results hold anything to choose, choosing any result from any set (`ChosenResult`), with the count and Done in the bar and Copy, Share, Text and Ask at the foot; a verse's long press, its menu (Copy, Share, Recite, Text, Ask, Select, About), and another result's (Open, Copy, Share where it lives on the web); Best matches (the works and suras the words name, the topics as tiles, the top match and each body's best few with All of it), each body searched whole with More in it, a section's way back to everything as the first chip; in Scripture, and in place of the ranked search with AI off or out of reach, the Quran's word search in the translation read, as Verses, Subtitles, Footnotes and Appendices, in relevance or verse order; with AI off, AI overview in the accent turning it on; nothing found as a state with its ways on; a result opens the reader, the document or the work within Search; Ask SubmissionAI as a card first on the idle page and as a row while words are typed, a question's first | The same, with the places searched pulsing while a search runs, and Explore's subjects, bookmarks and communities under the idle field |
| Recitation | The reciters under their languages in the reader's menu and the player, the one chosen in the accent wash, each with an info button that raises the reciter's own sheet (portrait, Play, language, a bar of what is recorded, and the suras of one in progress to play from); the mini player over the tab bar, its ring the sura's progress, the reciters a glyph away left of play; Now Playing opening on the sura's Verses lit as they are recited, then the scrubber, back and on, Verses, the reciter, Repeat the sura and Open in reader; a voice still being recorded marked by an In progress pill; the phone's media controls and lock screen; a verse not yet recorded passed over out of sight and named in front, with Browse All of what the voice has recorded, which plays it and opens the reader where it starts; the way back to the verse recited, or to it in another sura, which opens the reader there | The same, with AirPlay, the sheet tinted with the sura's tone, and the music and library players |
| Bookmarks | Verses, suras and appendices, kept on the phone and, signed in, on the account, by period; a note and tags on each, written from the row's menu, the note under its rule and the tags as chips; found by words, note or tag, and narrowed by kind and tag; More selects some or all of those shown to delete together, once asked; the sheet raised on a bookmark just added, from a verse's sheet or menu, a sura's menu, an appendix or a work, Close at its head and a row opening it on the stack beneath | Every kind |
| Communities | Every community by region, nearest first from the city kept, on its picture shaded by the picture's own light; a vicinity's members as one card; the search over them with its chips; Physical and Online; the full list; a community's page with its gatherings, soonest first and counted down, in its time and yours, the places (exact or approximate, with Google Maps and Copy address), the contact persons, its groups online and the communities also nearby; a vicinity's page with its members, its agenda and the communities also nearby; a group's page with its request to join; Yours, kept on the account; a gathering timed by the sun counted from the sun at the community's place, with the clock time it next comes to ("4:52 PM on Friday, December 18"); the day's prayer times there, folded, on its clock; Help with this listing, folded, and the pencil in the bar: Request to manage with an optional note, Suggest a change, Requested with Withdraw request, and for someone signed out the way to sign in; the listing notice; a vicinity's page closing on Help with these listings, folded, each place's rows under its city; the editor for those who manage a community: its name, its words and whether it is public, its gatherings (when, on the clock or by the sun, where, the link, tags and notes), the people to reach and its places, a new place found by its address, each saved through the site | The same, with Apple Maps, the town drawing behind the page |
| Practices | The day's head typed over the dawn in the amber, the bar from the moment it is to the next, today's five prayers (the next 30 days a sheet away), the city with Use live location and the midpoint's line; Prayer direction (the bearing by the Worldwide or North American method, the dial turned by the phone's compass and felt at each mark, the map turned as the phone is held), Fasting (where the month stands, its first and last fast, the Night of Destiny, every day from dawn to sunset), the city on the map, a Submitter's community, the afternoon's method, Any place, shared as the site's page, and at its foot the way to the Prayer times widget (Add where the launcher takes one) while none is placed, closed for good with its X | The same, with How to pray |
| Widgets | Prayer times on the Home screen (`features/practices/PrayerWidget.kt`): where the day stands with the bar and its two times, and at four cells wide the day's six times beside it, as on iOS; drawn each minute, light and dark; a tap opens Practices | The same, with the three Lock Screen sizes |
| Settings | The account (the picture or monogram, the name, the address with its provider, a role above member, Name, Religion, a Submitter's Community, Member since) or the ways in; Practices, the city; Notifications (Prayer times with Remind me, Fasting, Daily verse, Announcements, an account's Contributions, Sound, an account's Emails, Pause all, or Allow notifications with Emails beside it); the Sound page, the phone's own and the app's six, each heard as it is chosen; the Emails page, each kind of email a switch, the account's address beneath; SubmissionAI, turned on or, once asked, off; Offline; About (the version, Contact, the privacy policy, the terms, the website), Support us (Share the app, Donate), Sign out, Reset app and Delete account; the picture's editor from the pencil on the picture (a made picture in one of six tones with one or two letters, or a photo moved and scaled, and Use default); Permissions, what the person manages, edits and asked for, Stop editing and Withdraw in a row's menu; Write a review, the app's page in Google Play; the notices as cards at its head and Notices, a row with the count of what is new, opening the notices and What's New's five newest editions, with All updates; the Offline page, each kind of content as held, coming, waiting for Wi-Fi or not here yet, with Download now | The same, with Open in App Store |
| Accounts | Continue with Apple and with Google through Auth in a Custom Tab, the session kept sealed on the phone and renewed, the avatar in every bar, the name, religion and community changed from Settings and asked after a sign-in, Sign out and Delete account; the first launch's onboarding over its changing backdrop (the welcome, the religion and community for an account, the city, notifications, SubmissionAI's consent, Ready) | The same, Apple's sheet native, the earlier app's step and the arrival |
| History | What was read, listened to and searched, the phone's for a guest and the account's when signed in, by period with each period folding, filtered (All, Reading, Listening, Searches, Questions) and found within; a search's row saying where it ran under its words; a row opens where the reader left it or runs its search again, a swipe forgets it, the menu pauses or forgets the last hour, today or everything; signed in, the questions asked of SubmissionAI, a chat's on one day as one row resuming it, a swipe deleting the chat, asked first | The same |
| SubmissionAI | Its consent, a stage of the first launch's onboarding after notifications, asked at the root for one who passed over it, again before a question while it is off, and in Settings; the chat from Explore's card or a question under it: the invitation with the questions drifting in rows, the question waiting in the field, Fast and Deeper for an account, the answer written as it streams with its footnotes, links and citations, Verses, Documents and the Library's excerpts, Copy, Related, Stop, Try again, Still working, the move to Fast once the deeper answers are spent, and each refusal with its reset and Sign in; New chat; the bar's usage gauge in its level's tone, opening Usage (messages and, for an account, deeper answers left, and when the day turns); More, with Chats for an account, the answer mode, Answers from (Everything or a Library section) before anything is said, then Share Chat and Delete Chat, asked first; Share under the last answer, a kept conversation's link made, copied, shared, opened or taken back, a guest's a sealed copy; Chats, an account's conversations by period, each period folding, a row carrying it on, a swipe deleting it, held Rename and Share, and More deleting the last day, week, month or all, asked first ; a chat about one verse, sura or work, named in its title with its own questions, the subject an attachment over the field and then above the question that carried it, opening the verse or the sura; the search's overview followed up, the chat opened on it | The same |
| Topics | Every subject as tiles, or as rows from the picker in the bar, kept on the phone; a search from the bar whose field stays as the list scrolls; words that name none offered to SubmissionAI, the question waiting in its field | The same, and in the subjects' sheet |
| A topic's page | Its title folding into the bar, Overview (the account, its verses standing in it as cards that open a verse's sheet, or the Library's entry, then Ask SubmissionAI), Library (one line on verifying what SubmissionAI wrote, then each work's statements with their quotes numbered beneath, each ending in its place), Works (each with what it has to do with the topic, those most about it first), the last two narrowed by kind of work, a work opening on its own screen | The same |
| The Library | Its front with a door to each section and each shelf's works in a row, a card its title and the one line its shelf chose, its topics as pills at its foot, each opening its page, and held, what the card leaves out over Share; a section with its series as chips, found by words, ordered and narrowed by kind and year in Options, and Show more; the search sheet, grouped by section; a work's page with its title and about, a recording or a video played in the app's player, the video in Now Playing and full screen from a citation's moment, a PDF read in place and whole from Open the PDF, shared, Read in the reader, Download, Also at, an issue's articles at their pages, its topics, a post's text with its verses linked and Arabic set right to left, a long work's contents a page at a time, About this work and Identifiers; Ask, a chat about the work alone; kept as a bookmark and counted in History | The same |
| Music | Its own room: the featured tracks as cards (Featured or Playing, a note where there is no artwork), Favorites and Shuffle; Genres and Artists, a row each, then every track as a list; the search in its bar finding tracks and artists; Tracks, Artists, an artist (Featured, Tracks, About, Collaborators), a genre, Favorites (on the phone and the account); a track held or its row's menu offering Play Next, Favorite, each artist and Share; Now Playing on its artwork, with More at its head (what the row's menu offers) and Lyrics (orange where a track has them), the heart and Playing Next at its foot, shuffle and repeat over the queue | The same, with AirPlay |
| Links | Every page the site lists for the apps (`opens` in `packages/site/src/app-links.json`): a sura, a verse, the front, the list of suras, Bookmarks, History, the introduction and appendices (with `?block=`), the Daily reading on a day, a topic, Practices and the fasting month, Music's pages, the Library, a section, a work and the communities, with the old site's addresses (`/quran?q=`, `/quran/2:5`, `/practices/ramadan`); a page the site keeps by its query opens there in a Custom Tab | Every route |

Not there yet: How to pray, and the parts of Settings it holds.

## Where it lives

`apps/android` (`apps/android/README.md` for the commands). Gradle builds it; no generated
project is committed.

| Path under `apps/android` | Holds |
| --- | --- |
| `app/build.gradle.kts` | The app's identity, its versions, the addresses read from `env.properties`, the tokens and the Quran face taken from their own folders |
| `app/src/main/AndroidManifest.xml` | The one activity and the links it opens, the playback service |
| `app/src/main/kotlin/org/wikisubmission/android/app/` | The application and what it holds (`WikiSubmissionApp.kt`), the activity (`MainActivity.kt`), the stack of screens (`AppRoot.kt`), every link read into a place (`Route.kt`), what the phone keeps (`LocalStore.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/backend/` | The build's addresses (`AppConfig.kt`), the reads of the tables (`Rest.kt`), a read's three states (`Load.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/design/` | The theme from the tokens (`Theme.kt`), text by role (`RoleText.kt`), the waiting and failed states (`LoadView.kt`), the drifting dots and the rooms' drawings (`Drawing.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/quran/` | Verse keys, the models, where the Quran is read from (`QuranSource.kt`), the front, the reader, a verse's parts (`VerseViews.kt`), its sheet, Bookmarks, the introduction and appendices (`DocumentScreen.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/explore/` | The front of the app, its greeting, the book's section and the foot (`ExploreHome.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/communities/` | The records and their rules (`Community.kt`), their reads (`CommunityReads.kt`), the cards, rows and notice (`CommunityViews.kt`), the room, its search and Explore's section (`CommunitiesHome.kt`), a community, a vicinity and a group (`CommunityPage.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/library/` | The records and their reads (`Library.kt`), the cards and rows (`LibraryCards.kt`), the front, a section and the search (`LibraryScreens.kt`), a work and a page of a long one (`WorkScreen.kt`), the PDF fetched and drawn (`WorkPdf.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/music/` | The catalog and its tones (`Music.kt`), the favorites (`Favorites.kt`), the rows, shelves and cards (`MusicViews.kt`), the screens (`MusicScreens.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/player/` | The player over Media3 (`Player.kt`), the service the system's controls reach (`PlaybackService.kt`), the mini player (`MiniPlayer.kt`), Now Playing (`NowPlaying.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/settings/` | Settings, the sheet from the avatar (`SettingsSheet.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/notices/` | The notices and What's New, read and kept (`Notices.kt`), a notice's Markdown (`NoticeMarkup.kt`), the card, the bell, Notices, All updates and the sheet a notice or an announcement opens in (`NoticeViews.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/notifications/` | The device, its registration and the choices (`Notifications.kt`), the channels and FCM's way in (`Messages.kt`), Settings' section and the onboarding's step (`NotificationViews.kt`) |
| `app/src/main/kotlin/org/wikisubmission/android/features/search/` | The query read as the site reads it (`SearchQuery.kt`), the word search's sets (`SearchResults.kt`), the ranked search and the overview (`Ranked.kt`), their cards, the overview and the empty state (`RankedViews.kt`), the room (`SearchScreen.kt`), whose recent searches are History's |
| `app/src/main/kotlin/org/wikisubmission/android/features/history/` | The visits and searches and their rules (`History.kt`), the counting (`VisitTracker.kt`), Recent, with the account's latest chats, and how a visit is named and opened (`Recent.kt`), the screen (`HistoryScreen.kt`) |
| `app/src/main/res/` | The words (`values/strings.xml`), the glyphs, the launcher icon |
| `app/src/test/` | Unit tests of the links, the bookmarks and the text |
| `scripts/env.mjs` | Writes the addresses and the build number into `env.properties` |
| `scripts/bundle.mjs` | The release for Play: a bundle against production's addresses, signed with the upload key under `pnpm secrets run` |
| `app/proguard-rules.pro` | What R8 must keep in a release that the libraries' own rules do not |

Outside it: `packages/tokens/kotlin` is the design values (`Tokens.kt`, generated) and their
primitives (`Primitives.kt`), compiled as a source folder of the app. The Quran face is the
site's own file, `apps/web/app/fonts/AmiriQuran-Regular.ttf`, bundled as an asset. `scripts/icons.mjs` draws the launcher icon from the mark.

## How it works

- **The build.** `pnpm android env` reads the repository's `.env` (or `.env.example`) and writes
  `env.properties`: the Supabase address and its public key, the site's address, the environment
  and the build number, the repository's commit count. An emulator reaches the machine it runs
  on as `10.0.2.2`, so the script writes a local address that way, and the debug build alone
  allows plain HTTP to that one host. A release build refuses a local or plain address
  (`checkReleaseEnv`). The `minified` build type is the release as R8 shrinks it, signed with the
  debug key and reaching the local stack, so `assembleMinified` shows a shrinker fault on an
  emulator before Play sees it. WorkManager is pinned at 2.10 and `app/proguard-rules.pro` keeps
  every Room database's constructor: Glance brings WorkManager 2.7, whose Room database R8
  empties of its constructor in a release, which stops the app at launch. The release bundle
  (`scripts/bundle.mjs`) hands each step only what it needs, never the whole of
  `pnpm secrets run`: the toolchain's variables to both, the app's public addresses to
  `scripts/env.mjs`, and the signing password, alias and key file to Gradle, the key written for
  the one build and removed. The old app's listing, `com.wikisubmission.app`, stays as it is
  beside this one. The `check` workflow compiles the app and runs its unit tests when a change
  touches it; no dependency updates are scheduled for Gradle, a recurring cost to agree first.
- **Reads.** `QuranSource` is what a screen asks: every sura, one sura's text, single verses by
  key. `TableQuran` answers from the tables through PostgREST, the reads
  the site and the iOS app make: `quran_chapters`, `quran_verses`, `quran_subtitles` and
  `quran_footnotes`, a translation being its column. Where the phone holds the `quran` pack, the
  same reads are answered from it first (`offline/PackedTables.kt`), so the Quran reads and
  searches with no connection; a read the phone cannot answer asks the network, and says so with
  Try again when there is none. A verse that is not in the book, as a link's 2:999, is said so
  in the iOS app's words ("There is no verse 2:999. Sura 2 has 286 verses."), a failure with
  its own words (`Load.Failed.words`).
- **Offline.** As the iOS app's packs (`docs/Features/offline.md`): `offline/Packs.kt` reads the
  manifest as the app comes to the front, as a screen that shows a pack's content opens and when
  the connection returns, never at a start out of sight, at most once in two
  minutes after a check that took everything, and imports a newer `quran`, `library`,
  `communities`, `community-reference` or `library-text` pack into the phone's
  SQLite copy (`offline/ContentStore.kt`) as it is read, each table into a new copy swapped in in
  one transaction, after `PackReader` holds it to the contract. `PackedTables` answers PostgREST's
  reads as SQL over it, and works out `quran_chapter_words`, the word search
  (`offline/LocalSearch.kt`), a work's topics and the Library's counts as the server does, so the
  screens decode one shape either way. A pack's version follows its tables, so a change on the
  server comes down at the next check, and the Library's screens read again as it lands
  (`LibraryReads.revision`). The Library's packs hold what anyone may see, so a member signed in
  reads the network first and the phone's copy only where it fails, as on iOS, and reads it as
  the account (`AccountTables` in `backend/Rest.kt`), as the iOS app's client does: the rows'
  policies give staff the works kept from readers, and give any other member what a guest reads.
  The Quran's, the Library's and the topics' reads go that way; the people to reach, the
  activity counts and an unlisted work named by its link stay the public's (`rest`). A token the
  backend no longer takes reads as the public does. The Library and a topic's page read again
  as who is signed in changes (`readerChanged`), and what the last reader's read held in memory
  is let go. A work's PDF and its downloads are asked of the site with the account's token
  (`fileBearer`), so staff open such a work's file as themselves. The Library's text
  (about 17 MB) is taken only off a metered connection, as on iOS; on one it waits for Wi-Fi.
  Settings' Offline row says the whole (Ready, Downloading, Waiting for Wi-Fi, how many of the
  kinds, Not downloaded yet or Needs a connection) and opens a page of each kind, where Download
  now takes the Library's text on a metered connection (`features/settings/OfflineSection.kt`).
  The reads no pack carries keep their last answer (`offline/Kept.kt`), as the iOS app's `Kept`:
  the day's verse, an appendix's overview, a root's study and its verses as far as they were
  read, the subjects' opening lines, a topic's page and a work's record, each one file in
  `no_backup/kept`, given back when the read fails and at once with no connection, and removed
  when not written again in 60 days. A topic's page and a work's record are read as the
  account, so a signed-in reader's copies are filed apart (`no_backup/kept/account/<id>`), never
  given to a guest or another account, and removed once that account is no longer the one signed
  in (`Kept.keepOnly`); an answer that lands after the reader changed is neither kept nor shown.
  The communities are read from their packs as iOS reads them (`offline/PackedCommunities.kt`):
  each community with its gatherings and each gathering with its place, gathered into the
  network's shape, the groups online with the people to ask read online beside them; the people
  to reach and the vicinities stay online.
- **Out of sight.** A process started for the Prayer times widget or a push does no network work
  of the app's own: the packs are checked and the notices read when a screen first comes to the
  front, not at every start. Notifications still register as the process starts.
- **The text.** A sura's rows are assembled as on iOS (`SuraText.assemble`): verse 0 is the
  Basmalah and is not a numbered verse, a subtitle and a footnote belong to their verse, and the
  `±` in a translation is the footnote's mark, drawn as an asterisk in the accent. The Arabic is
  set from the right in the Quran face with its language named, so shaping and a screen reader
  take it as Arabic. The Basmalah at a sura's opening is drawn as one line in the Quran face,
  measured by its ink, since Android's system Arabic stacks the glyph where Apple's runs as one
  line; the line was chosen over the stacked glyph. The book's voice is Source Serif 4, bundled
  in `res/font`, with true small capitals and old style figures, since the system's Noto Serif
  read unlike the iOS app. In Reading, Compose flows no text around a shape, so the two lines
  beside a sura's dropped initial are set narrowed and drawn beside it, the rest beneath at the
  full width (`features/quran/Book.kt`); the facing columns' first lines are not leveled as the
  site's are (`docs/Features/reading-modes.md`).
- **The frame.** One activity holds the rooms behind a floating tab bar (`Rooms.kt`,
  `AppRoot.kt`), each room's stack kept while another is in view. Back steps through a room's
  stack, then from another room's front to Explore, then out. The Quran room holds the front,
  the reader and Bookmarks on one stack with the front at its foot. A sura opened over a sura
  takes its place as a new entry, so it reads its own text and lands on its own verse. A link
  opens the Quran room and takes its place on that stack.
  All five rooms use Compose Navigation through `RoomStack`. Pages and their titles slide a
  short way and fade together over `settle`, reversing on Back. With animations off, the page
  changes immediately. The tab bar stays put and its selection fades over `fast`. Only the
  visible room draws. On return, Explore and Quran show the same day's reading while it
  refreshes, and covers still in memory appear on the first frame. A link from outside to a page
  of Music, Search or Practices opens in that room. One to the Library or a community lands on
  the Quran room's stack with the rest, where the iOS app opens it on Explore. A document opened
  over a document takes its place, so Back returns to where reading began.
- **Explore.** What follows the book waits until the suras are read, so a cold launch never shows
  the foot's card alone under the greeting. The Quran's screens stand on Explore's own stack
  through the builder the Quran tab uses (`quranStack` in `app/AppRoot.kt`), and the book's
  heading opens the Quran tab.
- **The Quran's front.** Chapters, the buttons, the day's row and Recent stand on the page,
  Appendices on the band, as the iOS app alternates them. The Daily reading's card leads the row where a day is written for the phone's
  own date (`features/daily/Daily.kt`); Learn raises the day's study (`StudySheet.kt`), its text
  set as the iOS app sets AI text (`features/assistant/AiText.kt`), each verse it names opening
  the verse's sheet over it. The day's verse is the row the nightly run wrote for today's date in UTC
  (`DayVerses.kt`, `quran_days`), and where none can be read, one drawn for the day from the
  whole book, the same all day, as the iOS app draws it; Another draws one at random for as long
  as the front stands. Continue is the latest look at the Quran in History, else the first of the
  places the reader kept (`RecentReads`), or Sura 1 to begin. The covers are the site's own files in `packages/ui/assets/covers`, bundled
  as assets and decoded at the size shown (`design/Covers.kt`). The Daily reading's deck
  (`features/daily/Deck.kt`) is a full-screen dialog over every room, where iOS raises a cover
  from its root, and has no zoom out of the day's cover; the study's Read on is a list of rows,
  where iOS sets a shelf of posters.
- **SubmissionAI.** The consent (`features/assistant/AIConsent.kt`) is the iOS app's: a stage of the
  first launch's onboarding after notifications, over the folds, held at the root for one who
  passed over it while nothing has been chosen, offered again when a question is
  sent while it is off, and turned on or off in Settings; the client (`AssistantClient.kt`) checks
  it before every request and sends nothing without it. A question goes to the ai service's chat
  (`?task=chat&stream=1`) with the account's token, or the anon key and the last eight turns for a
  guest, and its NDJSON stream is read a line at a time (`text`, `reset`, `done` with the sources,
  `followups`, `error`). The conversation lives in `ChatSession.kt` apart from the screen, so it
  outlives the screen being rebuilt; `ChatScreen.kt` draws it on the flourish, which fades as the
  conversation grows, and `AskSection.kt` is Explore's card. The questions to ask are the ones the
  daily run writes to `quran_suggestions`, kept for a launch without a connection, else three set
  in the app; `design/Bricks.kt` lays them in rows that drift where a row is wider than the screen.
  An account's conversations are the service's (`Conversations.kt`): listed, read back with a
  withheld answer's words left out, renamed, shared and removed through the same tables and
  functions as the iOS app's; a guest's chat is shared as a copy the service checks the seal of
  (`?task=share`). The day's allowance (`Allowance.kt`) is the account's `my_ai_allowance` or
  the service's count for a guest (`?task=allowance`), read again as each answer ends; the
  scopes are the Library's sections (`Scopes.kt`). `ChatsScreen.kt` and `ChatShare.kt` are the
  iOS app's Chats and share sheet. A chat begun about one verse, sura or work carries it as its
  subject (`ChatSubject.kt`): the route names it, the title and the questions are its own, and
  the subject is the attachment, over the field until the first question carries it, then above
  that question, found again in a kept conversation from the words a question was sent with.
  Chats gathers its periods as History does here, by month past thirty days, where the iOS
  app's Chats ends in Older.
- **The reader's head.** The sura opens on its cover (`CoverHead.kt`), as the iOS app's does: the
  painting the screen's width, run up under the bar, faded into the dark page, the name, the
  transliteration and the facts over its foot, dark in both appearances. While the head stands
  below the bar, the bar lays no ground, its glass and the status bar's icons take the dark
  appearance and its own title waits; past it, the bar is as on any page. A verse landed on
  stands at the bar's foot. The bar's title and the cover's name open every sura
  (`SuraChooser`), at the one being read, with no Recent above the list. Android's own
  overscroll stands in for the painting stretching to meet a pull.
- **Surfaces.** Every fill, rim and lift is drawn in `design/Surfaces.kt`, as the iOS app draws
  them in `Glass.swift`: a card is the site's `card-surface` (the frost on the page, the sheen,
  the rim, the hairline and the card's lift), and what floats (the tab bar, a bar's buttons) is
  the glass tone on the page's with its stroke and lift. The bars are `design/Bars.kt`, a
  popover or menu `design/Popover.kt`, the reader's title and menu `ReaderChrome.kt`. The rooms'
  drawings and the drifting dots are runtime shaders ported from the iOS app's
  (`design/Drawing.kt`), set behind a room's opening by `drawnHead`; Android 12 and earlier show
  the plain tone and no drawing. Beside the primitives `docs/Rules/android.md` names, the
  screens share the segmented control (`design/Segmented.kt`), the pill (`design/TagPill.kt`), a
  picture shaded by its own light (`design/PictureLight.kt`), the ground at a sheet's foot
  (`dockSurface`) and a `Sheet` that is `held`, which cannot be dragged, tapped or backed away,
  for a choice the app needs made.
- **Links.** The manifest claims `https` links on `wikisubmission.org`, `www.` and `web.` for
  the paths `packages/site/src/app-links.json` lists: the Quran's, Practices, the Library,
  communities and Music. `Route.kt` reads an
  address into a place: `/quran/2?verse=255`, the old `/quran/2/255`, `#2:255` and
  `?open=verse:2:255` all land on the verse; a verse the sura lacks opens the sura; a link the
  app claims but has no screen for (the chat's) opens the Quran's front. A link is taken once when the
  activity starts and whenever one arrives while it runs.
  The filter is `autoVerify`, and the site serves its asset links statement from the package and
  fingerprints in `app-links.json` on every host the filter names, so a link opens the app
  without asking. It holds two fingerprints: Play's app signing key, which signs what Play
  installs, and the upload key, which signs what is built and installed by hand. A filter has no
  exclusion, so a Library series is claimed under every section name but `captions` and `file`,
  letter by letter, as the association file leaves them out. A path with a slug (the Library's,
  a community's, a genre's) is claimed with `pathAdvancedPattern`, which Android 12 and later
  read; earlier versions leave those links to the browser.
- **A verse's card.** Its key ("2:255") stands at the top of a column wide enough for any key,
  the text and the Arabic beside it, as the iOS app's `VerseRow`; compact, the key and the
  translation alone.
- **A verse's sheet.** As the iOS app's `VerseSheet`: the bar names the verse and its sura and
  steps through the sura; the actions wrap in a row, Read in Sura where the sura is not beneath;
  then a switch (Verse, Word by word) kept in the reader's settings (`sheetWords`), over the verse
  as the reader's card sets it, its subtitle above and its footnotes under it. Word by word sets
  the words over the translation in a grid read right to left, a word tapped showing its root
  at a glance with its gloss marked in the English beneath, Details opening the root's sheet
  (`RootSheet.kt`: the root over its senses and figures, the word it came from, the meanings,
  then its verses a page at a time under its forms pinned as chips); then Related verses, each a
  compact card opening its own sheet over this one. Going to a sura from a
  sheet takes every sheet down. The verse opens at once from the sura beneath; the rest is read
  as the sheet stands (`VerseStudy.kt`), and a part that fails is left out. Copy and Share give
  the same words the iOS app does: the subtitle, the verse with its key, the Arabic and the
  footnotes. The verse in the sheet is selectable. It opens at half the screen whatever the
  verse's length and pulls up to the whole, as the iOS app's medium and large heights. In the
  sheet the card leaves the key out (`keyed`), since the bar names the verse. Wherever the card
  keeps its key (`VerseBody`) the key heads it on a row of its own and the text beneath takes the
  card's whole width, as the iOS app's and the site's cards set them, the mark of a verse being
  chosen at that row's end. A root's study is read from the network alone, where the iOS app keeps
  a root studied once for reading offline.
- **Recitation.** As the iOS app's `Recitation` and `Player`: a sura plays from a verse, the
  Basmalah first where the sura opens with one, each verse the file
  `quran-audio/{reciter}/{sura}-{verse}.mp3` in Storage, and at the sura's end the next begins, or
  the same one while Repeat the sura is on (`Recitation.kt`). One ExoPlayer plays it all
  (`Player.kt`), held by a `MediaSessionService` (`PlaybackService.kt`), so the notification, the
  lock screen and a headset's buttons work and audio focus is the system's. Back restarts a verse
  heard for more than three seconds. A verse a voice has not recorded yet is passed over while the
  app is out of sight, up to three in a row, and in front the recitation pauses there and says so.
  A new reciter restarts the verse in that voice and shows their language beside the translation.
  The reciters' pictures, their order and the one heard until another is chosen are the dashboard's.
  The reader washes the verse recited and keeps it under the bar, lets go once the page is moved
  by hand, and follows into the next sura.
  A scroll by hand past twice the `xl` space lets the page go, and a nudge does not; let go, the
  page stays as verses start, the way back standing while the verse is out of sight, and the way
  back or a new recitation takes the page up again.
- **Music.** The room is read from `music_tracks`, with a track's genre and credits, and
  `music_favorites` through `set_music_favorite`; the last catalog is kept in a file in the
  cache, so the lists open with no connection. Shuffle and repeat are the queue's own switches,
  and music ends paused at its last track. The player keeps no place across launches.
- **The Library.** A video plays in the app's one player (`features/player/VideoStage.kt`), and
  leaving the app while it plays keeps it in picture in picture; the activity keeps itself
  through a turn of the screen (`configChanges`) so the picture goes on. A PDF, a work's or the
  book's edition, is fetched once to the cache and drawn by the system's `PdfRenderer`, without
  the pinch to zoom iOS's PDFKit gives, and a file downloads through the system's download
  manager.
- **Settings.** A sheet at the whole screen from the avatar, as the iOS app's `SettingsView`: a
  grouped list on the band's tone in the light and the page's in the dark, its rows on the panel's
  (`design/Grouped.kt`), the title and Done in the sheet's bar (`SheetBar`). Contact writes to
  `contact@wikisubmission.org` with the version and Android's in the letter; the policy, the
  terms, the website and Donate open the site in the browser. Reset app, once confirmed, stops
  what plays, signs out, and lets the reader's settings, the suras read lately, the searches, the
  city, the notification choices and SubmissionAI's consent go, so the welcome stands again; a
  guest's bookmarks stay, as on iOS. Share the app shares
  the site with the tagline, where the iOS app shares its App Store page. Settings' community
  chooser puts the region holding the person's community first and then the phone's country's,
  with no Nearby mark, and a search that names a place no community is in says nothing matches.
- **Notifications.** As the iOS app's, through the one notify worker
  (`docs/Features/notifications.md`): the phone is a device of kind `fcm`, registered by its FCM
  token through `register_notification_device` when signed in and through the site's
  `/api/notifications/devices` as a guest, the guest's secret kept in the vault. Firebase is
  started from the build's own values (`pnpm android env`), not the google-services plugin.
  Messages are data alone, drawn on a channel a group, prayers and fasts at high importance, a
  tap opening the message's path. Android fixes a channel's sound once it has it, so each sound
  has its own set of channels (`prayer.oud-reminder`; the phone's own keeps the plain ids), and
  choosing one deletes the other sets, with any change the person made to them in the system's
  settings. The six sounds are AAC files in `app/src/main/res/raw`. A debug build takes a test
  from adb without an account (`debug/NotificationTest.kt`).
- **Notices.** Notices and What's New are read through `notices_for` and `whats_new_for` with the
  platform `android` and the version name, when a screen first comes to the front, when who is
  signed in changes and each minute in front. A notice of high priority rises once in a sheet.
- **The city.** Practices in Settings holds it (`features/settings/CitySection.kt`), as the iOS
  app's: the City row, or one line and Choose a city; beneath, whether it follows the phone (with
  when it last looked, within the day), was chosen by hand, or followed the phone until Android
  stopped allowing it (`rememberFollowing`), which it says rather than that it is live. Your city (`CitySheet.kt`) finds a
  city as it is typed through the phone's geocoder, places the phone with the fused provider at
  the coarse permission (asked as Use my location is tapped; refused, the sheet says so and opens
  the app's settings), and removes it once confirmed. Before anything is typed, Google's map
  (`PlaceMap.kt`) sets a place under its pin, named 450 ms after the map rests, as Apple's map
  does on iOS; a city typed is shown there first and kept with Set. A place is named as the site
  and the iOS app name it ("Tucson, AZ"), and its clock comes from the zones bundled in the app
  (`assets/zones.bin`, read by `Zones.kt`). `City.kt` keeps it in the kept file; `Account.kt`
  sends it to `practice_places` and reads it at a sign-in, as the iOS app's `Session` does, and a
  city that follows the phone is looked at again as the app comes to the front, at most every
  five minutes, and at once as Practices opens or comes back to the front (`Follower`). The
  map's key is optional: `ANDROID_MAPS_KEY` in `.env` (`PROD_ANDROID_MAPS_KEY` for a release)
  reaches the manifest, restricted to the app's package and signing fingerprints, and a build
  without one leaves the map out and keeps a city typed at once. Android has no completer of its
  own, so the geocoder is asked once the words rest half a second, and street addresses are left
  out; a phone without a geocoder says so and offers its location. `pnpm android zones` builds
  the zones' table from geo-tz, which the site uses, so a clock needs no key, request or wait;
  at sea it is the longitude's nautical zone. At a sign-in the account's city replaces the
  guest's, a guest's goes to an account that has none, and a city that follows the phone is
  looked at first.
- **Practices.** `Prayers.kt` works the times with adhan-java, as `PrayerSchedule.swift` does
  with Adhan Swift: Karachi's angles, the seventh of the night beyond 48 degrees of latitude, the
  date-line shift, each time cut to its minute, and the midpoint's afternoon rounded the same way;
  the fasting month from the Meeus new moon, and the qibla by both methods. `PracticesTest` holds
  them to the site's references and to every case in `first-fasts.json`. The room
  (`PracticesHome.kt`) opens on `Drawing.Dawn`, the AGSL port of the iOS app's first light; the
  day's card and the modules are `PrayerViews.kt`; Schedule, Fasting, the midpoint and Any place
  are `PracticeSheets.kt`; Prayer direction (`QiblaScreen.kt`) reads the rotation vector sensor,
  turned to true north by `GeomagneticField`'s declination at the city, so it needs no location.
  The midpoint is kept on the phone and, signed in, as the preference `practice.midpoint`
  (`set_preference`), sent once the connection is back, as iOS keeps it; the qibla method stays
  on the phone, as iOS keeps `ws.qibla.method`.
- **The widget.** Prayer times is drawn in Glance (`features/practices/PrayerWidget.kt`) from the
  city the app keeps, by Practices' own `PrayerDay` and `standingWords`, so the widget and the
  page agree. A receiver's alarm draws it at each minute without waking the phone and stops with
  the last widget; the system's half hour starts the ticks again after a restart. A widget
  cannot run the shader, so `drawnPicture` (`design/Drawing.kt`) draws the dawn once as a
  picture, light or dark, and a phone before Android 13 shows the plain panel. The medium layout
  begins at four cells, iOS's medium width; at three, where iOS has no size, the small layout
  widens, since a widget cannot shrink its text to fit as iOS does. Android has no Lock Screen
  widgets.
- **Communities.** The editor (`features/communities/CommunityEditor.kt`) saves through the
  site's `/api/contribute`, which runs the dashboard's own actions, and after an edit the page
  reads the community from the database, not the pack. Android's own controls stand for iOS's:
  the date and time pickers in dialogs, a list's order from a row's long press (Move up, Move
  down) and the minutes from the sun typed as a number.
- **Bookmarks.** A toggle writes the phone's kept file (`LocalStore.kt`) at once and whole, through a temporary file, and
  the list reads the kept verses' text in one read. Rows are grouped by when they were kept, as
  the site's history is (`byWhen`). Signed in, they are the account's, as the iOS app's are:
  each change goes to `set_bookmark` or `remove_bookmark` at once, one write at a time so a quick
  keep and let go land in order, and one that did not go through is pending
  (`bookmarks_pending`) until the next sync, at a launch, a sign-in, or when the connection
  returns (`backend/Connection.kt`, the system's default network watched from launch, as the iOS
  app's `Connection`; a return syncs only when something waits or the last sync fell short). A sign-in sends the phone's
  own up first, each with the time it was kept, then reads the account's rows and keeps them,
  with what is still pending laid over them; signing out clears the phone's. See
  `docs/Features/bookmarks.md`.
- **History.** As the iOS app's (`docs/Features/history.md`), through the same functions and
  tables, where the app names itself `android` in `client`. Any touch in the frame counts as the
  reader being with the page, where iOS reads a scroll's movement. A result opened from a search
  is not noted with the search, as the iOS app notes it.
- **Accessibility.** A verse's card is one element read number first, a subtitle and a period's
  name are headings, and every glyph that acts has words. Text is in sp and follows the system's
  font size.

- **Accounts.** `backend/Auth.kt` talks to Supabase Auth over OkHttp, as `Rest.kt` talks to
  PostgREST. A way in opens `/auth/v1/authorize` for the provider in a Custom Tab with a PKCE
  challenge, its verifier kept in the vault in case the app is ended meanwhile; Auth sends the
  browser back to `org.wikisubmission://auth-callback?code=`, the iOS app's own address, which
  `MainActivity` (`singleTask`, so the return reaches the activity that sent it) hands to
  `Account.complete`, and the code and verifier are traded for a session. A request's token is
  renewed a minute before it runs out; a refused renewal signs out, a network failure keeps the
  old token. `features/account/Account.kt` reads the profile (`profiles`), changes the name
  through `set_member`, signs out on this phone alone (`logout?scope=local`), and deletes the
  account through the site's `/api/account/delete` with the session's token, then clears the
  phone as Reset does. `Avatar.kt` draws the picture (the one chosen in `avatars`, else the
  provider's) or the monogram in the tone the name picks, as the site and the iOS app pick it.
  Settings' account sections are `features/settings/AccountSettings.kt`; the ways in,
  `features/account/SignIn.kt`. Auth is reached over OkHttp and not through supabase-kt: four
  endpoints need no second client library with its own HTTP stack and session store, and the
  session is sealed by the Keystore, not kept in plain preferences. Both providers take Auth's
  web flow, since Android has no native Apple sheet and a native Google sign-in would need an
  Android OAuth client and the signing key's fingerprint. Deleting an account sends no Apple
  code, so the site does not revoke Apple's grant (it answers `apple: "none"`), which the person
  removes in their Apple settings. The app reports its version to the account, as `android`
  under `app` in the account's metadata beside iOS's, at launch and at a sign-in, written only
  when it differs (`Auth.reportApp`); the dashboard's member list shows it.

## What it stores

`AppActivity.kt` keeps the last counted UTC day for each activity in the local store. The first activity coming
to the front or a connection returning in front sends the daily count through the public client,
even for a guest. The app checks the guest's local History setting or reads the signed-in account's setting
before sending. It skips the count if History is paused or the setting is unavailable.
Reading visits, searches and playback starts each have their own daily count. Only the
activity, platform and sign-in status go to the public counter. Offline events are not queued.
A widget or push alone sends nothing. The web dashboard shows estimates for
both apps (`docs/Features/dashboard.md`, App activity).

One JSON file in the app's private files, written by `LocalStore.kt`:
`{"version": 1, "bookmarks": [...], "recent_reads": [...], "reader_settings": {...}, "recent_searches": [...]}`, each
bookmark `{kind, ref, note, tags, created_at}`, the shape the iOS app's own kept file and the
site's guest copy keep, and each recent place a key ("2:255"), newest first. Only `verse`, `chapter` and
`appendix` bookmarks are written today. The reader's settings are the iOS app's fields under its
names (`mode`, `primary`, `additional` by id, `original`, `subtitles`, `footnotes`, `reciter`,
`repeats`), each read on
its own so one this build cannot read takes its default. A key the app does not know is kept as it
was found. A file that cannot be read is treated as empty, and the next bookmark kept writes a
new one over it. Beside them, `bookmarks_pending` lists the changes the account has not taken,
each `{change, kind, ref}`; `place` is the city (`{label, latitude, longitude, time_zone}`), with
`follows_location`, `located_at` and `place_pending`, under the iOS app's names; `midpoint`
and `midpoint_pending` are the afternoon's method and whether the account has yet to take it,
and `qibla_method` the prayer direction's (`worldwide` or `north_america`). `onboarded` says the
first launch's onboarding was gone through; `ai_permission` is SubmissionAI's consent (`allowed`
or `declined`), `chat_deep` whether an account asks for deeper answers and `chat_questions` the
last questions to ask that were read; and `sura_order` is the suras' order on the front
(`standard` or `revelation`, as the iOS app keeps `ws.quran.order`). A signed-in session (its
tokens and the user Auth reported) and a sign-in's PKCE verifier are kept apart, in `no_backup/vault`, each sealed with AES-GCM under a key the Android
Keystore holds (`backend/KeystoreVault.kt`), so neither leaves the phone in a backup. The
account's profile row is kept there too, under its owner's id, so the account shows with no
connection; a launch reads it again, and a connection back does when that read missed. Reset and
Sign out remove the session and the profile. Nothing is sent anywhere but the reads above and the account's
calls below.

A guest's history is kept in a file of its own in the app's private files, history.json, also
written by `LocalStore.kt`, and sent up at a sign-in; the last music catalog is kept in the
cache. The kept file also holds `prayer_widget_tip_closed`, set when the way to the Prayer times
widget is closed.

## What it touches

The Quran's four tables, the Daily reading and the day's verse (`quran_days`, with its study and cards), the verses' notes (`quran_verse_notes`),
a verse's words (`quran_chapter_words`), the reciters (`quran_reciters`) and their files in the
public `quran-audio` bucket, and the word search (`search_quran`, `search_quran_documents`, which a search sends its words to), read only. Signed in: Supabase Auth
(`authorize`, `token`, `user`, `logout`), the person's own `profiles` row, `set_member` for the
name, the account's `bookmarks` with `set_bookmark` and `remove_bookmark`, its `practice_places` row with `set_practice_place` and `remove_practice_place`, its `practice.midpoint` in `preferences` with `set_preference`, and the site's `/api/account/delete`. The site's link contract
(`packages/site/src/app-links.json`), which a unit test holds the manifest and `Route.kt` to, and
whose `android` entry the site serves (`apps/web/app/.well-known/assetlinks.json/route.ts`).
With SubmissionAI turned on, the ai service's chat (`WS_AI_URL`), sent the question, the
conversation's id or a guest's last turns, the mode and the account's token, never the name or
address; the questions to ask (`quran_suggestions`) and the Library's sections, read only;
Search's ranked search and overview (`?task=search`, `?task=overview`, sent the words and the
scope), a chat opened on an overview kept at once for an account (`?task=open`, the overview and
its seal), the day's allowance (`my_ai_allowance`, or `?task=allowance` for a guest) and a guest's share
(`?task=share`). Signed in, the account's `ai_conversations` and `ai_messages`, with
`ai_conversation_messages`, `rename_ai_conversation`, `share_ai_conversation`,
`unshare_ai_conversation` and `remove_ai_conversations`. The tokens (`packages/tokens`), the site's Quran face and the mark's icon script. The phone's
geocoder and fused location, and Google's map where the build has its key (`ANDROID_MAPS_KEY`).

## Decisions

- 2026-12-29: As on iOS, at the owner's request, a verse's card is headed by its key on a row of
  its own and its text takes the card's whole width (`VerseBody`), in place of the key's column
  beside the text. A root's verses, which kept the column here and not on iOS, follow. The mark of
  a verse being chosen stands at the end of the key's row.
- 2026-12-29: The Library, the topics and the Quran are read as whoever is signed in, as the iOS
  app reads them; they had been read with the public key alone. The database gives a member
  what it gives a guest and gives staff the works kept from readers, so staff now see those
  here as on iOS, their PDFs and downloads included. The site's own Library pages read as the
  public on purpose, which is a difference from both apps.
- 2026-12-29: Three differences from the iOS app closed. A search is kept with the scope it ran
  in, which History's row says under its words; the screen had sent none, so an account's search
  in a section was kept as Everything. A verse that is not in the book says so, where it had read
  as a load that failed. And the reads no pack carries keep their last answer for a phone with no
  connection (`offline/Kept.kt`), which only Music's catalog and the profile had.
- 2026-12-27: The app is in production on Google Play, so the rules treat its shipped builds as
  they treat the iOS app's: a table, column, RPC or wire value a build from 1.0 on reads is
  changed in additive steps, never renamed or removed under it (`AGENTS.md`, Project stage).
- 2026-12-27: At the owner's request, as on the site and iOS, Persian and Urdu are set in Amiri
  (`LocalNaskhFace`) at the token's own scale. Reading mode, the subtitles, the notes and the
  Basmalah's translation take it too, where they had stood in the system's face, the last three set
  from the left (`DirectedPrimary`).
- 2026-12-25: As on iOS, a chat about a verse, a sura or a work sets its questions one to a line, and More in
  Now Playing offers what a track's row does.
- 2026-12-22: At the owner's request, as on the site and iOS, a topic's Library asks for each statement
  to be verified in its work, and its Works say what each has to do with the topic.
- 2026-12-18: As on iOS, SubmissionAI's consent is a stage of the first launch's onboarding,
  between notifications and Ready, over the folds of light (`Scene.Folds`, the rooms' flourish).
  It had been asked in a sheet once the onboarding closed, after Ready had said it was off; that
  sheet stays for one who passes over the stage.
- 2026-12-17: At the owner's request, the search in Music, Communities and a Library section is a
  button in the bar (`BarSearch`), as in the topics, and the fields of Bookmarks and History stand in
  their bars (`BarField`), as on iOS. Each had scrolled away with its rows.
- 2026-12-17: At the owner's request, the topics directory opens as a grid, with the site's choice of
  grid or list in its bar (`TopicLayouts`), and its search is a button there. The field had scrolled
  away with the rows, and words that name no topic go on to SubmissionAI, as on the site and iOS.
- 2026-12-17: At the owner's request, a Library work's page opens as the site's does: its title, then
  one line in the light style (`Lede`), and a shade toward the band at the head's foot (`pageHead`).
  The line is the work's about, or its credit and year where it has none; the credit is under About
  this work either way. The about had been body copy under a small credit, and the head had no end.
  A page of a long work has its chapter under its title the same way.
- 2026-12-16: At the owner's request, Explore holds Topics between Communities and the Library, as
  the site's home and the iOS app do: the directory's first 48 in three rows of small tiles
  (`SubjectWall`), the heading to the directory, the shuffle a new 48 from all of it. The book's
  Explore chip sets its random 48 the same way, from the same read (`FrontSubjects`). A long word
  in a tile is hyphenated, as on the site.
- 2026-12-16: The onboarding stands over the iOS app's backdrop
  (`features/onboarding/OnboardingBackdrop.kt`), a runtime shader with its scenes line for line:
  the door, the passage, the gallery, the shoreline for the city, the town for the community and
  the rings for notifications. It shares the rooms' scenes and color pass (`SCENES` in
  `design/Drawing.kt`). With animations off it stands still, and
  Android 12 and earlier show the page alone.
- 2026-12-16: As on iOS, a verse a link lands on is washed for a moment, in Verses and in Reading;
  it had no mark. A card's tint eases in and lets go (`glassSurface`) where it had switched.
- 2026-12-16: As on iOS: first launch asks for the city unless the one kept follows this phone and
  still may (`City.asked`), what Android allows is read again as the app comes to the front, a
  permission given in the system's settings registers the phone then, and Ready lists the
  notifications, Paused where the account came back with everything paused.
