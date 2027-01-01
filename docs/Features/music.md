# Music

Tracks shared by the Submission community, heard free at /music, with a player modeled on Apple
Music's, and shared under Contributor. Update this file in the same change that makes it stale.

## What it is

A track is one recording, credited to one artist or more in order (the first leads), filed under
at most one genre, dated in full, with its own cover where it has one, optional lyrics, and why
WikiSubmission may share it. A track can be featured. An artist has a picture and a bio and a page
of their own. Listeners browse, play, shuffle and repeat; one player serves the whole site, so a
track plays on from page to page; a listener keeps favorites, a guest's in the browser until they
sign in.

## Where it lives

- /music: set as the Quran's front is. At its head, under the title Featured, the featured tracks as a row of square cards that
  swipes, three or four across a wide screen and nearly a phone's width in the app,
  at a card row's own gap, each its artwork in the day card's frame (`DayCover`), or without
  artwork its tone unshaded with a note at its top trailing corner, the card itself the press that
  plays it from its start, a capsule reading Playing only while it plays, then Favorites and Shuffle in glass
  (`MusicHead`). Then Genres, one row of glass buttons (`GenreShelf`, `GenreRow` in the apps); Artists, one
  row of pictures; and last, since it is as long as the page, every track as a list, the newest first
  (`TrackList`). Every artwork stands inside a hairline rim (`Artwork`, `artworkEdge`).
- Every page stands under Music's bar (`app/music/music-bar.tsx`), as the Library's do: All, Tracks
  and Favorites as one choice, or, on a genre or an artist, the way back to Music and the page's
  name. It ends on Music's search (`search.md`): the first artists before anything is typed, then
  the artists named and the tracks by title, artist or genre. In the apps
  a button in the room's bar opens the field under the title, where it stays as the page scrolls.
- /music/tracks: every track, the newest first, as a list with Play and Shuffle; the app's
  Tracks page (`TracksView`), which that address opens, is the same.
- /music/<genre>: the same for one genre, with Shuffle alone beneath its featured cards and no
  Genres. An artist's and a genre's page have Share at the head's end, in the apps in their bar.
- /music/artist/<slug>: the artist's page. /music/track/<slug>: a track's address, all of Music
  opened on it. /music/favorites: the listener's favorites. /music/sitemap.xml lists the public
  pages.
- /dashboard/contributor/music: one page for all of it, and a page for each track, artist and
  genre (In the dashboard, below).

| Path | Holds |
| --- | --- |
| `apps/web/app/music` | The routes; `app/music/featured-cards.tsx` (the head), `app/music/genre-shelf.tsx` and `app/music/track-list.tsx` are the page's rows, `app/music/page-ends.tsx` what stands over an artist's or a genre's title |
| `components/music/music.tsx` | `MusicProvider` and `useMusic`, the player's state, in the root layout |
| `components/music/now-playing-bar.tsx`, `components/music/now-playing.tsx` | The mini player above the dock, and the full player |
| `components/music/favorite.tsx` | The heart |
| `lib/music/index.ts` | The bucket, file types, addresses, credit lines, rights and dates |
| `lib/music/catalog.ts` | The public reads and a listener's favorites |
| `app/dashboard/contributor/music` | The dashboard: `home.tsx`, `track.tsx`, `artist.tsx` and `genre.tsx` are its pages, `wave.tsx` a recording as it sounds, `music.ts` the words and rules they share, `reads.ts` and `actions.ts` what they read and save |
| `packages/db/supabase/functions/ai/covers.ts` | The worker that draws the covers asked for |
| `packages/ui/src/media.tsx`, `packages/reader/src/dock.tsx` | The player's primitives and `DockMiniPlayer` |
| `Player.swift` | The app's player |

## How it works

### The player

