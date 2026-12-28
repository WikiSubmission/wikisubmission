# iOS app

The native app for iPhone and iPad, written in this repository to replace the old App Store app.
Update this file in the same change that makes it stale.

## What it is

A SwiftUI app for iOS 17 and later with five tabs: Explore (the default), Quran, Practices, Music
and Search. Settings opens from the avatar on every room's bar. SubmissionAI is a screen pushed on
any room's stack. The Library and the communities open from Explore and from links. It works fully
without an account. How a screen is decided is `docs/Rules/ios.md`; this document says what the
app holds and how it behaves.

## Where it lives

`apps/ios` (`apps/ios/README.md` for the commands and the rules of the code). The Xcode project is
generated from `apps/ios/project.yml`.

| Path under `apps/ios` | Holds |
| --- | --- |
| `WikiSubmission/App/` | The entry and app delegate, the tabs (`RootView.swift`), every destination and link (`Router.swift`, `OldSiteLinks.swift`), preference keys (`Preferences.swift`), what the device keeps (`LocalStore.swift`) |
| `WikiSubmission/Backend/` | The Supabase client, the build's addresses (`AppConfig.swift`), the keychain, edit grants and change suggestions (`Contribute.swift`, `ChangeSuggestions.swift`) |
| `WikiSubmission/Design/` | Surfaces (`Glass.swift`, `Surfaces.swift`, `Grounds.swift`, `EmptyState.swift`, `AccentToggle.swift`), a card's turning face (`FaceTurn.swift`), views flowed in lines as text wraps (`FlowLayout.swift`), the painted covers with their poster, row thumbnail and the card of what to go back to (`Covers.swift`), the suras' order and its menu (`SuraOrder.swift`), the drawings and globe (`Backdrop.swift`, the `.metal` shaders), tiles, shelves, chips, margins, haptics, the waiting star, arrival motion, the scroll progress bar |
| `WikiSubmission/Features/` | One folder per room or feature, listed below |
| `WikiSubmission/Offline/` | The packs and their database, word search on the phone, kept copies, the image cache, downloads, the connection watch |
| `WikiSubmission/Legacy/` | The one-time move from the old app |
| `Shared/` | What the app and the widgets both compile: prayer times, the widget's place and verses, the book's face, a sura's tone |
| `WikiSubmissionWidgets/` | The Prayer times and Verse of the day widgets, one extension |
| `WikiSubmissionTests/`, `WikiSubmissionUITests/` | Unit tests of pure logic; a walk through the rooms |
| `scripts/env.mjs` | Writes the addresses and the build number into `Config/Env.xcconfig` |

The feature folders, each with the site's document for what the feature is and the app's own
routes and differences:

- `Explore/`: the front. Its sections (`ExploreHome.Section`) are the book, communities,
  Topics, the Library and the foot. The book section holds the suras, the introduction and appendices or the
  topics (chosen by chips), the languages (raising `LanguagesSheet`), Bookmarks and Random, Ask
  SubmissionAI with the day's questions (`quran_suggestions`), under it the day's row compact
  (`TodayRow`): the Quran tab's own cards, a little lower, and last the Recent row from History
  (`RecentShelf`), as Search holds it. While Chapters shows, the chips end on the
  suras' order. Communities shows the person's own
  area first (`Community.byNearness`). Topics is the directory's first 48 subjects in three rows of
  small tiles (`SubjectWall`), its heading the way to the directory, its shuffle a new 48 from all
  of it; the book's Explore chip sets its random 48 the same way. Both stand on one read
  (`FrontSubjects`). The directory (`TopicsView`) is every subject as tiles, or as rows from the
  picker in its bar (`TopicLayout`, kept on the phone); its search is a button in the bar whose field
  stays as the list scrolls (`barSearch`), and words that name no subject are offered to SubmissionAI
  there and in the subjects' sheet (`NoTopic`), the question waiting in the chat's field. The foot (`AboutSection`) is the work's card, which opens the
  site in Safari's sheet over the app (`SafariSheet`), then Donate, Contact, Share and Review. The greeting is typed once a launch; under Reduce Motion everything stands at once.
- `Quran/`: the Quran tab, the reader, a verse's sheet, a root's sheet, the introduction and
  appendices (`DocumentView`), bookmarks, topics. See `docs/Features/quran-reader.md`,
  `docs/Features/reading-modes.md` and `docs/Features/bookmarks.md`. Routes: `/quran`,
  `/quran/<sura>/<verse>`, `/quran/introduction`, `/quran/appendices`, `/quran/appendices/N`,
  `/quran/topics/<slug>` (and `/topics/<slug>`, the site's address since it moved, which is claimed
  in `app-links.json` only once a build that routes it is the oldest supported).
- `Daily/`: the Daily reading, its Learn sheet and its deck of cards
  (`docs/Features/daily-reading.md`). Routes: `/quran/daily`, `/quran/daily/<yyyy-mm-dd>`. The
  deck has no route.
- `Search/`: the Search tab, the site's one search (`docs/Features/search.md`).
- `Practices/`: prayer times, the schedule, Prayer direction, Fasting, the city, a place looked up
  without keeping it (`docs/Features/practices.md`). `/practices/prayer-times` and
  `/practices/fasting` open the tab.
- `Music/`: the Music tab, the one `Player`, the mini player and Now Playing
  (`docs/Features/music.md`). Routes: `/music`, `/music/<genre>`, `/music/track/<slug>`.
