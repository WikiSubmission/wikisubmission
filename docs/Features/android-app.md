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
| The Quran's front | The Daily reading's card (opening the Daily reading, Learn the day's study, Flashcards its deck), the day's verse, where the reader is on its cover, the languages read (raising their sheet: the translation, more translations, what each verse carries, and a preview of 2:20), Bookmarks and Random, Chapters as a shelf of rows with their covers in the book's order or as revealed, Recent beneath them, Appendices the same in wider columns; each heading opens its shelf whole in a sheet, found by number or name; Explore, two dozen subjects drawn on toned tiles, shuffled, and every subject found by name and kind; Ask SubmissionAI last, the deck's cards each with Ask | The same |
| The introduction and appendices | Each on its cover, its title opening every document, "Appendix 19 · 12 min read"; headings, prose with its citations aside, display lines, lists with their dot leaders, quotes, notes between rules, tables ruled and scrolled where wide, figures (inverted in dark), dividers; the document before and after at its foot; the bar keeps an appendix and shares it, and its More holds Overview (the chat opened on the question the document's written overview answers, as its answer) and the printed PDF, each where there is one; a link lands on a block; the list of every document | The same |
| The reader | The sura's cover at its head with its name, which opens every sura, and its facts; verses in any of the twelve translations, with other translations beneath in the order chosen, then the Arabic, its words and the transliteration, subtitles and footnotes each a switch; the Basmalah, the sura before and after; the bar's title with the verse reached opens every sura, recent ones first; its menu keeps and shares the sura and holds the languages and what each verse carries; every sura named in the translation read; Reading, the sura as a book in paragraphs, justified and hyphenated, in a translation or the original Arabic, a verse opened by a tap on it, with the Arabic, its transliteration and other translations set beside each paragraph where chosen (under it on a phone, in facing columns from the wide breakpoint's width); the verses a footnote cites open their sheets, from the reader and from a sheet, and the appendices and the introduction it names open in the app; Listen in the bar, the verse recited washed and followed, on into the next sura, and once the page is taken elsewhere by hand, the way back to it at the foot; the sura's first paragraph with its initial dropped, the opening lines in small caps; Select in the menu, verses chosen by a tap with the tab bar stepping aside, then copied, shared, read as text or asked of SubmissionAI; a verse card's long press, its menu (Copy, Share, Bookmark, Recite, Text, Ask, Select, About); the sura before and after at the foot as glass steps; the menu's Book, the whole Quran as a PDF in the edition the choices name, fetched once per build and kept, read in a sheet and shared; Ask in the menu, a chat about the sura | The same |
| A verse's sheet | Its key over its sura in the bar with steps through the sura; Read in Sura, Recite, Copy, Share, Bookmark, Ask; a switch, kept, between the verse as the reader's card sets it and word by word; Related verses, each opening its own sheet; Topics, each running its search; a word's glance and its root's sheet; Text, the words Copy takes as plain text to select from | The same |
| Search | Its own room and stack: the field under the title, the recent searches, Explore's subjects as the Quran tab shows them, and a few to try, what the words may mean as they are typed; a verse, a sura or an appendix named outright opens, several references set out as passages; the Library's ranked search in Everything or a section, with SubmissionAI's overview over the results (its sources, its citations opening a verse's sheet, and Ask a follow-up opening the chat on it), held back for the overview's grace; Select in the bar while the results hold anything to choose, choosing any result from any set (`ChosenResult`), with the count and Done in the bar and Copy, Share, Text and Ask at the foot; a verse's long press, its menu (Copy, Share, Recite, Text, Ask, Select, About), and another result's (Open, Copy, Share where it lives on the web); Best matches (the works and suras the words name, the topics as tiles, the top match and each body's best few with All of it), each body searched whole with More in it, a section's way back to everything as the first chip; in Scripture, and in place of the ranked search with AI off or out of reach, the Quran's word search in the translation read, as Verses, Subtitles, Footnotes and Appendices, in relevance or verse order; with AI off, AI overview in the accent turning it on; nothing found as a state with its ways on; a result opens the reader, the document or the work within Search; Ask SubmissionAI as a card first on the idle page and as a row while words are typed, a question's first | The same, with the places searched pulsing while a search runs, and Explore's subjects, bookmarks and communities under the idle field |
| Recitation | The reciters under their languages in the reader's menu and the player; the mini player over the tab bar, its ring the sura's progress, the reciters a glyph away left of play; Now Playing opening on the sura's Verses lit as they are recited, then the scrubber, back and on, Verses, the reciter, Repeat the sura and Open in reader; a voice still being recorded marked by an In progress pill; the phone's media controls and lock screen; a verse not yet recorded passed over out of sight and named in front, with Browse All of what the voice has recorded, which plays it and opens the reader where it starts; the way back to the verse recited, or to it in another sura, which opens the reader there | The same, with AirPlay, the sheet tinted with the sura's tone, and the music and library players |
| Bookmarks | Verses, suras and appendices, kept on the phone and, signed in, on the account, by period; a note and tags on each, written from the row's menu, the note under its rule and the tags as chips; found by words, note or tag, and narrowed by kind and tag; More selects some or all of those shown to delete together, once asked; the sheet raised on a bookmark just added, from a verse's sheet or menu, a sura's menu, an appendix or a work, Close at its head and a row opening it on the stack beneath | Every kind |
| Communities | Every community by region, nearest first from the city kept, on its picture shaded by the picture's own light; a vicinity's members as one card; the search over them with its chips; Physical and Online; the full list; a community's page with its gatherings, soonest first and counted down, in its time and yours, the places (exact or approximate, with Google Maps and Copy address), the contact persons, its groups online and the communities also nearby; a vicinity's page with its members, its agenda and the communities also nearby; a group's page with its request to join; Yours, kept on the account; a gathering timed by the sun counted from the sun at the community's place, with the clock time it next comes to ("4:52 PM on Friday, December 18"); the day's prayer times there, folded, on its clock; Help with this listing, folded, and the pencil in the bar: Request to manage with an optional note, Suggest a change, Requested with Withdraw request, and for someone signed out the way to sign in; the listing notice; a vicinity's page closing on Help with these listings, folded, each place's rows under its city; the editor for those who manage a community: its name, its words and whether it is public, its gatherings (when, on the clock or by the sun, where, the link, tags and notes), the people to reach and its places, a new place found by its address, each saved through the site | The same, with Apple Maps, the town drawing behind the page |
| Practices | The day's head typed over the dawn in the amber, the bar from the moment it is to the next, today's five prayers (the next 30 days a sheet away), the city with Use live location and the midpoint's line; Prayer direction (the bearing by the Worldwide or North American method, the dial turned by the phone's compass and felt at each mark, the map turned as the phone is held), Fasting (where the month stands, its first and last fast, the Night of Destiny, every day from dawn to sunset), the city on the map, a Submitter's community, the afternoon's method, Any place, shared as the site's page, and at its foot the way to the Prayer times widget (Add where the launcher takes one) while none is placed, closed for good with its X | The same, with How to pray and the prayers' notifications |
| Widgets | Prayer times on the Home screen (`features/practices/PrayerWidget.kt`): where the day stands with the bar and its two times, and at four cells wide the day's six times beside it, as on iOS; drawn each minute, light and dark; a tap opens Practices | The same, with the three Lock Screen sizes |
| Settings | The account (the picture or monogram, the name, the address with its provider, a role above member, Name, Religion, a Submitter's Community, Member since) or the ways in; Practices, the city; Notifications (Prayer times with Remind me, Fasting, Daily verse, Announcements, an account's Contributions, Sound, an account's Emails, Pause all, or Allow notifications with Emails beside it); the Sound page, the phone's own and the app's six, each heard as it is chosen; the Emails page, each kind of email a switch, the account's address beneath; SubmissionAI, turned on or, once asked, off; Offline; About (the version, Contact, the privacy policy, the terms, the website), Support us (Share the app, Donate), Sign out, Reset app and Delete account; the picture's editor from the pencil on the picture (a made picture in one of six tones with one or two letters, or a photo moved and scaled, and Use default); Permissions, what the person manages, edits and asked for, Stop editing and Withdraw in a row's menu; Write a review, the app's page in Google Play; the notices as cards at its head and Notices, a row with the count of what is new, opening the notices and What's New's five newest editions, with All updates; the Offline page, each kind of content as held, coming, waiting for Wi-Fi or not here yet, with Download now | The same, with Open in App Store |
| Accounts | Continue with Apple and with Google through Auth in a Custom Tab, the session kept sealed on the phone and renewed, the avatar in every bar, the name, religion and community changed from Settings and asked after a sign-in, Sign out and Delete account; the first launch's onboarding over its changing backdrop (the welcome, the religion and community for an account, the city, notifications, SubmissionAI's consent, Ready) | The same, Apple's sheet native, the earlier app's step and the arrival; what follows an account (bookmarks, history, settings) |
| History | What was read, listened to and searched, the phone's for a guest and the account's when signed in, by period with each period folding, filtered (All, Reading, Listening, Searches, Questions) and found within; a row opens where the reader left it or runs its search again, a swipe forgets it, the menu pauses or forgets the last hour, today or everything; signed in, the questions asked of SubmissionAI, a chat's on one day as one row resuming it, a swipe deleting the chat, asked first | The same |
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
  (`checkReleaseEnv`).
