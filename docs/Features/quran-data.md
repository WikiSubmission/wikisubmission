# Quran data

How the Quran's stored words and recitations are kept, grown and corrected from the dashboard,
and how a reader hears a verse recited. Update this file in the same change that makes it stale.

## What it is

Three places, one for each kind of work:

- **Contributor, Quran** is where the data grows, a little at a time over months.
  - **Translations** lists the languages, English among them, each with how many of English's
    verses, subtitles, footnotes and sura titles it has. A language's page is everything kept of
    it, not only its writing:
    - For a translation, one way on: the first verse it is missing something in, or else the
      verse after the one the contributor last wrote in it; how many changes they made today;
      and how far the language has come. A language with nothing left to write says so in its
      sentence, with no meters and no way on. English is the source, so its page gives its counts,
      and a developer's list of its suras opens each in Data.
    - Editions: the language alone and with the Arabic, each opened in a new tab, where it can be
      saved, with its size and the edition code its notice page prints, or Not built yet. Build and
      Rebuild set one from the text as it stands, and the plus makes one with a second language
      beside it, with the Arabic or without, which can be removed again.
    - Credits: the translators its editions are signed with, the credits of its work on the
      Library's International shelf, edited in place by whoever may edit the Library.
    - Recitations: the reciters in the language, each opening its page, and the way to add one.
    - Export: its whole text as stored now, as CSV (a row a verse: key, sura, verse, sura title,
      subtitle, text, footnote) or JSON (the verses under their suras), at
      `/<language>/export/csv` and `/json`.
    - Suras, to go anywhere else.
  - A verse's page sets the Arabic over everything, then each part: at a sura's start its title,
    a subtitle where English has one, the verse, and a footnote where English has one. Each part
    shows the English it is translated from, then a field in the language's own script and
    direction. One button saves what changed and goes on to the next verse ("Save, then 2:15"),
    or just goes on when nothing changed. Command or Control with Return does the same. When
    someone else saved a part since the page opened, the save stops there and says so, and that
    part's field takes their newer words, so the next Save is made over what they wrote.
  - **Recitations** is set as Music and Studio are (`dashboard.md`, One flow). Its home asks which
    language a new recitation is in, then whose it is, and lists the reciters of each language, each
    heard from its picture, with how much of it is here and pills for where it stands: Live or
    Unlisted, Default, In Studio. The ellipsis ending a row makes it the default and puts it in
    Studio or takes it out. A recitation is a page: a sentence says its language, whether the voice is a
    man's or a woman's, the name players show and whether readers hear it as it is recorded or once every verse is in. A button each
    says whether it is live, the default and in Studio, and changes it; the first has Delete last
    in its menu. The default is changed by choosing another, so there is always one.
    - Choosing a voice makes the first portrait. A draft needs its voice before it goes live.
      Press the picture to open the portrait builder directly. The sheet shows the picture, its words and
      its parts, each chosen by its picture: color, face, skin, hair, facial hair for a man's voice,
      and glasses. The voice sets which hair is offered, so it is asked for first. Tonal matches
      the skin to the paper. Color shows the whole drawing. The other choices show the part up close.
      The top right shows the language in English, with its native name below when different.
      The reciter's name from the player appears at the bottom left in a second color, just as bold.
      Each language line takes 24 characters and the name takes 30. Each can be changed or cleared
      and shrinks only as needed to fit.
      Use portrait keeps it, with Undo when replacing a portrait. A change of voice redraws the figure,
      and a change of language updates the language lines that still have their default wording.
      The portrait follows the name in the player until the editor changes or clears it on the picture.
      The browser draws the square and uploads a JPEG. Only portraits can be chosen. The file's
      name records every choice and the words, so the same portrait is the same file and a kept one
      opens as it was built. Studio, the reader and both apps use the finished file. See
      [Artwork](../Rules/artwork.md).
      The reciters of a language are dragged into the order every list of reciters follows,
      and the languages are moved into theirs by the arrows at each one's heading.
    - Files come in on a card, dropped or chosen, whole folders too. Each is known by its name
      (`verseOfFile`): `2-255.mp3`, `002-255.mp3`, `002255.mp3` and the like. One for a verse
      already here replaces it. A name that is no verse's, a second file for the same verse and one
      past 25 MB are left out and named.
    - Its suras stand side by side, each with a check once every verse has a file, a bar while some
      have, and neither before the first. They are found by number or title, and where they stand
      differently, chips count each standing and narrow to it. Remove all files is behind the ellipsis at the end of
      their heading, and a sura's own behind the one beside its buttons.
    - A sura is a page of its verses, each with its words, played by its row and going on through
      the sura, with Add, Replace and Remove.
    - **In Studio.** Whoever may edit both can put a recitation in Studio, a file a sura
      (`studio.md`), once one sura has every verse. Whose voice it is and, for a person's, what
      allows its use are asked first (`recitations/studio-place.tsx`, for the row and the page
      alike). Each whole sura is
      joined by the site from its verses' own MP3 frames, encoded again nowhere
      (`apps/web/lib/quran/mp3.ts`), one at a time on the server, and titled with its language.
      The collection is titled with its language and its reciter, and holds the suras by number.
      A verse of another sample rate or number of channels than most of its sura is converted as it
      is joined (`mp3-convert.ts`, with the server's ffmpeg), its own file left as it was sent. A
      sura that cannot be joined is a row that says why; a file that is no MP3 is named and replaced
      from there, and Try again is offered where no file is to blame.
      What each file was joined from is kept, so a sura whose verses have changed is made again at
      the same address, by the page the change was made on (`recitations/keep-up.ts`), or by the
      recitation's page when it is next open. Once there it is a row that opens its collection, with
      its public page. Taking it out is asked first and deletes the copies alone.
- **Developer, Data** is the administrative record: each dataset the site stores is a tool of
  its own, and the Quran is the first.
  - **Quran** opens on its suras, under a field that goes to a verse by its key (`2:255`, `2:0`
    for an opening) or finds verses by their English words. A sura is a page of its verses.
  - A verse is a page, its words written where they stand: the Arabic, plain Arabic and the
    transliteration, then one language at a time, chosen once and kept from verse to verse
    (`?in=`), with its verse, subtitle and footnote (writing one where there is none adds it);
    then the words, a table whose rows open each word's Arabic, transliteration, gloss, root and
    meanings.
- **The reader** plays a recitation, covered under How it works.

A contributor changes a translation. The source words (the Arabic, plain Arabic, transliteration,
English, the words' analysis, and the Arabic and transliterated titles) are a developer's. That
is why correcting what is stored lives in Developer and growing it lives in Contributor.

## Where it lives

- The schema is `packages/db/supabase/migrations/20261014050000_quran_data.sql`, proved by
  `packages/db/scripts/sql/check-quran-data.sql`.
- What the dashboard knows of the data is `apps/web/lib/dashboard/quran-data.ts`: the tables and
  keys, each field's script and direction, the languages, and the shared verse reads. The one
  save is `apps/web/app/dashboard/_frame/quran-actions.ts`. A field's words, whole and editable,
  are `FlowProse` (`apps/web/app/dashboard/_frame/flow/flow.tsx`).
- Data: `apps/web/app/dashboard/developer/data/` at `/dashboard/developer/data`, with
  `/<sura>` and `/<sura>/<verse>` pages.
- Contributor: `apps/web/app/dashboard/contributor/quran/` at `/dashboard/contributor/quran`.
  A language is at `/<language>`, its export at `/<language>/export/<format>`, its verse page at
  `/<language>/<sura>/<verse>`, a recitation
  at `/recitations/<id>`, and one of its suras at `/recitations/<id>/<sura>`.
- Playback is `apps/web/components/reader/recitation.tsx`, mounted by
  `apps/web/app/quran/layout.tsx` with the published reciters (`getReciters` in
  `apps/web/lib/quran/index.ts`). The verse's play action is in
  `apps/web/components/reader/verse-actions.tsx`, the sura's play in
  `apps/web/components/reader/sura-listen.tsx`, the mini player in
  `apps/web/components/reader/recitation-row.tsx`, the full player in
  `apps/web/components/reader/recitation-sheet.tsx`, the reciter menu both players hang from
  their controls in `apps/web/components/reader/reciter-menu.tsx`, a reciter's own sheet in
  `apps/web/components/reader/reciter-sheet.tsx`, and the choice of reciter in
  `apps/web/components/reader/settings-sheet.tsx`. Addresses and names are in
  `apps/web/lib/quran/recitations.ts`.
- Bulk upload is `pnpm db quran:audio <dir>` (`packages/db/scripts/quran-audio.sh`, running
  `packages/db/supabase/functions/quran/audio-run.ts`).
- The PDF editions are `pnpm db quran:pdf` (`packages/db/scripts/quran-pdf.sh`, running
  `scripts/quran-pdf.mjs`) and `pnpm db quran:publish` (`packages/db/scripts/quran-publish.sh`).
  The book's page is `packages/quran/src/book/book.typ`; the text is shaped for it in
  `packages/quran/src/book/shape.ts`, and what an edition is built from is named in
  `packages/quran/src/book/faces.ts`. The dashboard builds one with the same three, in
  `apps/web/app/dashboard/contributor/quran/[language]/editions/`. The site serves an edition at
  `apps/web/app/quran/book/[edition]/route.ts`, over `apps/web/lib/quran/book.ts` and
  `apps/web/lib/library/kept.ts`; a reader's choices name one through `packages/quran/src/editions.ts`
  and `apps/web/lib/reader/edition.ts`, and in the app through
  `apps/ios/WikiSubmission/Features/Quran/EditionSheet.swift`.

## How it works

- **One way to change the words.** `save_quran_text(table, key, column, was, value)` is the only
  write path for `quran_verses`, `quran_subtitles`, `quran_footnotes`, `quran_words` and
  `quran_chapters`, which browsers otherwise only read. It:
  - checks the grant (a language's column, or for a sura's title its `title_<language>` column
    read as the language) and that the column is a text field, not a key;
  - adds a subtitle or footnote row where the verse has none;
  - refuses a stale edit, when the field no longer holds `was`, so two people on one verse never
    overwrite each other.

  The change log (`content_changes`) records every change with its author, as every content
  edit is. A change to verses, footnotes or titles also asks for a fresh AI check of the
  Library's sura works (`library_domain_changed`). The reader's cache is expired at once
  (`revalidateTag("quran")`).
- **Progress and where to pick up** are computed, not stored:
  - `quran_language_progress(languages)` counts each language against English.
  - `quran_language_next(language, from)` finds the first verse missing something.
  - `quran_language_mine(language)` reads the change log for the viewer's own last verse and
    today's count. The log stays a developer's to read whole.
- **Adding a language** is a developer's step, once it is approved:
  1. A migration adds the column to `quran_verses`, `quran_subtitles`, `quran_footnotes` (all
     `not null default ''`) and `title_<id>` to `quran_chapters`.
  2. The language joins `TRANSLATIONS` (`packages/quran/src/translations.ts`) with
     `drafting: true`.
  3. `pnpm db types:gen` regenerates the types.

  The language then appears in Translations to be written and Data to be corrected, but not to
  readers (`isTranslation` refuses it). Taking `drafting` off publishes it. Word glosses are
  English alone; a gloss in another language would be a column on `quran_words` in the same way.
- **Recitations.**
  - Each recitation is a row of `quran_reciters` and a folder of the public `quran-audio` bucket,
    one MP3 a verse. `quran_reciter_files(id)` counts the files by sura from `storage.objects`,
    only those named as a player asks for them and for a verse the Quran has.
    `save_quran_reciter` publishes a recitation only once every verse is in, or one while it is in
    progress, and asks for the grant of the recitations. `quran_reciter_albums` and
    `quran_reciter_assets` tie a recitation to its collection and files in Studio.
  - The dashboard uploads straight to Storage as the contributor, six at once, replacing a file
    of the same verse (`isVerseFile` in `apps/web/lib/quran/recitations.ts` takes the same names
    the count does). A new file is cached for a week; a file that replaces one for an hour, so a
    correction reaches readers the same day.
  - A recitation can be **in progress** (`quran_reciters.in_progress`, "as it is recorded" in its sentence): it
    may go live with at least one file instead of every verse, so a reciter can listen to it as
    it grows. The player pauses at a verse with no file and says so, offering Browse all: a
    sheet of every sura with any verse recorded (`quran_recorded`, which answers
    for a published recitation alone, each verse once, the opening as verse 0 where the sura has
    one), with Play all and a row a sura, a bar under the name of one not yet whole and nothing
    more on a whole one, each playing only the
    recorded verses from there on through every recorded sura after it, and opening the reader
    at the verse it starts with, so the page follows from there; the full player, if up, stays
    up. It offers no Play next: the gaps are many, and going on a verse at a time walks into
    the next. The reciter menu marks it In progress: a pill beside the name on the site and in
    both apps, which the iOS app sets in a list of its own (`ReciterList`). Clearing the flag requires every verse before it can stay
    live. A recitation made outside the repository can be published file by file to its folder
    with the service role, as the bucket's persian-tina folder is, cached for a minute.
  - `pnpm db quran:audio <dir>` uploads a directory of folders with the service role, twelve at
    once, skipping what is there. It writes a reciters.sql beside them for `pnpm db prod:run`,
    then `pnpm db prod:revalidate`.
- **Playback.**
  - One player serves the whole Quran frame. A verse's play action, or the play button in a
    sura's toolbar (from the verse in view), recites from there verse by verse, fetching the
    next ahead. On the verse playing, its play action is pause, and play again once paused. At a
    sura's end it goes on to the next sura, stopping after the last, or with repeat on starts
    the sura again. Going on into the next sura while the reader is on the sura that ended, the
    page goes on with it, in the same mode and languages.
  - While it plays, the row above the dock is the mini player (`DockMiniPlayer` in
    `RecitationRow`). It belongs to the frame, not to a sura's page, so it stays when the sheet
    is lowered and wherever the reader goes: the sura's painting, "Verse 2:255", the reciter
    with their language's two letters boxed (`DockMark`), the reciter menu as a person
    (`ReciterGlyph`), play or pause and the verse after (the verse before too, on a desk), a
    hairline of how far through the verse it is, and the x that stops it.
  - A press on it opens the full player (`RecitationSheet`): the sura's painting with the verse
    and the sura's name; the sura's verses in the reader's translation (`/api/sura`), with the
    Arabic beneath each only when the reader has Arabic on, the one playing kept in view, each a
    press that recites from it, or the painting with the verses off; how far through the sura
    (`Meter`); the verse before, play or pause and the verse after; and at its foot the verses
    or the painting, the reciter (a menu of every recitation by language), Repeat the sura and
    the sura opened in the reader at the verse playing. Its x stops the recitation.
  - The verse playing takes the highlight (`data-recited`, the `accent-highlight` token) in
    every mode. When playing starts, the page glides to the verse, later whenever it is out of
    view, and again when the page comes back from out of sight (a hidden page runs no frames, so
    it misses verses). The system's media controls pause and step it.
  - The reader's own scroll past a nudge (twice the `xl` space, 80 points) lets the page go: it
    stays where they took it as each verse starts, the verse in view or not, until the way back
    or a new recitation takes it up again. A smaller scroll, and the page's own glide, change
    nothing. While let go and the verse playing is out of view, a glass button above the mini
    player ("2:3" with an arrow up or down toward it, named "Back to 2:3", as the app's
    `JumpToLive`) takes the page back to it and follows again. It centers over the dock's whole
    row, the round search button's part included. On a sura
    while the verse playing is in another, the same button stands with that verse and an arrow
    on ("1:3"), named "Go to verse 1:3", and opens the reader there. Neither shows while verses
    are chosen. In the apps a step to a verse that is not the next also takes the page up again;
    on the site it stays let go.
  - The reciter is chosen from the mini player, the full player or the reader's settings under
    Recitation, by short
    name and picture, grouped by language, in the dashboard's order. It and repeat are kept in
    this browser. Until one is chosen it is the reciter the dashboard makes the default
    (`is_default`), so a change of default reaches everyone who has not chosen. Files stream from
    `<backend>/storage/v1/object/public/quran-audio/<id>/<c>-<v>.mp3`. A new reciter takes up
    the verse playing from its start.
  - The reciter chosen is the live row of that list on the site and in both apps: the accent
    wash, as the track playing takes in a list of them, and its check in the accent (an
    Option's `live` on the site).
  - Beside each reciter in that list an info glyph ("About Mishary") raises the reciter's own
    sheet and chooses nothing (`ReciterSheet` on the site and in both apps): their portrait where
    they have one, Play, the name where the list shows a shorter one, the language, and one bar
    of how much of the Quran is recorded, under the word Recorded. A recitation that is not in
    progress has a full bar and Complete beneath it, since it is published only with every
    verse. One in progress carries the In progress pill under the portrait, a bar of what
    `quran_recorded` answers with the share of the verses beneath it ("48%"), and each recorded
    sura, listed as Browse all lists them. No count of suras or verses is written out: a sura
    that is whole is its name alone, and one that is not has a bar under its name.
  - Play takes the voice and recites in it. A whole one takes up the verse being recited, from
    its start where the voice is new and from where it stood paused where it is the same; with
    nothing recited it starts the sura the reader has open in the apps, or the book. One in
    progress plays what it has from its first recorded sura, or from the sura pressed, and the
    reader opens there. The voice's language is turned on in the reader as a voice chosen in
    the list turns it on.
  - The site reads `quran_recorded` as the menu opens, at most once a minute a reciter, so the
    sheet opens whole. On the site and Android the list closes as the sheet rises; in the iOS
    app the sheet rises over the list, which is there again once it is lowered and goes with
    it on Play. To fit the glyph, the iOS app's list and the Android popovers that hold the
    voices are 300 wide. Every recitation is a file a verse, streamed, with no word timings and
    no offline copy, so the sheet says none of that.
- **The PDF editions.**
  - `pnpm db quran:pdf <edition,...|all> [--prod] [--translator bengali=Name,...]` reads
    the text as it stands with the anon key, from the local stack or, with `--prod`, production,
    shapes it into a book (a sura's verses as rows, each footnote marker bound to its note) and
    sets it with Typst, through the compiler's Node binding, a dev dependency of `packages/db`.
    No browser prints it and nothing is installed on the machine. A browser's print gives no
    notes at a column's foot, no running head of the page's verses and no page numbers for the
    suras in one pass.
  - An edition is an A5 book. It opens with a title page, the publisher's notice (the mark, whose
    translation it is, the address of the rights page and the edition's code) and the suras in
    three columns beside the pages they open on; the text starts on a right-hand page. One
    language runs in two justified, hyphenated columns with a hairline between: a verse a line
    under its bold number, subtitles centered in bold, and each footnote at the foot of its
    column under its verse's reference. A verse's second note carries two signs, as the printed
    book has it. Suras run on, each under its number, its title, its transliteration and its
    Arabic title. The running head gives the verses a page holds at its outer corner and the
    sura's title at its center, and the page number stands at the foot. A right-to-left language
    mirrors the columns and the binding. Tamil alone is left ragged: its words are long and
    nothing hyphenates them, so justified they open wide gaps. Bookmarks name a sura and, under
    it, its subtitles. The notice says the edition is set from the text kept at
    wikisubmission.org, the translation its translator's work and the typesetting
    WikiSubmission's. It never says the text is reproduced as published or without alteration,
    a claim a maintained text cannot hold as corrections land.
  - An edition is named by its key: a language (`english`), or a language with the Arabic
    beside it, verse by verse, with the notes at the foot of the page (`english+arabic`). The
    Arabic is always the key's last part. `all` is the standard editions, each language alone
    and each with the Arabic, twenty-four in all; these are the ones kept and offered. Two
    languages joined by a plus (`english+turkish`) stand side by side, each verse's notes
    beneath it, and with the Arabic (`english+turkish+arabic`) it runs across the page above the
    pair. The command's build of two is for reading: it leaves no SQL and no upload. One made on
    the dashboard is kept and served by its key, and named on the pages of both its languages.
  - The dashboard sets an edition in the viewer's own browser, in a worker, with the same
    typesetter compiled to WebAssembly: no server builds one. A language alone takes about five
    seconds and one with the Arabic up to a minute, and three of the four gigabytes of memory a
    page may have, so one is built at a time and a computer is the place for it. It leaves the tags
    out as it sets the page (`untagged` in the template), and its edition code is the command's for
    the same text, so either finds the other's up to date. The file goes to the Library's bucket
    under its hash; `publish_quran_edition` then checks it is there and that the viewer may edit the
    Library and each language, and names it. `remove_quran_edition` takes away one of two languages,
    never one a reader's choices can name.
  - Open faces are embedded, one a script: Libertinus Serif for Latin and Cyrillic, which the
    compiler carries, and Noto Naskh Arabic, Noto Nastaliq Urdu, Noto Serif Bengali and Noto
    Serif Tamil, unpacked in memory from the WOFF files `@fontsource` ships. Amiri Quran sets the
    Arabic, as the reader does, and Inter the notice. The PDF carries no date, so the same text
    builds the same file byte for byte, and no accessibility tags, which about double a file;
    `--tags` adds them.
  - The run leaves, in `packages/db/.written/quran/pdf`, each PDF under its hash with the uploads
    manifest as `pnpm db library:upload` takes it, a copy under a readable name, and the SQL for
    `prod:run` after the upload. The SQL records each standard edition in `quran_editions`, and
    for a language alone it also keeps the Library's International shelf: a work a language on
    it (format document, `language` in its meta, out of the AI since the Quran is already read
    from its tables) and its hosted PDF, the same file the edition's row names, the older PDF of
    a work removed. An edition with the Arabic is no work's; its row alone names its file.
  - The site serves an edition at `/quran/book/<key>.pdf`, to anyone. The address stays the same
    while a publish replaces the file behind it; the file's hash is the validator, and a browser
    or the edge may keep a copy for an hour. The route finds the row on each request and streams
    the file as the Library's file route does, a byte range at a time (`serveKept`). The address
    ends in `.pdf` so the app's router, which opens the site's addresses as its own screens,
    takes it for a file.
  - Book in a sura's menu opens the edition that matches what the reader shows: its
    translation, with the Arabic when the Arabic is on the page (the switch in Verses, the
    original in Reading). The other translations a reader adds are not in it. On the site the
    PDF opens in a new tab; in the app it is fetched to the phone and read in a sheet, kept
    under its file's hash so a publish is noticed the next time the book is opened and the copy
    last kept is read offline.
  - A translator's credit is the Library's: the work's credit in the role translator, which
    Contributor's Credits edits, the generator reads for the title page and the notice, and
    `--translator` seeds. A machine credited as a translator is named in the notice alone, which
    says the English was its source and that no translator has reviewed it.
  - A built edition does not follow the text on its own: when the text changes, it is built again
    from the language's page, or `pnpm secrets run pnpm db quran:publish` rebuilds every one from production, uploads, records and
    refreshes the site's reads, in one run. An edition's row keeps a hash of what it was built
    from: the text, the titles, the credits and everything that sets the page (the template,
    the faces, the mark and the typesetter's version). A publish rebuilds only the editions
    whose hash moved, so a change to the template rebuilds them all; `--force` does the same
    and reads no hash. The hash's first eight characters are printed on the notice page as the
    edition. The publish ends with `pnpm db library:sweep`, which removes the kept files that
    no resource and no edition names any more. The table must be there first: a publish against
    a database without it stops before it builds.

## What it stores

- `quran_reciters`: `id` (`<language>-<name>`, also the bucket folder), `name`, `short_name`
  (what the player shows, empty for the name), `language` (`arabic` or a translation's column),
  `position`, `published`, `in_progress`, `gender` (`female` or `male`, empty until an editor says; the
  dashboard alone shows it, and the portrait follows it), `is_default` (the one heard until a reader chooses) and
  `picture_path` (its picture in the public `quran-reciters` bucket). It is content: production holds the rows,
  `pnpm db sync` copies them, and the change log watches them.
- `quran_reciter_pictures` keeps the pictures the studio once drew. The dashboard no longer lists
  them or accepts custom pictures. Older files stay in storage.
- `quran_editions`: `key` (the edition's key, a wire value the site's address and the app
  spell), `storage_path` and `file_hash` (the file in the `library` bucket, under its hash),
  `size_bytes`, and `built_from` (the hash of what it was built from). Anyone reads it; only the
  build's SQL and `publish_quran_edition` write it, so it is not content and the change log does not watch it. A Storage
  policy lets anyone read a file in the `library` bucket that a row here names, beside the
  Library's own, which asks for a visible work.
- The `quran-audio` bucket is public, MP3 only, at most 25 MB a file. Contributors add, replace and
  remove files. Its objects are named `<reciter>/<chapter>-<verse>.mp3`; those names are a wire
  contract.
- Subtitle and footnote language columns default to `''`, so a row can be added for one
  language.
- The browser keeps `ws.quran.reciter` and `ws.quran.repeat` in `localStorage`, a reader's
  reciter and repeat.

## What it touches

The reader's cache (`lib/quran/index.ts`), the change log, the Library's AI checks of sura works, Storage,
the dock's accessory row (`docs/Features/dock.md`), the reader's settings
(`docs/Features/quran-reader.md`) and the dashboard's registry (`docs/Features/dashboard.md`).

## Checking the reader on all three platforms

Start a recitation. Scroll a line and let the next verse start. The reader should follow it.
Scroll farther than twice the `xl` space (80 points) and wait for two verses. The page should stay where you left it.
Tap the return control to follow again. Scroll away and start another recitation. The new
recitation should take you to its verse.

## Decisions

- 2026-12-29: The owner sent the first reciter sheet back the same day. It wrote out counts
  ("59 of 114", "286 of 286"); it is now bars, as the dashboard draws a recitation's suras,
  with no count written. It had nothing to press; it now has Play and suras that play. The
  chosen voice's check stood beside the new info glyph and was lost; the chosen row is now the
  live one, in the accent wash with its check in the accent. The In progress pill keeps its
  words.

- 2026-12-29: At the owner's request, an info glyph beside each reciter in the list raises a
  sheet about that reciter on the site and in both apps. It is built from what the reciter's
  row and `quran_recorded` already say, with no new column. A reciter with no portrait shows
  none: the stand-in an artwork draws is a music note, which says the wrong thing of a
  recitation.

- 2026-12-28: A portrait is the only artwork offered for a recitation. The editor chooses the
  voice first. Stubble and short beards follow each face, and the palette colors the paper,
  clothes and sound while hair keeps its natural color.

- 2026-12-28: The language and reciter’s name sit in opposite corners with equal weight.
  The new drawings have their own filenames. Opening an older portrait brings its choices into
  the new drawing with the reciter's name at the lower left. The old file stays in place.

- 2026-12-27: At the owner's request, In progress is a pill beside the reciter's name in the iOS app again, as on the
  site and Android. The system's menu cannot set one after a name, so the voices open as a list of the app's own
  (`ReciterList`), from the mini player, Now Playing and the reader's menu.
- 2026-12-25: At the owner's request, a reciter's picture is built on the dashboard from parts
  kept in the code, and no image model draws it. The side view and the voice follow Selami's
  picture, without the book. Color, face, skin, hair, facial hair and glasses are chosen apart, so
  the set stays one set as recitations are added. The words on the picture are the editor's, the
  language in its own script until changed. The builder is a sheet with its one action at the
  foot: set on the page, Use portrait beside the preview was too easy to miss. This
  replaces the drawing in the three entries below. The function that queued a drawing and its kind
  of job are dropped, with the jobs of that kind; the pictures already drawn are kept.

- 2026-12-24: At the owner's request, the drawn reciters differ more. Seven came out as nearly one: the
  same head traced, and four in the first one's terracotta, though each had been given a color of its
  own. A picture is now drawn beside no other, the person and the shape of the voice are given in turn
  from the prompt's lists, and the colors are put in by the service. It also cuts away the white margin,
  which every one had though the prompt forbade it.
- 2026-12-24: At the owner's request, a reciter's drawn picture shows a person reciting, the same one
  for everyone but for the figure and the color. A land with one natural thing in it, chosen each time
  by Claude to be unlike the others, came out as a tree that said nothing of a reciter, and no two
  would have matched. The first also came with a white edge, so the house look now says the paint runs
  off all four edges.
- 2026-12-24: At the owner's request, a reciter's picture can be drawn on their page as a track's cover is, by
  the same studio and from the same picker. It could only be a file. A press is enough. A reciter's
  gender is now kept, and the picture is drawn by it. It is said by an editor, never guessed from a name.
- 2026-12-24: At the owner's request, the default and the place in Studio are set from the list of
  recitations as well as from a recitation's page, and shown as pills in the list.
- 2026-12-24: At the owner's request, the languages of the recitations are ordered on their own headings.
  A list of the languages alone, beneath them, said the same names twice.
- 2026-12-23: At the owner's request, a reciter's picture, the default reciter and the order of
  reciters and languages are set on the dashboard, and the site and both apps follow them. An app
  build from before this keeps its own.
- 2026-12-23: Suras in Studio follow their verses, since a recitation is corrected often. They are
  still files of their own, joined once and not on each request, so they are saved and linked to
  as any other.
- 2026-12-23: An edition is set from the dashboard in the editor's own browser, so no server is
  added for it. A second language beside Urdu can run past a browser's memory; the command sets it.
- 2026-12-21: The iOS app's reciter menus keep the catalog's order (`.menuOrder(.fixed)`), as the
  site's and Android's do. The system turns a menu over when it opens upward, so the players at the
  foot of the screen listed the languages and their voices backward. In progress is the item's
  second line there, no longer a pill drawn as its image, which the menu sets before the name.
- 2026-12-19: At the owner's request, the site's way back to the verse recited reads as the
  app's, the key with an arrow up or down toward it, centered over the dock's row, where "Back
  to 2:3" stood alone and centered over the player beside the round search button.

- 2026-12-18: English is a row of Translations again, and a language's sheet holds its editions,
  credits, recitations and export beside its writing, since the languages are mostly finished
  and a sheet that only wrote left nowhere to manage the rest. English was left out as the
  whole every count is measured against; its row reads whole, it is asked for nowhere, and its
  words stay a developer's in Data.

