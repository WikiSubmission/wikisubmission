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
- /dashboard/contributor/music: one page for all of it, and a page for each track, preset, artist and
  genre (In the dashboard, below).

| Path | Holds |
| --- | --- |
| `apps/web/app/music` | The routes; `app/music/featured-cards.tsx` (the head), `app/music/genre-shelf.tsx` and `app/music/track-list.tsx` are the page's rows, `app/music/page-ends.tsx` what stands over an artist's or a genre's title |
| `components/music/music.tsx` | `MusicProvider` and `useMusic`, the player's state, in the root layout |
| `components/music/now-playing-bar.tsx`, `components/music/now-playing.tsx` | The mini player above the dock, and the full player |
| `components/music/favorite.tsx` | The heart |
| `lib/music/index.ts` | The bucket, file types, addresses, credit lines, rights and dates |
| `lib/music/catalog.ts` | The public reads and a listener's favorites |
| `app/dashboard/contributor/music` | The dashboard: `home.tsx`, `track.tsx`, `sound.tsx`, `artist.tsx` and `genre.tsx` are its pages, `wave.tsx` a recording being judged, `music.ts` the words and rules they share, `reads.ts` and `actions.ts` what they read and save |
| `packages/db/supabase/functions/ai/studio` | The worker that writes and records what is asked for |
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
lyrics opened stay from track to track while the sheet stands. A press on a track in Playing next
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
keeping its track and place, so two tabs never sound at once. Files stream straight from the
public bucket; a file's name is new each time it is replaced, so no cache serves the one before.

### Favorites

The heart keeps a track as a favorite: the account's for the one signed in
(`set_music_favorite`); a guest's in the browser under `ws.music.favorites`, by id, the newest
first. On sign-in the browser moves them to a list kept under that account before sending
them. A failed upload waits there for the same account. If the browser has no room for the
copy, the guest list stays put and the import waits.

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

One track, one path, whether it is made here or sent in: say it, hear it, change it, make it live.
The pages are One flow's (`docs/Features/dashboard.md`), for contributors with the music grant.

- **Music's page** opens on Add recording, the way most tracks begin: a finished file, chosen or dropped, becomes a track and
  opens its page. A new track, brought or made, is by WikiSubmission until someone else is chosen. Beneath it the Line, named Prompt and marked Experimental. One prompt is one
  track, however long it is, and it is filled one of two ways. Inspire says what the track is about, a verse, a
  moment or a feeling, and leaves the rest open. Provide lyrics takes the words to sing, and Notes beneath
  say how it should sound, or are left empty for the lyrics to settle. Text pasted in that holds lyrics, after "Lyrics:" or as
  several short lines, goes to Provide lyrics by itself, with what was said about them as the Notes, and
  Inspire puts it back as it was. Verses are read from the prompt and said back
  beneath as they are typed. It is made in Freestyle, which is the prompt and nothing beside it, unless a
  preset is pressed. A preset is a tile for each artist whose work a track may follow, known by their picture, and an artist
  with several works to follow shows them as Variant beneath. Each plays its sample as it is pressed
  and pauses when pressed again; a name in the line is only words. The glyph at a tile's corner opens the
  preset without playing it, as Manage preset does for the one pressed,
  and Add preset asks whose music it should follow, one film or album after a colon, and opens it. Once
  there is a prompt or a tile is pressed, how it is made opens beneath: Title,
  Lyrics (Written for it or Instrumental, under Inspire), Voice where it is sung (Auto, Female, Male or
  Both, set by itself where the prompt or the Notes name one) and Minutes. The prompt leads: it says what the track is, and a
  title only names it. A title left empty is written from the prompt or the lyrics, and
  says so with a check, as settled. It starts instrumental, at Auto, and with lyrics written for it where the
  prompt asks for singing. Draft it opens the track's page, where the draft is written and waits to be read. What is typed under Inspire also finds a live
  track by name. Beneath: In the making, where a bin on a cover removes that track once it is
  confirmed, and Live.
- **Artists** and **Genres** are Music's other pages, in the sidebar and at its head: each lists its own in the order
  listeners browse them, with how many tracks each has, adds one by its name, and opens on its page, where it is
  renamed, moved and removed.