- **Reads.** `QuranSource` is what a screen asks: every sura, one sura's text, single verses by
  key. `TableQuran` answers from the tables through PostgREST with the public key, the reads
  the site and the iOS app make: `quran_chapters`, `quran_verses`, `quran_subtitles` and
  `quran_footnotes`, a translation being its column. Where the phone holds the `quran` pack, the
  same reads are answered from it first (`offline/PackedTables.kt`), so the Quran reads and
  searches with no connection; a read the phone cannot answer, and the day's verse, ask the
  network, and say so with Try again when there is none.
- **Offline.** As the iOS app's packs (`docs/Features/offline.md`): `offline/Packs.kt` reads the
  manifest at launch, on coming to the front and when the connection returns, at most once in two
  minutes after a check that took everything, and imports a newer `quran`, `library`,
  `communities`, `community-reference` or `library-text` pack into the phone's
  SQLite copy (`offline/ContentStore.kt`) as it is read, each table into a new copy swapped in in
  one transaction, after `PackReader` holds it to the contract. `PackedTables` answers PostgREST's
  reads as SQL over it, and works out `quran_chapter_words`, the word search
  (`offline/LocalSearch.kt`), a work's topics and the Library's counts as the server does, so the
  screens decode one shape either way. A pack's version follows its tables, so a change on the
  server comes down at the next check, and the Library's screens read again as it lands
  (`LibraryReads.revision`). The Library's packs hold what anyone may see, so a member signed in
  reads the network first and the phone's copy only where it fails, as on iOS. The Library's text
  (about 17 MB) is taken only off a metered connection, as on iOS; on one it waits for Wi-Fi.
  Settings' Offline row says the whole (Ready, Downloading, Waiting for Wi-Fi, how many of the
  kinds, Not downloaded yet or Needs a connection) and opens a page of each kind, where Download
  now takes the Library's text on a metered connection (`features/settings/OfflineSection.kt`).
  The communities are read from their packs as iOS reads them (`offline/PackedCommunities.kt`):
  each community with its gatherings and each gathering with its place, gathered into the
  network's shape, the groups online with the people to ask read online beside them; the people
  to reach and the vicinities stay online.
- **The text.** A sura's rows are assembled as on iOS (`SuraText.assemble`): verse 0 is the
  Basmalah and is not a numbered verse, a subtitle and a footnote belong to their verse, and the
  `±` in a translation is the footnote's mark, drawn as an asterisk in the accent. The Arabic is
  set from the right in the Quran face with its language named, so shaping and a screen reader
  take it as Arabic.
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
  refreshes, and covers still in memory appear on the first frame.
- **The Quran's front.** The head stands on the page, Chapters on the band, as the iOS app
  alternates them. The Daily reading's card leads the row where a day is written for the phone's
  own date (`features/daily/Daily.kt`); Learn raises the day's study (`StudySheet.kt`), its text
  set as the iOS app sets AI text (`features/assistant/AiText.kt`), each verse it names opening
  the verse's sheet over it. The day's verse is the row the nightly run wrote for today's date in UTC
  (`DayVerses.kt`, `quran_days`), and where none can be read, one drawn for the day from the
  whole book, the same all day, as the iOS app draws it; Another draws one at random for as long
  as the front stands. Continue is the latest look at the Quran in History, else the first of the
  places the reader kept (`RecentReads`), or Sura 1 to begin. The covers are the site's own files in `packages/ui/assets/covers`, bundled
  as assets and decoded at the size shown (`design/Covers.kt`).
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
- **The reader's head.** The sura opens on its cover (`CoverHead.kt`), as the iOS app's does: the
  painting the screen's width, run up under the bar, faded into the dark page, the name, the
  transliteration and the facts over its foot, dark in both appearances. While the head stands
  below the bar, the bar lays no ground, its glass and the status bar's icons take the dark
  appearance and its own title waits; past it, the bar is as on any page. A verse landed on
  stands at the bar's foot.