Every surface that plays draws with the same primitives (`Artwork`, `TrackRow`, `MediaTile`,
`PlayButton`, `PlayerToggle`, `VolumeSlider`, `RepeatButton`, `Scrubber` and the glyphs), which
`docs/Rules/primitives.md` describes. Here: a track's artwork is its cover, else its first
artist's picture, else a note on a tile tone its id picks. That tile is only for a track with no
picture, or one whose picture failed: while a picture loads there is the plain fill alone, and a
featured card's shade and words come in with it. A track released in the last seven
days carries a NEW pill (`isNew` in `lib/music/index.ts`); in a track list it stands beside the title, or
leads the line beneath where the title needs the whole line. In a track list a "..." menu stands
beside the length (`apps/web/components/music/track-menu.tsx`, `TrackMenu` in the apps): Play Next, the
heart, its artists' pages, Download and Share, each led by its glyph. Download saves the recording under
the track's name: in the browser, to Android's Downloads, and on iOS through the share sheet once it is
fetched, the menu offering to stop it meanwhile. The dashboard's lists carry the same menu on a live track,
with Open, to the track in Music, in place of Play Next, and Download track beside Download artwork,
which is there where it has a cover of its own; its pages open in a new tab.

The mini player (`DockMiniPlayer`) is one capsule of the dock's floating glass above the dock:
artwork, title and artists, then the track before (on a desk), play or pause and the track
after, a hairline along its foot filling as the track goes, and an x that stops the music. A
press on it opens the full player, the one sheet at its full height with no scroll on any
screen: Share and an x in its bar, the x putting the sheet away while the music plays on; the
artwork (`MediaStage`); the title the width of the sheet, over the artists (each to theirs); the
scrubber, then shuffle, before, play or pause, after and repeat, the volume (not shown on iOS,
which leaves it to the phone's buttons); and at the foot the lyrics, the heart and Playing next. In
the apps the grabber lowers the sheet, as each system has it, with no x; More stands at the
head with all a track's row offers (Favorite, the artist, Download, Share), and shuffle and repeat stand over the queue. The player always opens on the
artwork. The lyrics glyph is the system's orange (`warning`) where a track has them, the filled
glass of a choice made while they show, and dim where it has none. Lyrics and the queue show in the
artwork's place with their ends faded and no scroll bar (`MediaScroll`, `softEnds` in the apps), and
lyrics opened stay from track to track while the sheet stands. A line of the lyrics in square
brackets ("[Chorus]") names the part beneath it: it shows without its brackets as a small heading in
the second ink (`label`), apart from what is sung. A press on a track in Playing next
plays from there.

A track plays from the list it was chosen in. A list's Play stands only while none of its tracks
is in the player (`PlayActions`); once one is, the list keeps Shuffle alone. Shuffle plays the
list in an order of chance, the track playing first; turned off, the list's own order comes
back. Repeat plays the list again after its end, or the one track again; off, the music stops at
the list's end, the last track paused in the mini player. Past three seconds in, the step back
starts the track again. A press on the track already in the player, in a row, a tile or a card, starts
it again, as Apple Music's does, in the file it has; play and pause are the player's.

A song fades into the song after it: within five seconds of its end
(`motion.duration.crossfade` in the tokens) the next song starts silent on a second player and
the two volumes cross on an equal power curve. The player moves to the next song as it begins.
Only song to song: a Library recording or a video, repeat on the one track, the list's end with
repeat off and the Quran's recitation never fade. A pause, a seek, a step or a stop during a
fade lets the old song go at once. On the site it needs a browser that lets a page set the
volume (not iOS) and that starts the second element unasked; otherwise one song follows the
other. The app's two players are `engine` and `spare` in `Player.swift`, which change places at
every fade.

The system's controls (lock screen, headset, media keys) pause, step and move the place, with
the title, who it is by, the artwork and the length. On the site the music and the recitation share
the page's one system player through `apps/web/lib/system-player.ts`: whichever last played speaks, and the
other clearing itself never empties it. A private tab in Safari shows no title or artwork whatever a
page says. The queue, the place and the settings are kept in the browser, so a return finds
the track paused where it was left; stop clears them. The app keeps them on the phone the same
way (`KeptPlace`), a list of songs or a Library recording, never playing on its own at launch; a
recitation is not kept. Either keeps them only an hour past the listener's last play, pause or
choice (`PLAYER_KEPT_FOR` in `lib/audio-focus.ts`, `Player.keptFor`): a later visit or launch
finds no mini player, and a tab or the app come back to after standing paused that long lets
what it held go, the recitation's too. A place kept before the time was kept with it counts as
old.

A recitation runs verse into verse without waiting on the network: the site warms the verse
after the one playing on a second element, and the app fetches the next three into its caches
(`Ahead.swift`), playing each from the phone; the folder is let go at a stop and emptied at
launch. A sura's first verse, which the next sura brings only once it comes, still streams. The
app shows the wait where the pause stands only once it has lasted 0.4 seconds, so the step from
one verse to the next never flashes it.

A Library recording plays in this player too (`submission-library.md`): its credit, Share and no
heart, fifteen-second skips in place of the steps, no shuffle or repeat, Open in Library, and
its transcript at the foot.

A sound from Studio plays here as well (`studio.md`): its collection as the line beneath it, the steps
going to the chapters or verses beside it, in order and once whatever shuffle and repeat are set to,
no lyrics or heart, and Open in Studio at the foot.

Outside the Quran the mini player rides in the site's dock, which stays up as the player alone
(the Dock's `bare`) while a track is in the player; on a page that rests a search the player
takes the search's row, the search drawn in to a round button at its trailing end
(`site-search.tsx`, the Dock's `yields`). Inside the Quran it rides in the reader's dock the
same way; the apps keep it on a full row above their tab bar. While a
sheet is up the mini player steps aside and the music plays on. The hairline and the scrubber
read the player every frame while it plays (`usePlayhead`); the seconds in are kept apart from
the rest of what `useMusic` gives, so only the playhead's readers follow them. The recitation's
mini player reads its verse the same way (`useRecitationProgress`), so its hairline glides
rather than stepping each time the player tells its time.

A file that does not load or play is said in a toast (`DID_NOT_PLAY`), and play loads it again
from where it stood; nothing is skipped. A track restored from the last visit that fails is
said only once it is played, and a browser's refusal to start unasked is not a failure. The
site's music and the Quran's recitation share the sound (`lib/audio-focus.ts`): whichever
begins, the other stops. The site's other tabs are told as well and pause what they play, each
keeping its track and place, so two tabs never sound at once. A stop there would clear the kept
place, which every tab shares. Files stream straight from the public bucket; a file's name is new
each time it is replaced, so no cache serves the one before.

### Favorites

The heart keeps a track as a favorite: the account's for the one signed in
(`set_music_favorite`); a guest's in the browser under `ws.music.favorites`, by id, the newest
first. On sign-in the browser moves them to a list kept under that account before sending
them. A failed upload waits there for the same account. If the browser has no room for the
copy, the guest list stays put and the import waits.

The site and both apps read account favorites in pages of 1,000, newest first with track ID
breaking ties. On the site, the heart waits for the first read. Writes to the same track run
in order with the original account's token. Only the latest can restore the last accepted value.

On iOS and Android, removing a guest favorite cancels the local addition. It leaves the
account's favorites alone at sign-in. When the phone reads the account's list, it keeps
changes that were waiting when the read began or were made during it, even if the account
has already accepted them.

/music/favorites lists them, the latest kept first, with Play and Shuffle, the account's or a
guest's (`app/music/favorites/guest-favorites.tsx`, read as published tracks through
`guestFavoriteTracks`). Its empty state has Browse music; a guest's list that could not be read
says so with Try again. On Music's own page, on the site and in the app, the latest dozen kept
are a row of artwork under a heading that is the way to all of them, shown only once a track is
kept.

A track kept or let go is said in the player's toast (`favoriteSaid`); a write that fails puts
the favorite back and says so. A read of the account's favorites that fails leaves them unknown,
never none, and is made again when the page is come back to. In the app a favorite is marked by
a haptic (`Favorites.set`).

### Pages

The Media directory links to Music. The catalog and player live on Music.

An artist's page: their picture whole, a square as wide as a phone's column and 320 points a side where there
is more room. In the apps (`squareFrame`) their name stands over its foot, and with no picture the square is the
drifting pixels a track without a cover takes (`TileField`). On the site (`Artwork` at `head`) the name stands
beneath it on a phone and beside its foot on a desk, over the `echo` backdrop, which stands alone with no
picture. Then Play and Shuffle; Featured; Tracks, each row with the year and whoever else it is by; About, their bio;
and Collaborators, the artists they share tracks with.

A row of artwork (`FeaturedShelf`) is named for the list it holds (Featured, New, Favorites).
The web home page leads straight into up to twelve featured tracks, or the newest tracks
if none are featured. The iOS Explore page keeps its list choices.

### Links

A track's address is `/music/track/<slug>`, made from its title and changed with it.
The addresses a track had before (`former_slugs`) still lead to it: the site goes on to the one it has
now, and the apps open the track. An address is kept once the track has been out, and no other track can
take it; a draft renamed lets its own go. An app from before this opens Music without the track.
It is all of Music opened on the track (`OpenTrack`): the track in the player with the list
after it, the full player open over the page, and the track's row brought into view. A browser
that will not play before a press leaves it paused. An address opens its track once: its history
entry keeps a mark, so Back to it leaves the player as it is. The provider does not put back the
last visit's track over the one an address names. Share gives the system's share sheet where
there is one, else copies the address (`trackLink` in `lib/music/index.ts`).

On all of Music the address follows the player (`TrackInAddress`, in Music's layout): a track
pressed makes it the track's address, and the music stopped makes it `/music` again. A Library
recording in the player has no track address. A genre, an artist and Favorites keep their own.

Each page says what it is (`metadata.md`): a track is Open Graph's `music.song` with its length,
its artists' pages and its recording as `og:audio`, and a MusicRecording under a trail from
Music through its first artist; an artist is a MusicGroup with their picture and their tracks.
Each has its own card (`/og?k=track&s=<slug>`, `/og?k=artist&s=<slug>`). A track also has
a preview, a small MP4 of its card with the recording playing, sent as `og:video`, since link previews
do not play `og:audio`. It is at `/music/track/<slug>/preview.mp4`, made with ffmpeg when a messenger asks
for it (`lib/music/preview-file.ts`, kept and sent by `lib/previews.ts`), a few seconds for a song, and never stored: a copy stays in the
server's temporary folder while it is among the last 24 asked for. The track is read on every request, so
one taken down or deleted stops at once, and no cache may answer for it. Its address changes with
whatever it shows or plays, since a messenger keeps the video it first fetched from one. It is under 10 MB
with the card, what Messages allows, so a longer track's sound is thinner and one past 12 minutes has none.
The sound is AAC whatever the recording is: Apple's player opens an MP4 with an MP3 inside and plays it
silent. A laptop without ffmpeg serves no preview and is otherwise the same. The apps share the same
address, so a link sent from them plays too. Every published track,
artist and genre is in `/music/sitemap.xml`; Favorites is kept out of the index.

### In the dashboard

A track is a recording someone adds: it is uploaded, told of and made live. No music is made here. The
pages are One flow's (`docs/Features/dashboard.md`), for contributors with the music grant.

- **Music's page** opens on Add recording: a finished file, chosen or dropped, becomes a track and
  opens its page. A new track is by WikiSubmission until someone else is chosen. Beneath: In the
  making, where a bin on a cover removes that track once it is confirmed, and Live.
- **Artists** and **Genres** are Music's other pages, in the sidebar and at its head: each lists its own in the order
  listeners browse them, with how many tracks each has, adds one by its name, and opens on its page, where it is
  renamed, moved and removed.
- **A track's page** says the track as a sentence: who it is by, its genre, why it may be shared and its
  day. Without a genre it says Choose a genre, which a track may go live without. A word is pressed to
  change it; what it still needs before it can be live is a word asking. Beneath is its recording, which
  plays from any place in it, with Replace recording and Download, and then its lyrics, the full width of
  the page and changed where they stand. Replace recording swaps the file of any track, one made by the
  earlier generator included, and keeps its name, address, cover, lyrics, date and where it stands; Undo
  puts the one before back.
- **Draw a cover** opens the cover choices and focuses the Line. Once the track has one it reads Cover drawn,
  or Cover added where someone brought it, in the success ink as Live and Featured are, and opens the same. The first cover can use the title alone.
  The cover also opens Add picture, the covers drawn and a plain one, a bin on each the track does not
  wear (`remove_music_cover`), asked first. Another is drawn only once it is described in the Line: with
  covers there to choose from, an empty Line draws nothing.
- **Make live** needs a recording, who it is by and why it may be shared, and dates the track today where
  it has no day. A live track has Take down, Remove track and Featured or Not featured in a button of its
  own, with Open in music beneath them; Undo puts back both.
- **An artist's** and **a genre's page** hold their name, their place among the others, an artist's
  words, and their tracks. The place is typed there, or a row is dragged by its grip in the list of them, or
  moved with the arrow keys. A genre is only how listeners browse.
  It names how a track sounds. When it is for (a time of day) and what it is about (scripture, a story) are
  not genres: a track has one, and those cut across them all.

Removing a track asks first, and takes a live one down with it. Recordings and covers listeners were given stay in the bucket;
nothing sweeps the music bucket yet. Recordings an earlier studio made of a track go with it. An artist is removed once no track credits
them; removing a genre leaves its tracks with none. An address is made from a name once and kept
through a rename.

### How a cover is drawn

The `ai` service draws covers (`packages/db/supabase/functions/ai/covers.ts`) from the queue `music_jobs`,
wherever `OPENAI_API_KEY` is set; after two minutes with nothing running, the page says the service may not
be running. Claude chooses a fresh scene from the title, the lyrics and the editor's note, unlike those
drawn lately, and OpenAI draws one high quality 1024 by 1024 JPEG. What Claude writes is held to a month's
dollars (`music_studio`, $20), held as a job is claimed. No page shows or changes that limit; a developer
changes it with `save_music_studio`. A track removed still counts, since it was paid for.

The prompts (`artwork-subject`, `artwork-look`) are edited on the dashboard. A cover's look is
`docs/Rules/artwork.md`, Track covers and reciters' pictures. The apps have no dashboard.

## What it stores

- `music_artists`: slug, name, bio, image_path, position. `music_genres`: slug, name, position
  (no genre may be `artist`, `track` or `favorites`, the pages beside it). `music_tracks`: slug,
  former_slugs, title, genre_id, released, lyrics, audio_path, duration (whole seconds), cover_path, rights
  (`original`, `permission`, `licensed`, `public_domain`), rights_note, published, featured
  (only while published). `music_track_artists`: track_id, artist_id, position. Content: rows
  live in production, logged in `content_changes`, and copied down by `pnpm db sync`.
- `music_covers` (the covers drawn for a track) and `music_jobs` (the queue), runtime data never copied
  down, and `music_studio` (the month's limit on writing), content. Contributors read them; the site asks
  through `request_music_job`, and only the service claims and finishes a job.
- Kept from the music generator removed on 2027-01-01, and read by no page: `music_pieces`, `music_takes`,
  `music_sounds`, `music_samples`, their functions, and the private `music-takes` bucket, which holds the
  recordings never made live. The service fails any job but a cover without spending. Removing a track
  still removes its files there. `packages/db/scripts/sql/check-music-studio.sql` proves them while they stand.
- `music_favorites`: user_id, track_id. Runtime data, each account's own, never copied down.
- Guests read artists, genres, published tracks and their credits; contributors read every
  track. Writes go through `save_music_track` (its `artists` replaces the credits in order),
  `save_music_artist`, `save_music_genre`, the `remove_music_*` functions and
  `set_music_favorite`, which check the role, the fields a patch may name, and what a published
  or featured track needs.
- The public `music` bucket: audio (mp3, m4a, aac) and pictures (jpeg, png, webp), at most 50 MB
  a file, at `tracks/<track>/` (recording and cover) and `artists/<artist>/`.
- `packages/db/scripts/sql/check-music.sql` proves the role check, free addresses, credits in
  order, the publish and feature rules, an artist with tracks staying, a published track staying
  until it is unpublished, favorites kept and read by their owner alone, and that a guest reads
  the published tracks and their credits alone.
- In the browser's localStorage: `ws.music.place` and `ws.music.volume`, the player's queue,
  place and settings;
  `ws.music.favorites`, a guest's favorites until sign-in.

## What it touches

The dock (`dock.md`), whose accessory slot it shares with the recitation (`quran-data.md`); the
site's search dock; the site map, whose Music link it makes live; the sitemaps and the page kinds
`track` and `artist` (`metadata.md`); accounts, for favorites (`accounts.md`).

## Unlisted

**Unlisted** (a track taken off) is off every list, search and sitemap and opens by its link, unindexed, for anyone. It holds only for what has been live once (`was_live`): a draft never published stays private. A request names what its link names in the `x-ws-link` header (`createWsClient`, `link_opens` in the database), so no list reads it. The iOS and Android apps open a track's link the same way (`Music.unlisted`, `MusicCatalog.unlisted`): it plays alone, and a build from before this does not open it.

## Decisions

- 2027-01-01: At the owner's request, the experiment that made music from a prompt with ElevenLabs is removed,
  with its drafts, takes and presets, and a track is only ever uploaded. Covers are still drawn, by OpenAI,
  and from the title and lyrics alone. The tables and recordings it left are kept until the owner decides on them.
- 2026-12-28. Draw a cover opens the editor before a paid request. Featured keeps the whole square on all three platforms. New covers use cinematic photography.

- 2026-12-25: At the owner's request, More in the apps' Now Playing offers what a track's row does. iOS had
  only the artist and Share there, Android only Share. The site has the artist, the heart and Share on the
  player itself. The first line of lyrics, a transcript or verses stands close under the heading on all three.
- 2026-12-24. At the owner's request Unlisted means one thing in every section with pages: off the lists and opened by its link. What was never live stays private.

- 2026-12-23: The owner saw an artist's picture cut at its head and foot in the app. Pictures of artists are
  square, and the page set them 3:2; it now shows the whole square, 320 points a side on a wide window. The
  site had set it as a band behind the name, which cropped it too, and at the owner's choice shows it whole.
- 2026-12-23: At the owner's request, music opens on its artwork, and orange says a track has lyrics. They had
  opened by themselves unless turned off once, a choice kept for every track. Orange over yellow, which has no
  token and fades on a light page. A recording's transcript and a recitation's verses still open by themselves.
- 2026-12-23: At the owner's request, a title takes the sheet's width, the heart joins the foot, and the player
  has one x, which leaves the music on. A chevron had stood beside an x that stopped it. The mini player's x stops it.
- 2026-12-23: The lock screen lost the track's title when the Quran opened, since the recitation, with nothing to
  play, cleared what the music had said. The last to play now holds it.
- 2026-12-23: The owner asked whether a shared track could be played where its link is posted, and that
  nothing be made ahead for it. The first version was a file made by a script for each track and named in a
  column of its row; both are gone.
- 2026-12-23: A cover is drawn only when asked for. The first recording had drawn one by itself, and most
  went unused.
- 2026-12-23: At the owner's request, Music lists every track down the page, last, under a short row of genres
  and one of artists. Tracks and genres had stood in columns that swiped, a grid that hid most of them.
- 2026-12-23: At the owner's request, a press on the track playing starts it again, on all three platforms. It had paused it.
- 2026-12-23: The owner drew covers by mistake, pressing Another cover for a way to choose one. Add picture now
  leads the covers, an empty Line draws nothing there, and a cover not worn can be removed.
- 2026-12-23: At the owner's request, an artist's place is typed or dragged. First, Earlier, Later and Last took a
  press for every step.
- 2026-12-22: A renamed track still showed its first name in its address, which had been kept so that links
  shared would hold. The address now goes by the name, and the old one leads to it, so both are true.
- 2026-12-22: At the owner's request a track's menu has a glyph before each choice and Download, on every
  platform, and stands on the dashboard's live tracks too.
- 2026-12-22: Six empty genres from an earlier plan of this section were removed, at the owner's request.
  Scripture, Songs to God, Stories and Throughout the day are not sounds, and Beats and Abstract rhythms
  had no track. Shoegaze was added.
- 2026-12-22: At the owner's request, what can be changed on a page of the dashboard says so at
  rest, with a wash and a pencil, and the section's header folds away as a record opens.
- 2026-12-17: At the owner's request, the featured cards at the head of Music stand under the
  title Featured, set as the sections' titles are, on the site and in both apps.
- 2026-12-17: At the owner's request, the apps' search is a button in the bar whose field stays as
  the page scrolls, in place of the field under the title, which went away with it on iOS.
- 2026-12-16: At the owner's request, the site's Music has a bar, and its search opens the site's
  search panel in place of a field on the page. The apps' own field
  narrows the page where it stands, as a phone's own search does.
- 2026-12-16: At the owner's request, on every platform, the featured cards stand at a card row's
  own gap (`sm`): set closer, their corners ran together and read as square. On the site a track's
  tile and an artist's picture swell under the pointer, and the artwork is lit there.

## Trying the shelves locally

On a local sample database, open Music before adding anything. With FFmpeg installed, run
`sh packages/db/scripts/sample-music.sh 1` from the root and try the track. Run
`sh packages/db/scripts/sample-music.sh 13` for twelve more tracks, including a
long title. Each plays a quiet five-second tone. The script skips tracks it already added.