- `Library/`: sections, shelves, a work, a topic's page (`docs/Features/submission-library.md`).
  Routes: `/library`, `/library/<section>`, `/library/<section>/<series>`, `/library/work/<slug>`
  with `?page=`, `?t=`, and `?part=` or `?at=`.
- `Communities/`: the list, a community's page and its editor (`docs/Features/communities.md`).
  Routes: `/communities`, `/communities/<id>`. `/communities/online` opens the list.
- `Assistant/`: SubmissionAI, its chats, the allowance and the AI permission
  (`docs/Features/ai.md`).
- `Account/`, `Onboarding/`: sign-in, the session and its sync, the gate of first-launch stages
  (`docs/Features/accounts.md`).
- `Notifications/`, `Notices/`, `WhatsNew/`: `docs/Features/notifications.md`,
  `docs/Features/notices.md`, `docs/Features/whats-new.md`.
- `History/`: visits and searches (`docs/Features/history.md`).
- `Settings/`: the Settings sheet and Permissions (`EditAccessView.swift`, the site's
  `/dashboard/member/access`), grouped under the site's pill words, Manages, Edits and
  Requested. Settings' row says how many, or All, never the names, which it cut short.
- `Donate/`: a contribution once with Apple Pay where the phone has it, charged by the site
  through Stripe (`docs/Features/donate.md`); else the site's giving page.
- `Suggestions/`: the sheet that suggests a change to something the app shows.

## How it works

### The build

- The version is `MARKETING_VERSION` in `project.yml`, which the widget extension shares. It stays
  above the old app's 3.23 and is raised past each version Apple approves, since approval closes a
  version to new builds. The build number is the commit count of HEAD; `scripts/env.mjs` refuses a
  shallow clone.
- `pnpm ios env` writes the local stack's addresses; `--production`, or `IOS_ENV=production` in
  the root `.env`, writes the production ones. `App.xcconfig`
  requires that file, and a Release build stops in its first phase when an address is empty, local
  or not https. A build keeps its addresses for its whole life.
- The site's address (`WSSiteURL`) serves shared links and the app's API: account deletion,
  offline packs, Library files, figures, a guest's notification device and donations.
- `PrivacyInfo.xcprivacy` declares UserDefaults (`CA92.1`, and `1C8F.1` for the App Group), no
  tracking, and the data kept with an account: email, name, user id, coarse location (the city),
  what a person writes (chats, bookmark notes) and the push token. The widget's manifest declares
  the App Group alone. Product interaction includes analytics for the app counts.
  For the release that starts these counts, keep App Functionality and add Analytics for
  Product Interaction, Search History and User ID in App Store Connect. All three remain
  linked to the user because the dashboard also counts saved account history. No data from
  these counts is used for tracking. Publish the policy before enabling the counts and
  coordinate the privacy label with the version available on the store.
- The Swift packages are pinned to exact versions.

### Data and accounts

- `supabase-swift` reads the tables and functions the site reads, decoded into the rows
  `packages/db` defines.
- Sign-in is Apple and Google. Passkeys stay on the site: the app neither signs in with one nor
  lists them. A kept session is signed out when Apple reports the credential revoked
  (`getCredentialState`, at launch and on `credentialRevokedNotification`), and when not found
  only for an account whose one way in is Apple. A role the build does not know reads as member.
- After any sign-in the account comes down as steps (`SyncStep.Kind` in
  `Features/Account/Session.swift`: profile, place, favorites, bookmarks). A new step is a case
  there and its function; the arrival screen lists it unasked. A session already on the phone at
  launch syncs the same steps without the screen.
- Offline (`docs/Features/offline.md`): the Quran, the Library and the communities are read from
  the phone's copy of the packs once it holds them (`ContentDatabase`, kept current by `Packs`),
  the network only before that and for what the packs leave out (a root's forms, timed transcript
  parts, a work's record). Search matches words on the phone (`LocalSearch`). Reads no pack carries
  keep their last copy (`Kept`). Pictures show from the phone's cache (`RemoteImage`, never
  `AsyncImage`). A failed screen reads again when the connection returns (`Connection`).
- Delete account asks, asks Apple again for an account that signs in with Apple, deletes through
  the site (`docs/Features/accounts.md`), then leaves the app as Reset does. Reset signs out and
  clears every preference, so the welcome shows again.

### Onboarding

One gate over the rooms (`Features/Onboarding/GateView.swift`), with a changing backdrop up to
Ready. First launch starts with the welcome (Apple, Google or guest). People coming from the old
app see From your earlier app. An account sees the religion step when it has given none
(`set_religion`), otherwise the arrival with its sync. The city step comes up if the phone has
no city, or has one the account brought back that does not follow this phone while location was
never refused here (`LocationAccess.asksCity`): a reinstall forgets the permission, and the
account never keeps that the city followed the phone. Not now keeps the city as it is. A Submitter chooses a community after the city, so those within 200 km lead
(`set_member`). Then come notifications, the AI permission and Ready. A sign-in made later
from Settings shows the account's stages alone, and asks for no permission again. The phone keeps track of first launch
(`ws.onboarded`), and the account's answers decide the account's stages. A name that is only
an email's own part is never used as a greeting.