- **Surfaces.** Every fill, rim and lift is drawn in `design/Surfaces.kt`, as the iOS app draws
  them in `Glass.swift`: a card is the site's `card-surface` (the frost on the page, the sheen,
  the rim, the hairline and the card's lift), and what floats (the tab bar, a bar's buttons) is
  the glass tone on the page's with its stroke and lift. The bars are `design/Bars.kt`, a
  popover or menu `design/Popover.kt`, the reader's title and menu `ReaderChrome.kt`.
- **Links.** The manifest claims `https` links on `wikisubmission.org`, `www.` and `web.` for
  `/quran`, `/quran/chapters`, `/quran/bookmarks` and a sura's number. `Route.kt` reads an
  address into a place: `/quran/2?verse=255`, the old `/quran/2/255`, `#2:255` and
  `?open=verse:2:255` all land on the verse; a verse the sura lacks opens the sura; a link the
  app claims but has no screen for (the chat's) opens the Quran's front. A link is taken once when the
  activity starts and whenever one arrives while it runs. The links are not yet verified with
  the site, so Android offers the app beside the browser rather than opening it outright.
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
  verse's length and pulls up to the whole, as the iOS app's medium and large heights.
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
  by hand and takes it up when the verse comes back into sight, and follows into the next sura.
- **Settings.** A sheet at the whole screen from the avatar, as the iOS app's `SettingsView`: a
  grouped list on the band's tone in the light and the page's in the dark, its rows on the panel's
  (`design/Grouped.kt`), the title and Done in the sheet's bar (`SheetBar`). Contact writes to
  `contact@wikisubmission.org` with the version and Android's in the letter; the policy, the
  terms, the website and Donate open the site in the browser. Reset app, once confirmed, stops
  what plays, lets the reader's settings, the suras read lately and the searches go, and starts
  every room again at Explore; the bookmarks stay, as a guest's do on iOS.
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
  five minutes, and at once as Practices opens or comes back to the front (`Follower`).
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
  `features/account/SignIn.kt`.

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
(`standard` or `revelation`, as the iOS app keeps `ws.quran.order`). Nothing else is
stored there. A signed-in session (its tokens and the user Auth reported) and a sign-in's PKCE
verifier are kept apart, in `no_backup/vault`, each sealed with AES-GCM under a key the Android
Keystore holds (`backend/KeystoreVault.kt`), so neither leaves the phone in a backup. The
account's profile row is kept there too, under its owner's id, so the account shows with no
connection; a launch reads it again, and a connection back does when that read missed. Reset and
Sign out remove the session and the profile. Nothing is sent anywhere but the reads above and the account's
calls below.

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
- 2026-12-14: A process started out of sight (the Prayer times widget, a push) does no network work
  of the app's own: the packs are checked when a screen first comes to the front, and the notices
  read then, where both had run at every start. Notifications still register as they start.
- 2026-12-14: The release bundle hands each step only what it needs (`scripts/bundle.mjs`): the
  toolchain's variables to both, the app's public addresses to `env.mjs`, and the signing password,
  alias and key file to Gradle. It had handed both the whole of `pnpm secrets run`, every production
  secret and the key's encoded copy among them.
- 2026-12-14: The app reports its version to the account, as the iOS app's `reportApp`: `app:
  { android: "1.0" }` in the account's metadata beside iOS's, at launch and at sign-in, written
  only when it differs (`Auth.reportApp`). The dashboard's member list shows it with the Android
  mark. Builds before it report nothing.
- 2026-12-13: Reading sets texts beside each paragraph, as the iOS app's and the site's do
  (`BookPair`, `ReaderChoices.pairs`; `docs/Features/reading-modes.md`). The facing columns'
  first lines are not leveled as the site's are.
- 2026-12-13: A release is proved before Play sees it. The `minified` build type is the release as
  R8 shrinks it, signed with the debug key and reaching the local stack, so `assembleMinified`
  shows a shrinker fault on the emulator. Its first run found one: Glance brings WorkManager 2.7,
  whose Room database R8 emptied of its constructor, so the app stopped at launch; WorkManager 2.10
  is pinned and `proguard-rules.pro` keeps every Room database's constructor. Built against
  production, the reader, the rooms, Search, Settings and a recitation then worked. Signing in and
  notifications were not tried in it. The release is signed with the upload key only when
  `pnpm android bundle` runs under `pnpm secrets run`, which writes the key for the one build and
  removes it; the build number stays the commit count (`versionName` is in `app/build.gradle.kts`).
  It ships as its own listing, `org.wikisubmission.app`, beside the old app's
  `com.wikisubmission.app`, which stays as it is; the first build went to internal testing.
- 2026-12-12: The Prayer times widget, as the iOS app's, in Glance (`PrayerWidget.kt`), worked out
  from the city the app keeps by Practices' own `PrayerDay`, its words from `standingWords`, so the
  widget and the page agree. A receiver's alarm draws it at each minute, not a wake-up, and stops
  with the last widget; the system's half hour starts the ticks again after a restart. The medium
  layout begins at four cells, iOS's medium width, in even halves, each at its own height with
  iOS's gaps, set at the foot; two Android cells stand taller than iOS's medium, so Practices' dawn
  in the amber fills a band above the lines, as the page types its head over it. A widget cannot
  run the shader, so `drawnPicture` (`design/Drawing.kt`) draws it once on the GPU as a picture,
  light or dark, and a phone before Android 13 shows the plain panel; at three cells, where iOS has
  no size, the small layout widens, since a widget cannot shrink its text to fit as iOS does.
  Android has no Lock Screen widgets. The tip
  (`PrayerWidgetTip.kt`) stands where iOS puts its own, its closing kept with the city. Seen on
  the emulator in both sizes and appearances, the tip's Add, the tick and the tap.

- 2026-12-12: Edit opens the app's own editor, as the iOS app's `CommunityEditor`, on a sheet with
  its own stack (`features/communities/CommunityEditor.kt`), every save through the site's
  `/api/contribute` in the dashboard's actions. Android's own controls stand for iOS's: the date and
  time pickers in dialogs, a list's order from a row's long press (Move up, Move down) for iOS's
  Edit mode, and the minutes from the sun typed as a number for iOS's stepper. After an edit the
  page reads the community from the database, not the pack. A row's value now yields to its name
  (`GroupedRow`), so a long one is cut short. Compiled and tested only: the emulator is not
  signed in as a keeper and the local site's routes were down, so no save was seen.

- 2026-12-12: A vicinity's page has Help with these listings, folded at first, each place's
  standing read as its own page reads it (`communityHelp`) with no pencil in the bar, as on iOS.
  Seen on the emulator with the sample community put in a vicinity for the check and put back.

- 2026-12-12: A document's bar puts Overview and Open the PDF under More, as iOS's menu does,
  the overview read from `quran_overviews` as iOS reads it. iOS's document has no Ask of its own
  beyond Overview, so the row's "and Ask" was taken as Overview's chat. Seen on the emulator
  with an overview added to the local database for the check and removed after.

- 2026-12-12: Explore's foot has Review, opening Google Play's page for the app as Settings' Write
  a review does, its four capsules two to a row as on iOS.

- 2026-12-12: A bookmark added raises the bookmarks in a sheet, as on iOS: one host per room's
  stack (`RaisesBookmarks`), which the five places that add one call, the verse's sheet closing
  with it when a row is opened. Seen on the emulator from a sura's menu.

- 2026-12-12: A verse's long press is one menu (`features/quran/VerseMenu.kt`), shared by the
  reader's verse cards and Search, in the iOS app's `VerseMenu` order; the foot while choosing
  (`VerseSelectionBar`) is the reader's and Search's alike, Search without Select All, as on
  iOS. In Reading the verses take a tap alone, as on iOS. Search's other results hold Open,
  Copy and Share. Seen on the emulator: a search's verses chosen and read as text, and the
  reader's menu on a verse card.

- 2026-12-12: Android takes the `communities` and `community-reference` packs, and Settings'
  Offline page has its Communities row, as on iOS. Their reads gather the tables into the shape
  the network embeds (`PackedCommunities`), as iOS's `embedded` does, rather than teaching
  `PackedTables` PostgREST's embedding. Unit-tested; not yet seen taking the packs on the
  emulator, since the local site's pack route was failing at the time.

- 2026-12-12: A gathering timed by the sun is worked out at the community's own coordinates with
  the prayer times' method (`Meetup.sunStart`), so it is counted down and ordered by when it
  really starts; the community's page has its prayer times. Seen on the emulator with a sunset
  gathering added to the local sample town and removed after.

- 2026-12-12: A community's page has Help with this listing and the pencil, as the iOS app's
  (`features/communities/CommunityHelp.kt`), through `Contribute.standing`, `ask`, `withdraw` and
  the new `suggest` (`submit_suggestion`).
  The page's tree meets a button at its middle (`branch(control = true)`). Seen as a guest; the
  signed-in request and suggestion were not tried.

- 2026-12-12: The notifications' Sound and Emails pages, as the iOS app's. Android fixes a
  channel's sound once it has it, so each sound has its own set of channels (`prayer.oud-reminder`;
  the phone's own keeps the plain ids), and choosing one deletes the other set, with any change
  the person made to those channels in the system's settings. The six sounds are kept as AAC in
  `apps/android/app/src/main/res/raw`. The Offline row's arrow
  became a chevron, since its page is in the app. Seen on the emulator as a guest; the Emails page,
  which needs an account, was not.

- 2026-12-12: Settings has the picture's editor (`features/account/AvatarEditor.kt`: the six
  tones, the letters, a photo picked with the system's picker, moved and scaled, uploaded to
  `avatars` through `set_avatar`, Use default through `clear_avatar`), Permissions
  (`features/settings/EditAccess.kt` on `features/account/Contribute.kt`, also opened by
  `/dashboard/member/access`) and Write a review. Google Play has no listing yet, so Write a
  review leads to an empty page until it does. Compiled and unit tested; neither the editor nor
  Permissions was seen on the emulator, which has no account signed in on either stack.

- 2026-12-12: Notices and What's New, as the iPhone app's: `notices_for` with the platform
  `android` (migration `20261212150000_notices_android.sql`) and `whats_new_for` with the same,
  each with the version name; read on launch, when who is signed in changes and each minute in
  front. The bell stands in the bars of Explore, the Quran and Practices; Settings holds the cards
  and the Notices row; a high notice rises once in the sheet a tapped announcement now opens in.
  The Quran's and Search's bars carry History, and Search's SubmissionAI, as on iOS. Run on an
  emulator against the local stack: the raise, its button, the bell's dot, Notices, a card
  closed, an announcement's sheet, both appearances. What's New is unseen there: the Android
  app's version, 1.0, is under every edition so far, which are the iPhone app's.

- 2026-12-11: Notifications, as the iOS app's, through the one notify worker: the phone is a
  device of kind `fcm` (migration `20261211170000_android_devices.sql`), registered by its FCM
  token, signed in through `register_notification_device` and as a guest through the site, the
  guest's secret in the vault. Settings has Prayer times with Remind me, Fasting, Daily verse,
  Announcements, an account's Contributions and Pause all notifications, or Allow notifications
  until Android allows them; the onboarding asks after the city. Messages are data alone, drawn
  on a channel a group (prayers and fasts at high importance), a tap opening the path's screen or
  the site. Firebase is started from the build's values (`pnpm android env`), not the
  google-services plugin. App versions in an announcement's audience narrow the iPhone app alone. The composer offers the Android
  app as a device choice (2026-12-12).
  Run on an emulator: allowing, the switches, the step, a tapped path, and against production a
  guest registered and a test delivered. A debug build takes a test from adb without an account,
  which the site's test needs (`app/src/debug/kotlin/org/wikisubmission/android/debug/NotificationTest.kt`):
  `adb shell am broadcast -a org.wikisubmission.debug.TEST_NOTIFICATION --es stream verse -n
  org.wikisubmission.app/org.wikisubmission.android.debug.NotificationTest`.

- 2026-12-11: Explore holds what follows the book until the suras are read, so a cold launch no
  longer shows the foot's card alone under the greeting for a moment.

- 2026-12-11: Search's AI half, as the iOS app's: the ranked search in the scope beside the
  overview and the works named, the results shown once all are in and the overview has settled
  or had 2.8 seconds; Best matches, the bodies and the word sets as one row of chips, which now
  carry a count and a trailing glyph (`Chip`); Ask a follow-up opens the chat on the overview as
  its first answer, sent as a guest's first turns or kept at once for an account (`?task=open`),
  its seal going with it. Where the ranked search cannot be made, the word search stands in, as on
  iOS with the Quran held, its five closest verses in Best matches with All of them; Android does not first ask whether the pack is held. Not ported: the
  places searched pulsing in the bar (the results' shapes stand in), and History noting a result
  opened from a search. Run on an emulator against
  a stand-in service, as a guest; not run: an account's kept follow-up, or the real service.

- 2026-12-11: SubmissionAI's last pieces outside Search, as the iOS app's: History's Questions
  (the account's questions, a chat's on one day as one row, read from `ai_messages`), the
  account's latest eight chats in Recent, also while history is paused, Ask on a flashcard's
  back raising the chat over the deck, so lowering it returns to the same card, Ask SubmissionAI
  closing the Quran's front, and SubmissionAI's row on Ready, On or Off. The composer puts the
  cursor at the end of words it is given. A swipe on a question's row springs back while the
  deletion is asked. Not run on a phone: History's and Recent's rows signed in, and Ready.

- 2026-12-11: SubmissionAI's third step is Ask from other screens: a verse's sheet, the reader's
  menu (a sura) and its chosen verses (one verse, or a question about several), a Library work
  that allows it, and Search's card and typed row, as the iOS app's. Ask on a verse shows no card
  of the verse, on every platform, at the owner's request (`ai.md`). The reader's menu sets Ask as
  a row under its three cells. Search asked in Everything until its scopes came later the
  same day. Not run on
  a phone: the work page's Ask and the reader's chosen verses.

- 2026-12-11: SubmissionAI's second step is the iOS app's Chats, Share, Usage and Answers from.
  The attachment moves to the third step, since only Ask from a verse, a sura or a work gives a
  chat one. Chats gathers its periods as History does on Android, by month past thirty days,
  where iOS's Chats ends in Older. A held row raises its menu (Rename, Share) as a popover, and
  Delete chats asks how far back in one dialog. The usage gauge is Material's speed glyph,
  tinted by `BarGlyph`'s new `tint`, and History's period header and swipe row are shared with
  Chats rather than copied. The signed-in flows (Chats, a kept conversation read back, an
  account's link and Stop sharing, an account's allowance) were not run on a phone: no
  account signs in against the local stand-in.
- 2026-12-11: SubmissionAI comes in three steps, as the owner chose: first the consent, the chat
  and Explore's card; then Chats, Share, the allowance's gauge, Answers from and attachments; then
  Ask from Search, the reader, a verse, a work and a subject. The consent is asked on Android as on
  iOS, so `AGENTS.md` names the apps' consent rather than the iOS app's. The sparkle, stop, bolt
  and deeper glyphs are Material's nearest to the iOS app's symbols. `PrimaryAction` takes a small
  size for the one action within a notice, as iOS's Sign in under a refusal is. A held `Sheet`
  cannot be dragged, tapped or backed away, for a choice the app needs made.
- 2026-12-11: Practices is the iOS app's room (`features/practices`), worked out by the same
  calculations, the site's references and its 126 first fasts checked in a unit test. Left for
  later: How to pray, the prayers' notifications and the widget's tip, which wait on their own
  parts of the app. A community without a picture shows on the map, as on iOS; Google's map
  stands in for Apple's wherever iOS draws one, and only where the build has its key.

- 2026-12-11: The Library's text waits for Wi-Fi, as on iOS: `Packs` takes `library-text` only
  off a metered connection, its state Waiting for Settings to say, and a connection that is not
  metered checks at once. The Offline row opens a page of each kind, as iOS's does, without its
  Communities row until Android takes those packs.

- 2026-12-11: Communities is the iOS app's (`features/communities`), read from the same tables:
  the room, its search, a community, a vicinity and a group, and a section on Explore between the
  book and the Library. A link opens it on the stack it lands on, as the Library's do; iOS opens
  it on Explore. A gathering set by the sun reads as its event and offset, with no clock time,
  and the Prayer times section is left out, since the app has no sun's course yet. The page has
  no town drawing behind it, Address offers Google Maps and Copy address, and the editor,
  Request to manage and Suggest wait; Write to us in the notice opens mail. A card's picture is
  shaded by its own light (`design/PictureLight.kt`), and the segmented control is a primitive
  (`design/Segmented.kt`).
- 2026-12-11: The Library is the iOS app's (`features/library`), on Explore's stack and every
  stack a link lands on: the front, a section, the search, a work and a page of a long one, read
  from the same tables and views, from the `library` and `library-text` packs where the phone
  holds them. A read the packs do not carry (a recording's picture, an issue's articles, the
  credits' roles) asks the network. A video plays in the app's one player, its picture at the top of Now Playing at its own
  shape (`features/player/VideoStage.kt`); a tap, the expand glyph or the phone turned opens it
  full screen on its side, and leaving the app while it plays keeps it in picture in picture. The
  activity keeps itself through a turn of the screen (`configChanges`) so the picture goes on. A PDF is fetched once to the cache and drawn by the system's `PdfRenderer`; a file
  downloads through the system's download manager. Ask opens a chat about the work alone. A link to a series
  opens it in the app: a filter has no exclusion, so the manifest claims the series under every
  section name but `captions` and `file`, letter by letter, as the association file leaves them
  out.
- 2026-12-11: The Quran front opens on the flourish and Explore on the turning meridians, as on
  iOS, drawn by the same runtime shaders as Music's echo (`design/Drawing.kt`) and set behind a
  room's opening by one helper (`drawnHead`), the bar laying its ground only once the page moves
  beneath it. Android 12 and earlier show no drawing.
- 2026-12-11: Explore is built as the iOS app's front (`features/explore`): the greeting typed over
  the globe, which quickens while it types, once a launch; the Final Testament with its chips
  (Chapters, Appendices, Explore's four dozen subjects), the book's row, the day's row a little
  lower, and Recent; the foot's card on the window's light with Donate, Contact and Share. What it
  opens stands on Explore's own stack, the Quran's screens shared with the Quran tab through one
  builder; the book's heading opens the Quran tab. View all under the subjects opens the list of
  every subject rather than iOS's cards in a sheet.
- 2026-12-11: Music is the iOS app's room, read from the same tables (`music_tracks` with its
  genre and credits, `music_favorites` through `set_music_favorite`), the last catalog kept in a
  file so the lists open with no connection. The player gains shuffle, repeat and Play Next as
  iOS's has them, shuffle and repeat as the queue's own switches; music ends paused at its last
  track. Now Playing stands on the iOS app's dark ambience (the tone falling to black, a picture
  blurred over it). The drifting dots and the room's echo are runtime shaders ported from the iOS
  app's (`design/Drawing.kt`), which Android draws from version 13; earlier versions show the
  plain tone and no drawing. Left out for now: AirPlay, and a kept place in the player across launches. A genre's link is
  claimed with `pathAdvancedPattern`, which Android 12 and later read; earlier versions leave a
  genre's link to the browser. The featured cards stand half of
  `xs` apart, on all three platforms, as Sarim asked.
- 2026-12-11: The menu's Book is the iOS app's `EditionSheet`: the edition fetched to the cache
  once per build (`quran_editions`' hash), then its pages drawn by the system's PDF renderer at
  the sheet's width, and Share hands on the file through a `FileProvider`. Left out for now: a
  pinch to zoom, which iOS's PDFKit gives. Bookmarks select and delete as iOS's do, and Search
  shows Explore's subjects under the idle field.
- 2026-12-11: The actions take outline glyphs, as the iOS app's symbols are (Heroicons, MIT, and
  a die drawn to match), and a large `MediaAction` is set as `PrimaryAction` is, so Learn and
  Flashcards read as one pair. The sura chooser lists every sura without Recent above it, on
  all three platforms, as Sarim asked.
- 2026-12-11: A scroll by hand past twice the `xl` space lets the page go while a recitation
  plays, as on iOS and the site; a nudge does not. Let go, the page stays as verses start, the
  verse coming into sight included, and the way back stands while it is out of sight; the way
  back or a new recitation takes the page up again.
- 2026-12-11: Browse All and Now Playing's Verses are the iOS app's. Playing from Browse All also
  opens the reader at the sura it starts in, and a voice still being recorded carries an In
  progress pill (`TagPill`) rather than words after its name, on all three platforms, as Sarim
  asked.
- 2026-12-11: A word's glance and its root's sheet are the iOS app's. The root's reads go to the
  network alone; iOS keeps a root studied once for reading offline, which waits here. The root
  sheet closes when the screen is recreated, as a turn or an appearance change does.
- 2026-12-11: The mini player holds the reciters, a glyph left of play opening the list the
  reader's menu and Now Playing hold, on all three platforms, as Sarim asked; the list opens
  upward from the foot (`Popover`'s `above`).
- 2026-12-11: Reading's opening is the iOS app's: the sura's first paragraph drops its initial two
  lines deep (`drops`, the site's `splitInitial`), and a paragraph opening the sura or a section
  sets its first line in the face's small caps. Compose flows no text around a shape, so the two
  lines beside the initial are set narrowed and drawn beside it, the rest set beneath at the full
  width, where TextKit sets one paragraph around an exclusion.
- 2026-12-11: A bookmark's note and tags are the iOS app's (`BookmarkEditor`, `Bookmarks.edit`,
  an `edit` pending as iOS keeps one). Held, a row opens its menu (Add Note or Tags, Delete),
  where the iOS app's opens a context menu; Android has no leading swipe, so the menu alone
  reaches the editor.
- 2026-12-11: Explore is the iOS app's (`features/topics`): the grid on the Quran's front in
  the band after Appendices, a draw of two dozen at random from every subject,
  shuffled and kept while the app runs; Explore all lists every subject. A subject opens its
  page on the room's stack, at `/quran/topics/<slug>`, where the iOS app's opens the same page.
  A work, which Android has no screen for, opens on the site, as History's do.
- 2026-12-11: The sura's opening is the iOS app's: the Basmalah glyph set to the width Apple's
  draws it, and its translation in the book's serif in the face's small caps. Android's system
  Arabic stacks the glyph where Apple's runs as one line, so it is drawn in the Quran face, one
  line as Apple's, measured by its ink, since the face's tall line box stood as a wide gap. Sarim
  chose the line over the stacked glyph.
- 2026-12-11: The book's voice is Source Serif 4, bundled (`res/font`), since the system's Noto Serif read unlike the
  iOS app; Sarim chose it over Literata. It carries true small capitals and old style
  figures. Persian and Urdu are set a step over the role's size wherever a translation is
  (`LocalNaskh`, which `Directed` provides), as the iOS app's `TranslationFace`.

- 2026-12-11: History is the iOS app's (`docs/Features/history.md`): the same rules, the same
  functions and tables, a guest's kept in a file of its own (`history.json`) and sent up at a
  sign-in, Recent under the suras, and the screen at `/quran/history`. Android counts itself as
  `android` in `client`, which the tables take from migration `20261211150000`, so that
  migration reaches production before a build that sends it. Search's recent searches became
  History's, the phone's old list taken in once. Any touch in the frame counts as the reader
  being with the page, where iOS reads a scroll's movement. A row is forgotten by a swipe from its trailing end; the menu is the app's popover.

- 2026-12-11: The Daily reading is the iOS app's: its card leads the Quran's row, dark in both
  appearances, opening the Daily reading (`features/daily/DailyScreen.kt`), a strip of the days'
  covers seven to a width with Month in a sheet, and the day chosen as its cover with Learn and
  Flashcards. The deck (`Deck.kt`) is a full-screen dialog over every room, where iOS raises a
  cover from its root; it has no zoom out of the day's cover. The study's Read on is a list of rows with each sura's cover, its name, range and reason
  stacked as iOS's posters stack them, where iOS sets a shelf of posters. Its foot stands on the
  dock surface (`Modifier.dockSurface`), as iOS's `dockSurface`. A glass button with a glyph
  alone is a circle, as iOS's `buttonBorderShape(.circle)`, and a media action stands the primary
  action's height beside it.
- 2026-12-10: Links to the site open in the app without asking once the site vouches for it: the
  manifest's filter is `autoVerify`, and the site serves its asset links statement from the package and
  fingerprints in `app-links.json`, on every host the filter names, as it serves Apple's file.
  It holds two fingerprints: Play's app signing key, which signs what Play installs, and the
  upload key, which signs what is built and installed by hand.
  Signing in needs no Android key: Google and Apple go through Auth in a Custom Tab, as iOS goes
  through its web session, to the callback iOS already uses.
- 2026-12-10: The languages sheet is the iOS app's `LanguagesSheet`, its lists as pages within
  the one sheet where iOS pushes them on the sheet's own stack; Back and the bar's chevron return.
  Its switches are the grouped list's `SwitchRow`, in the accent while on, as iOS tints them.
- 2026-12-10: The introduction and appendices are the iOS app's `DocumentView`, read from the
  `quran` pack where it is held (`Documents.kt`, `DocumentScreen.kt`, `DocBlockView.kt`). The
  cover head is one primitive for a sura and a document (`CoverHead`). A document opened from
  another takes its place on the stack, so Back returns to where reading began. A list's dot
  leader starts at the end of the entry's last line, measured by the text's own layout. A table
  wider than the measure keeps each column's longest word and wraps a table of words; one of
  short figures keeps its width and scrolls sideways, as the site's does. Left for later: the
  Overview in the menu and Ask, which wait on the chat.
- 2026-12-10: The city's map is Google's (Maps SDK through maps-compose), the counterpart of
  Apple's on iOS. Its key is optional: `ANDROID_MAPS_KEY` in `.env` (`PROD_ANDROID_MAPS_KEY` for a
  release) reaches the manifest, and a build without one leaves the map out, keeping a city typed
  at once instead of on the map first. The owner supplies the key, restricted to the app's
  package and signing fingerprints.
- 2026-12-10: A city's time zone comes from a table bundled in the app rather than a service:
  `pnpm android zones` walks geo-tz 8.1.11, which the site uses, into a quadtree of 363 zones
  (`assets/zones.bin`, 1.3 MB). On 20,000 random points on land it gives the same zone as
  geo-tz on 94% and the same clock on 99.7%; the rest lie within a few kilometers of a border.
  At sea the clock is the nautical zone of the longitude. No key, no request and no wait.
- 2026-12-10: Cities are found through the phone's geocoder, where iOS has Apple's completer:
  Android has no completer of its own, so the words are asked once they rest half a second, and
  street addresses are left out. A phone without a geocoder says so and offers its location.
- 2026-12-10: At a sign-in the account's city, where there is one, replaces the guest's, and a
  guest's city goes to an account that has none, as on iOS; a city that follows the phone is
  looked at first. Android sends no device record with it, as iOS does, until it has
  notifications.

- 2026-12-10: Accounts reach Supabase Auth over OkHttp rather than through supabase-kt, as the
  reads reach PostgREST: four endpoints, no second client library with its own HTTP stack and
  session store, and the session sealed by the Keystore rather than in plain preferences.
- 2026-12-10: Apple and Google both sign in through Auth's web flow in a Custom Tab, returning to
  `org.wikisubmission://auth-callback`, which production's allow list already holds for the iOS
  app's Google sign-in. Android has no native Apple sheet, and a native Google sign-in would need
  an Android OAuth client and the signing key's fingerprint, which wait on the release key. So no
  server change was needed. Deleting an account sends no Apple code, so the site does not revoke
  Apple's grant (it answers `apple: "none"`); the person can remove it in their Apple settings.
- 2026-12-10: Religion and community are chosen from Settings in sheets as the iOS app's
  `ReligionStep` and `CommunityStep` raise there, through the same `set_religion`,
  `remove_religion` and `set_member` calls. With no city on Android yet, the chooser puts the
  region holding the person's community first and then the phone's country's, with no Nearby mark,
  and a search that names a place no community is in says nothing matches rather than naming it,
  since that needs the geocoder the city brings.
- 2026-12-10: A sign-in made in the app asks for the religion when the profile has none, then for
  a community when it gives Submitter, as the iOS app's gate does for a sign-in from Settings: the
  same steps, welcome and words. The steps' rows stand on a solid card with a hairline rim, as
  iOS's `solidSurface`, so they keep apart from a white page. An account that has given its
  religion goes back to where it was, with no arrival screen, since the arrival shows a sync of
  what Android does not keep yet. Back passes over the step in view, as Not now and Skip do.
- 2026-12-10: The first launch's onboarding is the iOS app's gate (`features/onboarding/`): the
  welcome with the typed line and the ways in, then for an account the religion, the city, a
  Submitter's community and Ready, as one sequence. Its steps for the earlier app,
  notifications wait for that feature, and Ready leaves its row out until then. Without Google's map the city step offers Choose a city, kept at once, where the map
  would stand. `onboarded` in the kept file marks it done, and Reset leaves it, as iOS leaves
  `ws.onboarded`.
- 2026-12-10: Left out of accounts for now: the arrival, the
  picture's editor, Permissions, history, city and settings. Passkeys stay on the site, as for iOS.
- 2026-12-10: Settings holds About, Support us and Reset app; the account, Notices, the city,
  notifications, SubmissionAI and offline join it with their features. Open in the store and
  Write a review wait for a store listing. Share the app shares the site with the tagline, since
  there is no listing to share; the iOS app shares its App Store page.
- 2026-12-10: Recitation is built as the iOS app's, over Media3. Left out for now: Browse All
  AirPlay (Android's output switcher is the system's own), the sheet's tint in the sura's tone,
  and the way back to the verse recited once the page is let go. The mini player floats over the
  tab bar as the iOS 26 bar's accessory does, and the content leaves room for it while it shows.
- 2026-12-10: Transliteration's glyph is Material's `text_format`, the nearest to the iOS app's
  `character.phonetic`; it had shared the reciter's voice glyph, which `person.wave.2` matches.
- 2026-12-10: The verse sheet's bar gives both ends the width of its two steps, so its title
  stands at the sheet's middle; iOS's toolbar centers its title on its own.
- 2026-12-10: In a verse's sheet the card leaves the key out, so the verse takes the card's whole
  width and sits centered in it; the sheet's bar already names the verse. The iOS app's sheet does
  the same (`VerseRow`'s `keyed`), and the site's card already sets the text across its width.

- 2026-12-10: Search is the Quran's word search (`search_quran`, `search_quran_documents`), as
  the iOS app's is in Scripture with AI off. The ranked search, the overview and Ask SubmissionAI
  go through the ai service under the iOS app's AI consent, and come with SubmissionAI. The
  recent searches are History's. A result in
  the introduction or an appendix opens it on Search's stack at its block.

- 2026-12-10: A footnote's references are read as the iOS app's `NoteReference` reads them
  (`NoteReference.kt`): a verse opens its sheet, over the reader or over the sheet it stands in,
  and an appendix or the introduction opens on the room's stack (`LocalOpen`).

- 2026-12-10: Reading sets the sura as the iOS app's book (`Book.kt`): paragraphs gathered by the
  site's rules, justified and hyphenated in the voice, numbers raised in the accent, a section's
  heading in small caps, the notes after each paragraph. Compose's text has no drop initial, so
  the sura's first letter stands in the line; the bar's verse is found within a paragraph by how
  far into it the bar's foot has come.

- 2026-12-10: The reader's languages and what each verse carries are the iOS app's, in the
  reader's menu: the translation read, the others beside it, the Arabic, its words, the
  transliteration, the subtitles and the footnotes. A list of choices opens in place within the
  menu (`design/Menu.kt`), where iOS opens a submenu. A right to left translation is set from the
  right in the system's own face, without the iOS app's larger size for Naskh.

- 2026-12-10: A verse's card and sheet are the iOS app's. The sheet leaves out what Android has
  no screen for yet: Recite (no player), Text, Ask (no chat), and Topics, which on iOS search
  for the topic and wait on Search here. A row's press
  reaches half of `xs` past its ends, inside the shelf's gap, so it never meets the next column.

- 2026-12-10: The reader opens on the sura's cover as the iOS app's does, the name over its foot
  the door to every sura. Android's own overscroll stands in for the painting stretching to meet
  a pull. A row that acts presses inside its rounded corners (`design/Press.kt`), as the site's
  hover and the iOS app's rows are rounded, rather than the square a bare `clickable` paints.

- 2026-12-10: The Quran's front is the iOS app's, as far as Android has screens for: the day's
  verse on glass and the Continue card on its cover in a row that swipes, Bookmarks and Random
  beneath, then Chapters, four rows to a column with each sura's cover, a column at a time.
  Bookmarks moved out of the bar into the head, where the iOS app keeps it. Explore and Ask wait
  for their screens. The Continue card holds up the latest look at the Quran in History, as the
  iOS app's does, and the reader's kept place while History is empty or paused.
  The Backdrop behind the head is not drawn yet. The covers are bundled, about 16 MB, as the
  iOS app bundles them.

- 2026-12-10: The reader's bar is the iOS app's: "Sura 2" with a chevron over the name and the
  verse at the top of the page ("The Heifer · 255/286"), which opens every sura in a popover,
  those read lately first (`RecentReads`, kept on the phone as on iOS, eight at most), and one
  More menu. The menu holds Bookmark and Share alone, since Select, Ask, the reading style, the
  languages and the reciter open screens Android lacks. A popover and the floating glass lay the
  page's tone under the glass so nothing shows through, since nothing on Android blurs beneath.

- 2026-12-10: The frame and the card were brought to the iOS app's first, on the owner's choice.
  The five tabs stand as the iOS 26 bar does, a capsule of glass with Search on a circle of its
  own, and the rooms not built show one line saying so, as Settings does from the avatar; this
  replaces the earlier rule that a room with no screen has no tab. Explore is the default room,
  as on iOS. Android has no Liquid Glass and nothing here blurs what passes beneath, so a card is
  drawn as the site draws `card-surface` and floating glass takes the near opaque glass tone the
  iOS app uses before iOS 26. The glyphs are Material Symbols. The reader's bar holds Back and "Sura 2" over the sura's name, as the iOS title does;
  its list of suras and its menu come with what they hold.

- 2026-12-10: The owner reviewed the first build on an emulator: the flow works and the look is
  off. The app is to match the iOS app's look and experience, built natively, and to hold
  everything the iOS app holds, accounts included. The aim is one product on three platforms,
  with as little handling particular to one platform as can be. The surfaces, the bar, the
  front and the sheet as first built are therefore not settled.
- 2026-12-10: The application id is `org.wikisubmission.app`, settled by the owner. The signing
  key and the site's `assetlinks.json`, which verifies the links, are still to come.
- 2026-12-10: The app starts as one reading flow rather than every room at once: a verse link,
  the reader, a verse's sheet, a bookmark kept across a restart, the front and Back. Shared
  pieces (the theme, text by role, the card, a verse's body, the sheet) were built as that flow
  needed them, one implementation each.
- 2026-12-10: Kotlin and Jetpack Compose with Material 3 components drawn in the tokens' tones,
  the system's navigation on one activity, minimum Android 8. The wallpaper's colors are not
  taken, since the accent is the brand's.
- 2026-12-10: `packages/tokens` generates Kotlin beside the CSS and the Swift, and the app
  compiles that folder as source, so a value is still chosen once. `pnpm check` holds `Tokens.kt`
  to the manifest and fails on a size or a color written in a Kotlin screen.
- 2026-12-10: The offline packs are answered beneath `Tables`, as PostgREST's own reads made
  into SQL, rather than by a second `QuranSource` written against the store as the iOS app's
  reads are, so each read and its decoding are written once. Android takes the `quran` pack
  alone until it has screens for the Library and the communities; Settings' Offline row opens
  no page while it speaks for one pack. The count of a root's words over the book
  (`root_words`) is left out offline, as on iOS, since nothing reads it.
- 2026-12-10: A signed-out reader's bookmarks live on the phone in the iOS app's shape, so the
  account's merge (`set_bookmark` with each one's `created_at`) is the same on every platform
  when sign-in arrives, and no shipped iOS build is affected: nothing on the server changed.
  Reading state stays on the device until then; what follows an account is what follows it on
  iOS.
- 2026-12-10: No workflow builds the app and no dependency updates are scheduled for it yet,
  since each is a recurring cost to agree first. `pnpm android compile` and `pnpm android unit`
  are the proof in the meantime.