- **A draft** is what is written before anything is recorded, and is read in a sheet over the track,
  which opens as it is written; closed, it waits on the page as a card with Review draft. Its head says who
  sings, its length, key and tempo. Lyrics is the whole song as it is read, and Music is the idea and then
  what is heard in each part; an instrumental has no Lyrics and no tabs. Both are changed where they stand,
  or the whole of it by saying what to change at the sheet's foot. That records nothing: the sheet stays
  open while the draft is written again, then shows the new one. Record it makes one take. A track shows
  its preset's drawing until a cover is asked for, on its own page. Where the draft is the chosen take with some parts changed, it names the parts
  recorded again, or counts them past three, with lyric and music changes counted apart, and each tab shows only the parts that differ. Record changes keeps the rest exactly, and the line says how long a
  recording it uses credits for, which is the whole track's however little of it changed. Each part shown plays as it was
  recorded, and Keep original puts its lyrics or its music back, so it is not recorded again. Where several
  lines of a part differ and the rest stand, each says what it was, with Undo for that one alone. Keep all original does
  so for the music of every part, and what is sung stays. Music left empty goes back too. With nothing left to
  record the sheet closes. Every change to a track
  that needs new writing or new lyrics stops here too, and Let go puts back the score of the take there was.
- **A track's page** says the track as a sentence: who it is by, its preset, its verses, who
  sings it, its genre and its day. Without a genre it says Choose a genre, which a track may go live without. A word is pressed to change it; what it still needs before it can
  be live is a word asking. Beneath are its takes, the selected version first and then the newest, the one shown large with its parts named. Any of
  them plays from a press on it, and Choose makes it the one, which puts it first; on a live track View opens it and
  changes nothing listeners hear. Another take, in the Line, performs the one in view once more as it was
  written, and is not offered while something is being recorded. A part
  pressed on the timeline is pointed at and plays alone, and opens beneath with its place in the recording, its
  lyrics and what it was told to play. Either is changed there and opens the draft with that part alone
  different, and Re-record does so with the part as it is written, for one sung or played wrong. Each change saves as its field is left, or on Command Enter, and opens the draft, one already there included. A part
  in the draft has Review draft in place of Re-record, and Keep original over what was changed. What is said in the Line is about that part too, and leaves every other as it was. Where the score already says what was asked, the part
  pointed at, or whose lyrics were quoted, is put in the draft to be recorded again; with no part to tell, the page
  says that nothing changed. Nothing typed makes another take of the same score. Edit parts, which is All parts where nothing can be changed, reads the chosen take whole, or its draft, each part's lyrics and music in order, and a card's
  Copy takes that part as text. Text, beside Parts at the sheet's head, is all of it as one text, with the
  limits a part has, to be typed in, taken elsewhere and pasted back, whole or only the parts rewritten:
  each goes to the part its name in brackets says, its length too. It is saved to the draft by the button
  or by going back to Parts, and a text of parts pasted over the cards is read the same way. A name the
  track lacks refuses it all and leaves what was typed, so no part is lost unsaid.
  A part keeps its length whatever is written in it, and its length is typed where it stands, in the
  cards, on the timeline and in the draft. Where it has more lyrics or fewer than it was recorded with,
  Fit offers the length that keeps their pace (`fitOf`). Any part is changed there, one after another, and the draft
  they make opens as it is closed. Each part plays alone from its card, and the take's own player stays at the
  sheet's foot. Re-record on a card puts that part in the draft as it is written, and Keep original in its
  place takes the part out again, whatever was changed in it; nothing is recorded until the draft is. At
  the foot, Re-record from the place being heard keeps what comes before it in that part, and Line before and Line after say
  which line it is sung from. A part waiting to be
  recorded has Follow another part, which has it played like the part chosen, and its text says so in a line,
  Follows: Verse 1. Download saves the chosen take's recording under the track's name. New take, or the
  preset, the verses or the voice in the sentence, opens the settings the take was made with and a
  line for anything else to change; what comes of it is a draft, and the take stays. It is for another version
  of the whole track: lyrics already sung are changed in the parts, and are asked for here only where there are none. Where only the lyrics changed, line
  for line, the draft is the same score with them and nothing is written again. While something is
  made the page says which step it is at, for how long, and with what. Draw a cover opens the cover choices and focuses the Line. The first cover can use the title alone. The cover also opens Add picture, the covers drawn and
  a plain one, a bin on each the track does not wear (`remove_music_cover`), asked first. Another is drawn only
  once it is described in the Line: with covers there to choose from, an empty Line draws nothing. Lyrics follow
  the full width of the page, to be read against
  the take and changed where they stand. On a track not yet live, lyrics that still fall into its parts,
  verse for verse or line for line, open the draft at once with only the parts they touch to be sung again. Where the take sings others, or none of them, the page says so over
  them, and Draft new take there, or Another take in the Line, drafts one that sings them as they now are. The
  selected take wears a pill with a green check, Selected version, which on a live track opens it as listeners have it; no other
  act wears one. It keeps the pill, and a card of its own, while another take is open beneath it, and on a live track that
  other wears a plain pill, Newest, not live or Not live. The picker of a sheet's views, Parts and Text or Lyrics and Music, stays under its
  heading while the content scrolls.