The journey (`Features/Onboarding/OnboardingBackdrop.swift`) starts with a closed door that
opens once. The view goes through the passage when the welcome gives way. The earlier app and
account steps open into a gallery, the city onto a shoreline, the community onto lit windows,
notifications onto rings of light, and SubmissionAI onto the plasma's slow folds. The art
fades where it meets the words. The shoreline and plasma dissolve in with a small amount of
movement. Ready returns to the gallery the account steps stand in. Steps in the same
gallery keep its light moving. Skipped steps skip their views. A later sign-in starts inside the
passage. With Reduce Motion, the artwork shows a still frame.

### Routing

`App/Router.swift`. Every destination is a `Route`, with its screen in `Route.destination` and its
address on the site in `Route(path:)`, so a tap, a notification's path, a widget and a universal
link name a place the same way. One `Router` holds the room shown (remembered across launches) and
each room's stack: `show` pushes from where the person is, `open` goes to a room or opens a route
in its own room.

- Universal links: `applinks:` for `www.wikisubmission.org`, the bare domain and
  `web.wikisubmission.org`, and `webcredentials:`, in `project.yml`. The site's association file
  claims only the paths in `packages/site/src/app-links.json`, which the web's tests and
  `RouteTests` both read, so a claimed path the router cannot open fails a test. A claimed
  `/quran/` path that names no sura, or an artist link with no slug, opens the room's front.
  A shared chat (`/chat/<link>`) is not claimed and stays on the web.
- `Router.open(link:)` opens the app's own screen where it has one and the browser otherwise.
- The old site's addresses are kept apart in `App/OldSiteLinks.swift`, as the site keeps its own in
  `apps/web/lib/old-site/`: `/quran?q=`, a short query in the path (`/quran/2:5`, `/quran/sin`) and
  `/practices/ramadan`.
- A tapped notification reaches the router through the app delegate: the path waits in
  `Notifications.shared.opened`, which the scene opens, on a cold launch too. A notification
  arriving with the app open shows as a banner. No notification carries actions.
- A path opened from outside lowers Settings, Now Playing and a notification's sheet
  (`Router.outsideOpens`).
- The deck of cards is a `fullScreenCover` from the root (`Router.deck`); SubmissionAI and a
  verse's sheet rise over it, and only the reader opened from a verse's sheet closes it first.
- A link to a track waits in `Router.pendingMusic` and opens Music with the track in the player.

### The reader

- Two modes, Verses (the default, with the Arabic beneath) and Reading; word by word is a switch
  on Verses (`ReaderSettings.showsWords`). Settings kept with Words as a mode read as Verses with
  the Arabic and its words (`ReaderSettings.withArabic`). Reading can show the original Arabic in
  place of the translation, or set the Arabic, its transliteration and other translations beside
  each paragraph (`ReaderSettings.pairs`, a set of its own that starts empty; `Book.beside`):
  under it on a phone, in two facing columns on an iPad, the paragraphs shorter (30 to 80 words)
  and flush. Subtitles and Footnotes are switches in both modes
  (`docs/Features/reading-modes.md`).
- Verses is a lazy column; Reading lays the sura out whole for its paragraphs' true heights and is
  set by TextKit (`Features/Quran/BookText.swift`) as the site's `.book-flow` is. Reading gathers
  verses into paragraphs by the site's rules (a subtitle starts one; one ends after a verse with
  notes past 60 words, or past 170).
- A verse's card takes its height from its width in one pass, with nothing lazy inside it and no
  size learned after its first layout: its words stand in `WordColumns`, every word measured. The
  scroll holds the row at its top in place when a height above it changes, so a card that grew or
  shrank as it was scrolled up into kept the page from moving up.
- The open verse is its own object (`OpenVerse`), read only by the sheet's host and the rows it
  washes, so opening a sheet does not redraw the sura.
- A verse landed on is first set just at the page's foot without animation, then glided the last
  screen, since a glide over rows a lazy stack has not built jitters.
- A copy from Reading carries only what Reading shows: the translation, the texts beside it, its
  subtitle and its notes.
- Book in the reader menu raises the Quran as a PDF over the reader (`Features/Quran/EditionSheet.swift`),
  in the edition the menu's choices name: the translation, with the Arabic when it is on the
  page. The table says which build is current (`quran_editions`, its file's hash); the file is
  fetched from the site's address for it (`/quran/book/<key>.pdf`) with the Library's progress
  and read in the Library's PDF sheet. A build already on the phone is not fetched again, and
  offline the copy last kept is read.
- A root's sheet reads `quran_root` and `quran_root_verses` from the network.
- While a recitation plays, the page follows the verse recited, gliding it to a steady place near
  the top (`ReaderView.steady`). On iOS 18 a finger on the page, or a jump on the progress bar,
  lets the page go (`Follow`): it stays where the reader put it, and a small capsule over the foot
  (`JumpToLive`) names the verse recited with an arrow toward it, until it is pressed or the verse
  comes back into view. iOS 17 follows as before.
- Persian and Urdu are set in Amiri, the Quran face's family, and in their own direction
  (`translationFace`, `BookFace.naskh`, `directed`) wherever a translation's words stand: the
  reader's cards, its Reading mode, the Quran tab's verse of the day and its widget, search results
  and Now Playing's lines. From iOS 26 they keep the role's own line (`NaskhLine`); before it, the
  face's, which is a little looser. Left to the system they fell to a slanted Nastaliq
  face, set from the left, its lines all but touching.
- Recitation follows the site's: the Basmalah first where there is one, on into the next sura
  unless it repeats. A recitation still in progress (`in_progress`) pauses at a verse with no file
  and an alert says so, offering Browse All: a sheet of every sura with any verse recorded
  (`RecordedSheet`, raised over whatever is up, Now Playing included), whose Play All and rows
  play only the recorded verses (`Recitation.playRecorded`). On the lock screen, where nothing
  can be asked, it passes over them, and three in a row stop it.
- The suras' names come once from `Catalog`, which every row and the reader share.
- Arabic scripture is set in Amiri Quran, bundled from
  `apps/web/app/fonts/AmiriQuran-Regular.ttf`; the tokens name it (`WSTokens.quranFace`). SwiftUI cannot
  set a line shorter than its face's, so the Arabic stands taller than the web's. The one-glyph
  Basmalah stays in the system's Arabic, since Amiri draws it the width of the page.

### Search

- Submitting what names a place opens it at once (`SearchQuery.destination`): a verse, a range's
  first verse, a sura's number, an appendix, each checked on the phone against the verse counts
  (`VerseKey.counts`). A number no sura has searches the words.
- The ranked search is the ai service's `search` task over the scope (`SearchService.ranked`) and
  the overview its `overview` task. In Scripture the Quran's word search runs beside them
  (`search_quran`, `search_quran_documents`, matched on the phone once it holds the Quran) and
  stands in under Everything when the ranked search cannot be made. With AI off, the word search
  alone runs, and Best matches holds its five closest verses with the way to all of them, so a
  search answers before a set is chosen; Android does the same. The site always ranks.
- The scope is Everything or one Library section (`library_shelves`, `Scopes`). A search is never
  narrowed to one sura, from the reader or anywhere else.
- The service names an excerpt by its path on the site, which the router reads (`ResultLink`); the
  chat's source chips open the same way.
- Select chooses any result from any set, verses, subtitles, footnotes, the appendices'
  passages and every ranked kind, and acts on them as the site's selection does: the book's own
  in its order, then the rest as chosen (`ChosenResult`).

### Practices

- Times are worked out on the phone (`Shared/PrayerSchedule.swift`, `adhan-swift`, Karachi, as
  `packages/practices` does), so the app and the site agree and the app needs no network. A
  seventh of the night applies past 48 degrees north or south. Civil days are aligned at solar
  noon, so a place across the date line reads right.
- Times are said by `Clock.time`, in the region's own clock.
- The month of fasting is the site's `fastingMonth` ported rule for rule (`FastingMonth`).
- Prayer direction has two methods, the old app's: North America, the planar angle to the Kaaba
  (21.4225241, 39.8261818), and Worldwide, the great circle's initial bearing. The city picks
  North America inside latitude 5 to 83 and longitude -170 to -50 and Worldwide elsewhere, until
  the person picks one (`ws.qibla.method`). The dial uses true north from any valid reading;
  before the location fix, the magnetic reading turned by the offset last seen
  (`ws.qibla.declination`). The name a person sees is Prayer direction.
- Every way a city is kept or removed goes through `Session.keepPlace`, which marks it as waiting
  until the account, or a guest's device record, has it, sends it again when the connection
  returns, and holds it over the account's older row at a sync.
- A city that came from the phone's location follows the person (`PlaceFollower`): at a sign-in,
  when the app comes to the front (at most every five minutes), and at once when Practices opens
  or comes back to the front and when Your city opens; the five minutes count from the last look
  that found the phone. It uses one approximate fix, only where location is already allowed, and a move past
  20 km becomes the city. A city chosen by name stands still.
- Within the hour before a prayer the Practices tab carries the time left as its badge
  (`PrayerStanding`), and Now for five minutes once it has begun.
- The app marks no prayers; `prayer_marks` goes unused.

### Music and the player

- One `Player` for the app, with the lock screen's controls. On iOS 26.1 the mini player rides the
  tab bar as its bottom accessory, on a full row above it, since the bar never shrinks; before that it floats above. A ring in the accent round its
  artwork (`PlayRing`) shows how far it has played: a recitation over its whole queue, anything
  else over the one item. While a verse plays, a reciter menu stands before play or pause and
  changes the voice from the verse playing (`quran-data.md`). The reciters' pictures, their order and
  the one heard until another is chosen are the dashboard's (`quran_reciters`). A call or another app's audio
  pauses it and it resumes when the system says to; headphones taken out pause it.
- Now Playing opens a track on its artwork, the lyrics glyph orange where it has them (`music.md`, The
  player). The heart stands in the foot; the menu, with all a track's row offers (`TrackMenu`), beside the grabber, which lowers the sheet
  as the system's players do, so it has no x. A picture still loading is the plain fill
  (`PictureFill`).
- Audio comes from the public `quran-audio` bucket (`<reciter>/<chapter>-<verse>.mp3`) and the
  public `music` bucket.
- Shuffle and repeat follow the site's rules. A song fades into the next on a second `AVPlayer`;
  a verse or a Library recording never does.
- What a list of songs or a Library recording leaves in the player is kept under `ws.music.place`
  (`KeptPlace`), so a relaunch finds it paused where it was. A recitation is not kept.
- A hosted recording plays from the moment a citation names (`?t=`), sought once the file is
  ready. A video shows in Now Playing (`VideoStage`), goes full screen on its side, and moves into
  picture in picture when the app is left. Its transcript reads the timed `library_text_parts`
  from the network. A transcript, a recording's or a recitation's verses (`TranscriptView`), follows the
  lit line with its top a third of the way down, raised for a long verse so it reads from its
  start and never under the fade, as the site's does.

### Library

- A row of works is drawn in the look most of its works take (`WorkLook`, as the site's
  `workLook`). A card says its title and the one line its shelf chose (`Work.words`); its long
  press is the system's context menu, what the card leaves out as its preview (`WorkGlance`)
  over Share (`submission-library.md`, Cards). Its topics stand at its foot, pills on one line
  that scrolls and fades (`WorkTopics`), read with the front's pictures.
- A hosted PDF is read in place (`WorkPDF`, PDFKit, fetched once to the caches) at the page a
  citation names.
- Other files download in a background session (`Offline/Downloads.swift`,
  `BackgroundDownloads`), so a fetch carries on while the app is away and a launch finds it again.
  A fetch stopped and begun again at once keeps the new one: while its request is signed, the
  stopped task's end is not taken for it.
- A work's Ask opens the chat with answers drawn from that work alone (`Route.chat` with `work`).
- A topic's page is one read, the site's (`library_topic`). Its account draws a verse cited on a
  line of its own as its card (`OverviewSection` with `cards`), those verses read before the
  page stands (`StudyVerses.readAhead`) so no card comes in empty, and the Overview ends on the
  way into SubmissionAI where the topic's passages once stood. Library opens on the site's line
  about verifying what SubmissionAI wrote, and Works are the Library's rows (`WorkRow`), each with
  what it has to do with the topic; a page kept from before that read has the title alone.

### Communities

- Areas are ordered by nearness: the person's community's area, else the one nearest the kept
  city, else the one holding the phone's region. Communities within 200 km of the kept city are
  marked Near you.
- A gathering's schedule, names and order follow the site's (`Meetup.schedule`, `Meetup.title`,
  `Meetup.ordered`). A single date that has passed is shown nowhere.
- On a community's page, someone signed in sees Edit when they keep the community
  (`Contribute.standing`), which raises `CommunityEditor`, else Request to manage, or Requested
  with Withdraw. Permissions lists each grant (`contribution_access`, left through
  `leave_contribution`) and each open request (`withdraw_contribution_request`).

### SubmissionAI

- The chat is `POST ?task=chat&stream=1` on the ai service, newline-delimited JSON parts, with the
  session's token or the anon key, as `apps/web/lib/ai/chat-session.ts` asks it. `deep` is true
  only where an account chose Deeper (`ws.chat.deep`); a guest is never given a deeper answer.
  Where a deeper answer is refused because the day's are spent, the chat asks again in Fast under
  the same send and says so.
- AI permission is asked before use (`Features/Assistant/AIConsent.swift`), naming the providers
  with the privacy policy, since sharing with a third party's AI is disclosed before the choice.
  Both AI request clients check it before sending. Declining keeps the Quran's word search. The
  choice is kept on the device alone and Reset clears it.
- Every way in that offers a question fills the field (`Route.chat(draft:)`); nothing is sent
  until the reader sends it.
- The conversation lives apart from its screen (`ChatSession`, the one in hand in `ChatStore`),
  so an answer on its way goes on when the chat is popped or a source pushed over it. Every way
  in starts a new chat (Ask SubmissionAI, a verse, a work, an overview, a draft), which stops the
  old one's answer, except a plain open while the last is still answering, which comes back to
  it; a kept chat opened from History is that one. The site's chat does the same (`chatAnew`).
- The chat's bar holds the usage gauge, New Chat (only once something is said, as the site's
  bar has it) and More, whose first item is an account's Chats. New Chat comes and goes only on
  a send, New Chat itself and Delete chat after its question, never while More's menu is open:
  an item added to the bar under an open menu rebuilt it and ended the app on iOS 26.