- **Make live** copies the chosen take to the public bucket. A live track has Take down, Remove track and Featured
  or Not featured in a button of its own, with Open in music beneath them; Undo puts back both. A take made after a track is live changes nothing listeners
  hear until Use this take. Live or not, a take is the one shown large as soon as it is recorded.
- **A preset's page** is an artist's: their picture and name at the head, then a card for each variant
  with what it waits for ("2 to hear"), and Add variant last. The page holds every variant, so a card
  goes to its own at once, and the address keeps which (`?variant=`). What follows is the chosen one's,
  under its name. The picture is shown in black and white, is shared by the variants and is pressed to
  change it; Shuffle cover draws a variant another drawing at random, which its card and its tracks
  without a cover wear.
- **A preset is trained** by ear. Its samples, half a minute each, stand with the newest at the top and
  those kept beneath: Keep makes one something its tracks follow, beside any kept before, and Let go
  passes one over; both can be undone. Keeping several that differ is what keeps its tracks from
  sounding alike. Something said in the Line writes the preset again and records two more samples;
  nothing said records two more of it as it is. Add our own recording gives it a recording of ours, at
  most ten minutes, which is kept, and the preset is written from what is heard in it. It must be music
  we own. Beneath are its traits in words, which can be set by hand: how it sounds, and what is always
  and never heard.
- **An artist's** and **a genre's page** hold their name, their place among the others, an artist's
  words, and their tracks. The place is typed there, or a row is dragged by its grip in the list of them, or
  moved with the arrow keys. A genre is only how listeners browse; it says nothing of how a track is made.
  It names how a track sounds. When it is for (a time of day) and what it is about (scripture, a story) are
  not genres: a track has one, and those cut across them all.

A voice or words asked for in the Line are followed however the track stood, and the track is then
sung. A voice someone chose (`music_pieces.voice`: `female`, `male` or `both`) is the only one the score is
written for: a sung part that names another is written again, and the recording is asked for that voice and
refused the other. On Auto the score chooses, and says which. Another voice over a take records every sung
part again. Lyrics a person gave are held to (`music_pieces.words`): a score that leaves out, changes, moves or
adds a line is written again, and never recorded. A line may return, unless the lyrics were just changed by
hand: those are sung as they now are, whatever else is asked beside them, and the lines taken out are kept
from Claude and refused if they come back. Only a request about lyrics no one has just changed may alter
them. A score written, or one put back, brings its own lyrics, so those of an earlier draft are never sung
again. A line in brackets ("[Chorus]")
names a part and is not sung. A preset's samples are instrumental, and a track in it is sung wherever it
has lyrics: the score says what voice belongs to that sound.

Removing a track asks first, and takes a live one down with it. Recordings and covers listeners were given stay in the bucket;
nothing sweeps the music bucket yet. Takes never made live go with the track. An artist is removed once no track credits
them; removing a genre leaves its tracks with none. An address is made from a name once and kept
through a rename.

### How a track is made

The page says preset; the code and the tables say sound (`music_sounds`).

The `ai` service runs the queue (`music_jobs`) wherever `ELEVENLABS_API_KEY` is
set; without the key a track says it waits, and after two minutes that the studio may not be running. The jobs: `read` fills in what the line left open,
`score` writes a plan of sections and asks for nothing after it, since a person reads it first, `take` records it with ElevenLabs and measures how loud it is,
`cover` uses OpenAI to draw a square photograph, `sound` drafts a sound's traits and asks for two
samples, `sample` makes one, and `hear` has ElevenLabs listen to a recording brought to a sound and
asks for the draft. Two recordings at most are made at once. ElevenLabs limits recordings and OpenAI limits covers. What Claude writes for them is held to a
month's dollars (`music_studio`, $20), held as a job is claimed. No page shows or changes that limit;
a developer changes it with `save_music_studio`. A track removed still counts, since it was paid for.