- The allowance (`AllowanceStore`) is an account's from `my_ai_allowance` and a guest's from the
  service's `allowance` task. Its gauge is in the bar from the first frame, since an item added to
  the bar later rebuilt it under an open menu and ended the app on iOS 26.
- Signed in, a conversation is kept on the server as the site keeps it (`ai_conversations`,
  `ai_conversation_messages`), renamed through `rename_ai_conversation`, removed through
  `remove_ai_conversations`, shared through `share_ai_conversation`. A guest keeps the turns in
  hand and shares through the service's `share` task. Sources are kept raw, since an answer's seal
  is made over their exact text.
- A refusal or a limit (`AssistantClient.Refusal`) is a notice, not an answer. Its reset time is
  set as a date, never text, which the citation linking would read as a verse.

### Notifications

- The groups are Prayer times, Fasting, Reminders and Announcements (`NotifyGroup.welcomed`), and
  Contributions for an account. The prayer lead is 0 to 30 minutes (`notify.prayer.lead`); the
  sound is `notify.sound`; Pause all is `notify.all` kept as its opposite.
- Turning on registers the APNs token: signed in through `register_notification_device`, as a
  guest through the site's `/api/notifications/devices`. A guest's record id and secret are kept
  in the keychain, which a reinstall keeps, so a reinstalled app proves its record and rotates the
  token.
- The device registers again on every launch, sign-in and sign-out. Registering never writes a
  choice: choices are written only when made in the app, and only those changed, so a change on
  the site is never undone by the app opening. An account's go to `preferences`; a guest's and its
  city go on the device's record (`set_notification_device`).
- iOS keeps a permission the old app was given, so the onboarding step says notifications are on.

### Design

The rules are `docs/Rules/ios.md` and `docs/Rules/design-system.md`. What the code provides:

- Glass (`Design/Glass.swift`): Liquid Glass on iOS 26 and the tokens' materials before it.
  `glassSurface()` is a card; `solidSurface()` is the solid card on every version, for grouped
  rows (glass's shadow grows with its height) and a face that turns in perspective; `floatingGlass` is what floats over text. System
  chrome is never restyled.
- Backdrops (`Design/Backdrop.swift`, `docs/Features/backdrops.md`): the site's drawings ported to
  Metal, one pass, drawn at a point to the pixel at 30 frames a second. `drawing` names the
  scene, `prominence` raises the accent's gain, `hue` draws a room's own tone, `drawnHead` opens
  a room on one. Reduce Motion
  shows one settled frame.
- Sections: `pageSection(band:drawing:)` sets a front's sections on the page or band in turn.
  Explore gives the Library its shelves and Communities its lit town.
- Margins (`Design/Margins.swift`): a page's side margin is the system's, read from the window
  and taken through `pageMargins()`. The tokens' `pageMargin` stays the web's.
- Rows: `Shelf` (`Design/Shelf.swift`) is the row of cards every room uses.
- Tiles: `Design/GeometryTile.swift` draws the site's filled tiles (`docs/Features/geometry.md`);
  `ChapterTile` is a sura's, toned as `apps/web/lib/quran/chapter-tile.ts`.
- Waiting: every wait is the tracing star (`Design/ThinkingStar.swift`). `LoadState`, search and
  a busy button take it; there is no spinner. A chat's answer on its way is the one other wait:
  the typing indicator (`Design/TypingIndicator.swift`), three dots in a bubble, as Messages
  shows a reply being typed.
- Arrival (`Design/Arrival.swift`): `LoadState` fades its content in, and rows that ask
  (`arrives()`) rise in order. Only what is drawn in the first second moves, and nothing under
  Reduce Motion.
- Haptics (`Design/Haptics.swift`): one vocabulary (`Haptics.Kind`) through UIKit's generators or
  `sensoryFeedback`. Core Haptics is never used, since it plays past the system's settings. The
  button primitives carry their own feel (`felt`).
- Scroll progress (`Design/ScrollProgress.swift`): a bar a long scroll can take, in the reader and
  the documents. A scroll holds a `ScrollProgress`, lays `tracksProgress` on itself (iOS 18 and
  later; before, the bar stays hidden) and sets `progressBar` with how to jump and name a place.
  While a finger is on it the back swipe is off (`BackSwipe`).
- Glass that moves is animated flat; the deck's card turns by a flat scale.

## Widgets

Two widgets in one extension (`apps/ios/WikiSubmissionWidgets`, bundle id
`com.motoread.QuranicLabs.Widgets`, embedded in the app). `apps/ios/Shared` is compiled into both
targets and uses Foundation, UIKit and adhan only, so the extension pulls in none of the app's
types. Both targets need the App Groups capability with `group.com.motoread.QuranicLabs`.

Prayer times: the kept city's prayers on the Home Screen (small, medium) and the Lock Screen
(inline, rectangular, circular).

- The app writes the kept place as JSON of a `PracticePlace` to the App Group's defaults
  (`ws.widget.place`) from `LocalStore.update`, which every change passes through, and once at
  launch, then reloads the timelines.
- The widget works the day out itself with `PrayerDay`, so it agrees with the app to the minute.
  Its timeline has an entry each minute for an hour and at each of the day's moments within it. An
  hour and not longer: WidgetKit draws every entry as a timeline is delivered, and more held the
  widget at its placeholder. The system's relative text is not used, since it counts seconds.
- With no place it says to choose a city. A tap opens Practices.
- Where iOS draws the widget in one tone, the system's hierarchy stands in for the inks and the
  next prayer takes the tint (`widgetAccentable`).

Verse of the day (`apps/ios/WikiSubmissionWidgets/VerseWidget.swift`): the day's verse over its
sura's painting, small and medium on the Home Screen and rectangular on the Lock Screen.

- The app writes `WidgetVerses` to the App Group's defaults (`ws.widget.verses`): the day it is
  for (UTC), the day's verse with its theme, the reader's translation, and a pool of forty drawn
  from the whole book (`VerseWidgetShare`). Written as the Quran's front loads and once a launch,
  and only once a day in one translation.
- Another verse is an interactive button (`AnotherVerseIntent`) that draws from the pool and
  keeps the draw as `ws.widget.verse.drawn` with its day, so the widget opens on the day's verse
  again tomorrow. A day the app has not been opened on shows one picked from the pool (`dayPick`).
- The painting is read from the app's own bundle (`VerseCover`), so the extension carries no
  second copy of the covers; where none is made, the sura's tone (`Shared/ChapterTone.swift`).
- A tap opens the verse in its sura.

## What it stores

`AppActivity.swift` keeps the last counted UTC day for each activity in UserDefaults. On coming to the front
or reconnecting in front it reports once a day with the public client, even for a guest.
The app checks the guest's local History setting or reads the signed-in account's setting
before sending. It skips the count if History is paused or the setting is unavailable.
Reading visits, searches and playback starts each have their own daily count. Only the
activity, platform and sign-in status go to the public counter. Offline events are not queued.
The web dashboard shows estimates for both apps (`docs/Features/dashboard.md`, App activity).

On the device, each record in the shape the backend keeps for an account, so signing in carries it
across unchanged (`App/LocalStore.swift`, versioned JSON in
`Application Support/WikiSubmission/local.json`):

- Bookmarks: `{kind, ref, note, tags, created_at}`, a row of `bookmarks`. The kind is `verse`
  (`ref` a verse key), `chapter`, `appendix` or `work` (a Library work's slug). Written through
  `set_bookmark` and `remove_bookmark`. Signed in, each change writes through at once; a sign-in
  merges both ways and a launch takes the account's list, so a removal on the site holds.
- The prayer place: a `practice_places` row (`label`, `latitude`, `longitude`, `time_zone`),
  written through `set_practice_place` and `remove_practice_place`.
- Favorite tracks: `music_favorites.track_id`, through `set_music_favorite`. A change the account
  has not taken is pending and goes up at the next sync, then the account's list stands.
- History (`reading_history`, `search_history`, through `record_reading` and `record_search`): a
  guest's, or what the account has not taken yet, in
  `Application Support/WikiSubmission/history.json`; cleared at sign-out and Reset.
- UserDefaults, every key under `ws.` and named once in `Preferences.Key`
  (`App/Preferences.swift`): the onboarding seen, the tab, the reader's settings
  (`ws.reader.settings`), the last verse, recent suras, pending bookmark, favorite and place
  changes, the notification record and choices, when the packs and a following city were last
  checked, the notices and What's New seen, and `ws.storeVersion`.
- The offline packs' tables, in `Application Support/WikiSubmission/content.sqlite`, and the last
  copy of reads no pack carries, in `Application Support/WikiSubmission/Kept/`. Both are left out
  of iCloud backups.
- The Supabase session, in the keychain. iOS keeps keychain items when an app is deleted, so the
  first launch of every install removes it (`LegacyMigration`) and a reinstall starts signed out.
- The avatar: the public `avatars` bucket under the account's folder, pointed at by `set_avatar`
  and released by `clear_avatar`. The picture shown is `avatar_path`, else the provider's
  `avatar_url`, else a monogram.

Reset and Delete account clear the preferences and the local store but a guest's bookmarks. An
account's bookmarks and favorites leave with its sign-out. The reader's settings and the reciter
are device settings.

## Moving from the old app

The app ships under the old app's bundle id (`com.motoread.QuranicLabs`, last 3.23), so it arrives
as an update over the old app's data. On the first launch `Legacy/LegacyMigration.swift` sets
aside two things into `EarlierApp`: the Quran bookmarks (both old formats, deduplicated, each
one's category as its tag) and the prayer city. The onboarding offers them (Keep, Use live
location, or Start fresh) and either answer removes the record. The old reader's switches (words,
Arabic, transliteration) are restored outright where they were turned
(`LegacyMigration.readerChoices`). Then every other key, the SwiftData store, the caches, the
keychain's items and the pending and delivered notifications are removed. When what is worth
offering cannot be written, the migration removes nothing and is not marked done, so the next
launch tries again.

It runs again whenever the old app has run since this one last swept
(`LegacyMigration.oldKeys`, or its SwiftData store): what it held is offered again, a session it
may have written is signed out, and `ws.onboarded` is cleared. Its tests run without the keychain,
files or notifications (`touchesDevice`), and the app starts nothing of its own while it hosts
unit tests.

## What it touches

Supabase Auth (Apple's and Google's sign-in), the tables and functions above, the `quran-audio`,
`music` and `avatars` buckets, the ai service, the site's API (`/api/packs`, account deletion, a
guest's notification device, donations), the Swift tokens package, and `pnpm icons`, which writes
the app's icon and mark.

## Not yet

Not tried on a device:

- Provider sign-in on a release-signed phone, including a cancelled attempt and an account the
  site already has.
- Universal links: a fresh install, a tapped link and a path the app leaves to the browser.
- A notification from production received and tapped on a release-signed phone.
- The Prayer times widget: each family in each rendering mode, a city changed in the app reaching
  it, and the tip going once the widget is added.
- Offline beyond the word search: the other rooms in Airplane Mode, a first launch with no
  connection, the Library's text waiting for Wi-Fi, and what the connection's return does.

## Decisions

- 2026-12-27: At the owner's request, Persian and Urdu are set in Amiri in place of Geeza Pro, which
  looked nothing like the Arabic beside it. The Verse of the day widget, a sura's subtitles, the
  Basmalah's translation and Reading's notes, which had left them in the system's face, take it too.
- 2026-12-27: At the owner's request, the mini player keeps a full row above the tab bar. The bar used to shrink on a
  scroll and take the player in beside it, where a verse's name was cut to three letters.
- 2026-12-25: A verse's words are set by a layout of their own (`WordColumns`), in the same equal
  columns, in place of a lazy grid whose columns were counted after its first layout. A reader
  reported that with word by word on, the page would not scroll up.
- 2026-12-25: At the owner's request, a chat about a verse, a sura or a work sets its questions one to a line
  at the page's edge. Dealt into the day's wall they stood ragged, one row wider than the page.
- 2026-12-24: Now Playing is the system's sheet on every iOS version. From iOS 18 it had zoomed out
  of the mini player, and a pull down shrank it into a floating card instead of carrying it with
  the finger.
- 2026-12-22: At the owner's request, as on the site, a topic's Library asks for each statement to be
  verified in its work, and its Works say what each has to do with the topic.
- 2026-12-17: At the owner's request, the topics directory opens as a grid, with the site's choice of
  grid or list in its bar, and its search is a button there. The field had gone away with the scroll,
  and words that named no topic left an empty page; they go on to SubmissionAI, as on the site. The
  site's orders (statements, name, works) are not in the apps.
- 2026-12-17: At the owner's request, a Library work's page opens as the site's does: its title, then
  one line in the light style (`Lede`), and a shade toward the band at the head's foot (`pageHead`).
  The line is the work's about, or its credit and year where it has none; the credit is under About
  this work either way. The about had been body copy under a small credit, and the head had no end.
  A page of a long work has its chapter under its title the same way.
- 2026-12-16: At the owner's request, Explore holds Topics between Communities and the Library, as
  the site's home does, and the book's Explore chip takes its smaller tiles in three rows, where it
  had three rows of larger ones. View all stays under the chip's tiles. A word wider than a tile
  breaks at a syllable (`hyphenated(within:font:)`), as on the site: the smaller tile cut it at
  any letter. The Quran tab's and Search's grids are as they were.
- 2026-12-16: What iOS allows is read in one place and again each time the app comes to the front
  (`Notifications.allowed`, `LocationAccess.following`), where four screens had each kept a copy
  from when they opened. A permission given in iOS Settings shows at once and registers the phone
  then, not at the next launch. A city that followed the phone and no longer may says live
  location is off. First launch asks for location even where the account brought the city back.
- 2026-12-13: Reading sets texts beside each paragraph, as the site's does. The set is kept as
  `pairs` in the reader's settings; an earlier build reads the rest and, saving, drops the set.
- 2026-12-12: In Reading the reader's header names the sura alone, without the verse count: a
  line holds several verses, so the count guessed and could stand short of the last verse at the
  sura's end. Verses keeps it. Android does the same.
- 2026-12-10: A verse's sheet sets its card without the key column (`VerseRow`'s `keyed`), so the
  verse takes the card's whole width; the sheet's bar names the verse. Android does the same.