Minutes at Auto sets no length (`music_pieces.seconds` is null): the score settles it, 30 to 600
seconds, by the length the line asks for, else by its words, its verses and three minutes
as the usual. Written again, it stays near the length it has unless the change asks otherwise. A length someone
picks is held to within a tenth.

A piece with no sound is Freestyle (`FREESTYLE` in `score.ts`): its score is written from the line word
for word, with nothing wanted, refused or held to a model
track, and what came of earlier takes is its own track's alone. Reading a line never picks a sound.

A section is sent with its own directions, the preset's first two traits (`CORE` in `score.ts`), and what
the preset refuses. The preset's other traits are a palette the score brings in and takes out, and something
refused that a section names, by Claude or by a person in the draft, is let in there. Each section says first
what is new in it, and a sung piece has sections for the instruments alone.

A take may be recorded from another (`music_jobs.take_id`, kept as `music_takes.from_take`): `changedParts`,
which the page and the service share, compares the two scores part by part, and `revisePlan` in
`score.ts` keeps every part that is the same from ElevenLabs' stored copy, unchanged. An instrumental part given words, or another length, over the same direction is made again held closely to how it was
played (`condition_strength` high, thirty seconds of it at most), so its music stays close and is not identical. A part
that sang other words, one asked for again as it is written (`again` in its section) and one with another direction are
made from their direction alone: held to the recording, they would sing it again as it was, old words included. One
whose start is right keeps it (`kept`, its seconds and the lines sung in them): that much is the recording, and only
the rest is made, in the same order. A part may
follow another (`follows`, that part's place): it is held to that one's recording at medium strength, thirty seconds
of it at most, since a rhythm described in words came back as another rhythm. The stretches are never joined by us: ElevenLabs plays a track as one
piece, so what is new follows the rest of it. Another key, tempo or number of parts is another piece and
is recorded whole. The month's seconds count the whole length either way.

A sample is half a minute of the sound in a piece of its own (`sampleOf` in `score.ts`): its melody,
opening, home note, tempo and the trait said first are drawn at random, since samples asked for in the
same words come out alike. It is instrumental, and is conditioned on no other. Those kept are the
sound's variants. As a track's music is claimed, `vary_music_piece` gives it the kept sample the
sound's other tracks have used least. The track is conditioned on its sample at low strength, from its fullest half minute, and its
score is told what the sound's other tracks are, so it takes another key, pace, lead and way in. It
keeps its sample when it is made again, unless the sample is let go or the preset is changed.

A draft reads what was kept, let go, brought and asked to change (`learnedOf` in `runner.ts`). A sound
with nothing kept holds its tracks by its words alone, and its tile plays its latest sample. This is
not ElevenLabs' own training of a model (its Finetunes), which this does not use. Claude chooses a fresh scene from the title, lyrics, brief, verses and the editor's note. OpenAI draws one high quality 1024 by 1024 JPEG with the service's existing `OPENAI_API_KEY`. A generated cover from the sound's first live track serves as a reference when available.

Whose work a sound follows (`music_sounds.artist` and `work`, and `picture_path`, a file in the
private `music-takes` bucket) is for the team and for Claude, which
writes from it what is heard and never who is heard. No name goes further: a draft, a score, a title
or a brief that holds one is asked for once more and then refused, and `runner.ts` looks through every
plan for the names before it is sent (`namesIn` in `score.ts`), so traits set by hand are held to it
too. A name of several words is found in any case; one that is also a plain word, only where it is
written as a name. ElevenLabs refuses such names as well. The presets the studio starts with are kept
with the operations files. A score's checks decide what is kept.
The prompts (`music-read`, `music-score`, `music-sound`, `artwork-subject`, `artwork-look`) are edited on the
dashboard. A cover's look is `docs/Rules/artwork.md`, Track covers and reciters' pictures.

On the site and in both apps a listener meets such a track as any other: nothing there changed.
The studio is the site's dashboard alone; the apps have no dashboard.

## What it stores

- `music_artists`: slug, name, bio, image_path, position. `music_genres`: slug, name, position
  (no genre may be `artist`, `track` or `favorites`, the pages beside it). `music_tracks`: slug,
  former_slugs, title, genre_id, released, lyrics, audio_path, duration (whole seconds), cover_path, rights
  (`original`, `permission`, `licensed`, `public_domain`), rights_note, published, featured
  (only while published). `music_track_artists`: track_id, artist_id, position. Content: rows
  live in production, logged in `content_changes`, and copied down by `pnpm db sync`.
- The studio, runtime data behind the tracks and never copied down: `music_pieces` (a track's line,
  sound, verses, voice, words given, length, score and chosen take), `music_takes`, `music_samples` (what a
  sound is trained on), `music_covers` and `music_jobs`. Its
  settings are content, logged in `content_changes`: `music_sounds` and `music_studio` (the month's
  limit on writing). Contributors read them; the site writes through functions that check the role and the
  grant, and only the service claims and finishes a job. Takes wait in the private `music-takes`
  bucket, and samples stay in it, so a sound is trained in the database it is used in. `packages/db/scripts/sql/check-music-studio.sql` proves it.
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
- 2026-12-23: Another take recorded the newest score, whichever take was open, so going back to an older one
  and asking again brought the newer arrangement. It now records the one in view.
- 2026-12-23: A cover is drawn only when asked for. The first recording had drawn one by itself, and most went
  with tracks let go. A track also records one request at a time, and a draft of a few parts says that
  credits go to the whole length.
- 2026-12-23: At the owner's request, Music lists every track down the page, last, under a short row of genres
  and one of artists. Tracks and genres had stood in columns that swiped, a grid that hid most of them.
- 2026-12-23: At the owner's request, a press on the track playing starts it again, on all three platforms. It had paused it.
- 2026-12-23: The owner drew covers by mistake, pressing Another cover for a way to choose one. Add picture now
  leads the covers, an empty Line draws nothing there, and a cover not worn can be removed.
- 2026-12-23: At the owner's request, an artist's place is typed or dragged. First, Earlier, Later and Last took a
  press for every step.
- 2026-12-22: A rewrite of three parts had to be pasted a field at a time. One paste now fills every part it
  names, and the text asks for the answer in that shape. Its buttons gave way to the text itself, a view
  of the sheet beside the cards.
- 2026-12-22: A second verse rewritten in words alone came back faster and in another rhythm than the first, four
  times. It can now follow the first one's recording. It is chosen and not assumed, since a chorus should not be
  played like a verse. How closely it follows is to be judged by ear on the first recording made with it.
- 2026-12-22: A verse right but for its end had to be sung again whole. A part now keeps its start. Recording
  only a part and joining it ourselves would spend less, and the owner declined it: the
  music is made as a whole, so a track's full length is counted however little of it changes.
- 2026-12-22: Lyrics added to a part were rushed into the length it had. Its length is now changed where it
  stands, and one that fits the lyrics is offered; it is not set unasked, since a person may mean the pace.
- 2026-12-22: A renamed track still showed its first name in its address, which had been kept so that links
  shared would hold. The address now goes by the name, and the old one leads to it, so both are true.
- 2026-12-22: The owner pasted new music into a part and no draft opened. It opened only where there was none
  before, so a change to a draft already waiting showed nothing. A change on the timeline now always opens it, and the part
  itself leads back to it. One line of several can be undone alone.
- 2026-12-22: A part with corrected lyrics still sang the old ones, and could not be recorded again since
  nothing in it differed. Such a part is no longer held to its old recording, at the cost of a melody that may
  differ more, and any part can be recorded again as it is written. A request that changed nothing had
  shown no draft and said nothing; it now drafts the part it meant, or says so.
- 2026-12-22: A draft changed the music of seven parts when the owner wanted other things changed, and only
  the whole of it could be let go. A part, or all the music, now goes back to how it was recorded, and
  where only lyrics or one part were asked about the studio itself holds the rest to the take. At the
  owner's request a part on the timeline plays alone and shows its lyrics and directions, to change there.
- 2026-12-22: Lyrics the owner edited came back mixed with the old ones. A note sent beside them lifted the
  check on what is sung while the old score stood in the request, and lyrics from an earlier draft stayed
  what the next was held to. Edited lyrics are now the only ones a draft may sing.
- 2026-12-22: The owner wanted a female voice and got a male one: the score had picked it, and nothing on
  the page asked. Voice is now a choice, and what is typed about the sound reaches the score as it was said.
- 2026-12-22: The owner found the draft confusing to read, part by part with lyrics and music mixed. It is
  now the song under Lyrics and the sound under Music. The sheet had also closed as a change was sent, which
  looked as if it had been recorded, so it stays open and shows the revised draft.
- 2026-12-22: At the owner's request a track's menu has a glyph before each choice and Download, on every
  platform, and stands on the dashboard's live tracks too.
- 2026-12-22: At the owner's request a take can be downloaded, letting one go is in the danger ink, and
  the acts on a take have a glyph before their words. Those under the title are words alone, but for Open
  in music.
- 2026-12-22: The draft moved from the track's page to a sheet, at the owner's request: nine parts of
  lyrics over the takes were too much to read past. What the studio could not make is said in a toast.
- 2026-12-22: Six empty genres from an earlier plan of this section were removed, at the owner's request.
  Scripture, Songs to God, Stories and Throughout the day are not sounds, and Beats and Abstract rhythms
  had no track. Shoegaze was added.
- 2026-12-22: The owner liked a take's instrumentals and wanted other lyrics. Any change had recorded the
  whole piece again, and one part could be made again only unread, from under the waveform. A change is now
  always a draft, and records only the parts it touches.
- 2026-12-22: The owner heard a good take as flat, with no variance or new beats. Every section had been sent
  all of the preset's traits, a long crescendo among them, and refused drums throughout, so its parts were
  asked for alike. Two traits now run through a track and the rest move.
- 2026-12-22: Nothing is recorded, and no cover drawn, before a person has read the draft, at the owner's
  request: it was unclear whether a prompt would write lyrics, and what it wrote was first met in a
  finished take. How many takes to make is no longer asked: each is one, and Another take makes the next.
- 2026-12-22: The owner made a prompt one track always, where a line each had made several and pasted
  lyrics came out as dozens, and gave lyrics a place of their own beside it (Inspire, Provide lyrics). A
  track in a preset can now be sung; before, only one in Freestyle could.
- 2026-12-22: The owner made Add recording the default way to a new track and the prompt an
  experiment, since most of ElevenLabs' credits are for other work. A prompt now makes one take
  unless more are asked for; before, two.
- 2026-12-22: At the owner's request, a preset is an artist whose work a track follows, with a variant
  for one work where the artist is too broad to follow whole. Its samples are instrumental, a genre no
  longer says how music is written, and who is followed is never sent or shown to listeners. It
  replaced presets named for a mood, with voices of their own.
- 2026-12-22: A preset keeps several samples and its tracks take turns with them, at the owner's
  request: tracks under one came out near identical. Samples are each asked for in other words, a new
  score is told what the preset's other tracks are, and a track follows its sample lightly, for the
  same reason. It is trained by ear on samples that also preview it.
- 2026-12-22: At the owner's request, a track is as long as it needs unless someone picks its
  minutes. Before, every one was asked for at three.
- 2026-12-22: At the owner's request, a track is made in Freestyle unless a preset is pressed. Before,
  one was chosen for it, and a line that held its name took it.
- 2026-12-22: At the owner's request, what can be changed on a page of the dashboard says so at
  rest, with a wash and a pencil, and the section's header folds away as a record opens.
- 2026-12-22: The owner found the first music studio, six tools of tables and forms, too
  complicated and its ways of making a track scattered. It was replaced before it shipped by one
  flow on one page, of new primitives other sections can take.
- 2026-12-22: A new series is made with ElevenLabs beside the present catalog, which stays. Its original covers used the site's painted look.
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
- 2026-12-14: At the owner's request, on every platform, a featured card no longer carries a
  Featured capsule, since the whole shelf is featured; the capsule shows only while it plays.
- 2026-12-11: At the owner's request, on every platform, Tracks holds six rows to a column in
  place of eight.
- 2026-12-11: At the owner's request, on both platforms, a featured card without artwork of its
  own stands on its tone unshaded, the foot's darkening kept for artwork, with a note at its top
  trailing corner; and Tracks holds eight rows to a column in place of four, Genres
  keeping four.
- 2026-12-10: At the owner's request, the mini player goes once nothing has played for an hour,
  on both platforms, rather than coming back on every visit however long ago the track was
  heard. The hour counts from the last play, pause or choice, so a return soon after still finds
  the track where it was. The recitation's hairline reads the player every frame, as the
  music's does; the app's ring already eased between the clock's ticks.
- 2026-12-09: A sound beginning in one tab pauses the site's other tabs rather than stopping
  them, since a stop forgets the kept place every tab shares.
- 2026-12-05: The app fetches a recitation's next three verses ahead and holds the loading
  spinner back until a wait has lasted, so verse runs into verse without it.

## Trying the shelves locally

On a local sample database, open Music before adding anything. With FFmpeg installed, run
`sh packages/db/scripts/sample-music.sh 1` from the root and try the track. Run
`sh packages/db/scripts/sample-music.sh 13` for twelve more tracks, including a
long title. Each plays a quiet five-second tone. The script skips tracks it already added.