- 2026-12-10: At the owner's request, New Chat is left out of the chat's bar until something
  is said, rather than standing dimmed, as the site's bar already had it.
- 2026-12-10: At the owner's request, every artwork at a row's or a tile's size (a sura's
  painting, a track's artwork, a genre's tile) stands inside a hairline rim in the `card-edge`
  ink (`artworkEdge`), so the Chapters grid's paintings keep their edges against the page and
  each other in both appearances; the site's `Row` artwork and `Artwork` draw the same. Rows in
  columns (`RowShelf`) settle a column on the margin when swiped. Explore's book section ends on
  Recent (`RecentShelf`), as Search holds it, nothing while History is empty; the site's home
  closes its Final Testament the same way. The compact day row's cards are as wide as the Quran
  tab's, as the site's are, and the Daily reading's card stands wider still where Learn and
  Flashcards need the room (`WideEnough`): narrower, Flashcards was cut short.
- 2026-12-09: At the owner's request, Explore's View all is a small glass button with its
  chevron under the subjects' tiles, as See all ends a row, not a shelf's name over them. The
  suras' order stands before the list glyph and is glass like it, and Explore's chips end on it
  while Chapters shows, as the site's home sets it. Under Ask SubmissionAI, the Quran tab's day row stands compact
  (`TodayRow(compact:)`): the same cards with nothing left off, a little narrower, the row at
  least 240 points tall (280 on the Quran tab, as the site's `day-row`). The site's home carries the order at
  its chips too and the order before the list; it keeps its View all and closes the section on
  the same row compact (`QuranHead`).
- 2026-12-09: At the owner's request, Explore's book row, on its Explore choice, opens on View
  all, a shelf's name with its chevron (`ShelfHeader`) rather than a button, every subject as
  cards in their sheet, over four dozen tiles of every kind mixed in three rows, in place of the
  kinds to choose and the search at the row's end. The site's home sets the same, with no kind
  named over its tiles. The day's questions stand in one row that loops rather
  than a wall of three, on both platforms, so the section is less crowded.
- 2026-12-09: The app's tint is the accent again, at the root and on the window: the owner
  reported twice that the app read as the system's white and black with no violet. The tab
  chosen, a bar's buttons, menus (glyphs and checkmarks alike), alerts and links take it; glass
  buttons, chips and row glyphs keep the ink they are given by name. This replaces the first ink
  at the root (2026-12-07), whose cause, a menu's glyphs violet beside white checkmarks, came
  from screens setting the ink themselves; none does now.
- 2026-12-08: The community and religion choosers, opened as sheets, stand whole from the first
  frame; their parts enter one after another only as onboarding stages. A stage's title keeps
  its gap (`sm`) over its line; widening it for the thanks after a contribution was put back,
  and the thanks got a section of its own instead (`docs/Features/donate.md`).
- 2026-12-06: Browse All replaces Play Next in the alert for a verse not recorded yet; the
  sheet rises from UIKit over whatever is on screen, since a sheet at the root cannot rise over
  Now Playing.
- 2026-12-05: A chat's answer on its way is a typing indicator rather than the tracing star.
- 2026-12-05: A screen pushed on a room's stack takes the room's first ink for its bar, so its
  glyphs no longer fall to the accent. Community and Religion, raised as sheets, carry the
  inline bar with Close, as every sheet does; the in-page title and Cancel are gone.
- 2026-12-05: Searching within one sura is gone, on the site and in the app.
- 2026-12-05: A chat's answer goes on when the chat is left; it no longer stops on disappear.
- 2026-12-05: New Chat stands in the chat's bar and Chats moves into More, as Messages and Notes
  keep compose in the bar.
- 2026-12-05: Explore's closing card opens the site in Safari's sheet, so a look at the site
  leaves the reader where they were.
