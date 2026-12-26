# Daily reading

The Quran's day for everyone, a part of the Quran reached from its front: the day's passage or
topic to learn, and a deck of cards to go through on it. Update this file in the same change that
makes it stale.

## What it is

- **One day for everyone.** Every day draws from one hand-written list, with no shape to the
  week: a passage chosen for its subject (the Throne verse, the two sons of Adam, the steep path),
  read whole, or a topic across the Quran (a practice of worship, a prophet, a command, the
  Hereafter, the code 19). The day has a title, the painted cover of a sura, its passage, a study,
  the verse the Daily verse notification sends, with a heading and a reminder for it, and its
  cards.
- **A calendar is home.** Sura covers, one a day, the month on a wide screen and a strip on a phone
  (the five days before today, today and tomorrow, Month to open the rest). In the app the strip
  scrolls back through the days before, seven in view. Future days are locked. Choosing a day shows its cover-led card below.
- **Learn.** A short piece on the day: a paragraph that places the passage (where it sits in its
  sura, what came before, who speaks and to whom), then two to five paragraphs that teach the
  day's subject from its verses. The piece is built on the two or three things that matter most,
  never a walk through the verses one by one, with the few words that carry a paragraph's point
  in bold, a verse key in parentheses only where a point needs one, and up to three verses
  between the paragraphs, each the reader's own verse card, led to by the paragraph before it.
  Then Read on, a row of sura covers, the day's own passage first and up to three readings
  elsewhere, each with its range and a line on why, opening the reader there. It opens on the
  day's painting as a band, and each verse the paragraphs name is a link (web `AiText`, iOS
  `AiBlocks` with `CitationLinks`, Android `AiBlocks`); all three draw the bold. Open before the
  cards, after, or on any past day.
- **The cards.** Six to ten cards on the day's subject, gone through in order: a question or
  prompt on the front, its answer on the back in a sentence or two, and the verses it rests on.
  A card may lead to up to two deeper cards, a question it raises answered from verses elsewhere
  in the Quran, one level down. There is no score, no right or wrong and nothing kept of who
  turned what: the answer ships with the card. Any day, past ones included, can be gone through
  again.

The approved prototype for the calendar, the day's card and Learn is kept outside the repository.

## How it works

### The day (quran_days)

`packages/db/supabase/migrations/20261123180000_today.sql`. A row a date, public to read:

| Column | |
| --- | --- |
| `date` | The day, the same for everyone, by UTC. |
| `theme` | The day's title, at most 40 characters ("Joseph and his brothers"). |
| `kind` | `passage` (one passage chosen for its subject, read whole) or `topic` (a subject from several passages) (`20261124181133_daily_from_one_list.sql`). |
| `cover_chapter` | The sura whose cover stands for the day (`packages/ui/assets/covers`, `@ws/ui/covers`). |
| `passage_from`, `passage_to` | The passage's first and last verse keys; null for a topic without one. |
| `study` | `{context?, paragraphs: [text], quotes: [{key, text, after?}], further?: [{from, to, why}]}`: an optional paragraph placing the passage, two to six paragraphs, up to three verses quoted, each after the paragraph at `after`, else at the end, and up to three readings to go on to, each one sura's verses in order, at most forty, with a line on why (`day_study_ok`, `day_reading_ok`, `20261124040000_day_study_context.sql`). |
| `verse_id`, `heading`, `reminder` | The verse the Daily verse sends under the day's title; its heading and reminder, which no notification sends. |
| `cards` | The deck, in order (`day_cards_ok`, `20261124204958_daily_cards.sql`), or `[]`. Shape below. |
| `model`, `prompt_version`, `edited_at` | Who wrote it; a day a developer edited is never written over. |

Days are content: written a few days ahead by the ai service's writer `today` (`writers.md`),
logged in `content_changes` as `ai writer today`, copied by `pnpm db sync`.

### The cards

`quran_days.cards` is a JSON array the clients parse; the generated type is only `Json`:

```json
[
  {
    "front": "What did Joseph see in his dream?",
    "back": "Eleven planets, the sun and the moon, all prostrating before him.",
    "verses": ["12:4"],
    "deeper": [
      {
        "front": "When does the dream come true?",
        "back": "At the end of the sura, when his parents are raised upon the throne.",
        "verses": ["12:100"]
      }
    ]
  }
]
```

The table holds every row to it (`day_cards_ok` and `day_card_ok`): six to ten cards, each with
exactly `front` (10 to 160 characters), `back` (20 to 320), `verses` (one to three different keys,
`sura:verse`) and `deeper` (an array of up to two cards of the same three keys and no `deeper` of
their own), no two fronts alike; or `[]`. A top card's verses are among the day's reading (its
passage, or the topic's verses); a deeper card's may be anywhere in the Quran. The writer checks
that every key is a verse; the table checks only its shape.

**Ready.** A day is ready when it has its study and at least six cards. A day missing, without a
study, or with no cards (`[]`) is not, and the writer writes it again; `job_health()` names the
first date from today (UTC) that is not ready (below).

### The writer

`packages/db/supabase/functions/ai/write/today.ts`, run by the ai service as the writer `today`
(`ai/writers/today.ts`, `writers.md`).

- **The schedule** is code, the same every run: one list, `SCHEDULE`, woven from three
  hand-written ones, each entry a key, a working title, what it covers, and its passages:
  `PASSAGES` (59 passages chosen for their subject), `WORSHIP_TOPICS` (20: the practices and how
  a person stands before God) and `SUBJECT_TOPICS` (60: the prophets and peoples, the Hereafter,
  God's names, the code 19, the commands). A date's entry is its day count since `TODAY_START`
  (2026-11-23), round the list's 139 entries; nothing depends on the weekday. The weave (`weave`)
  places each entry at its share of its own list's length, so the three run side by side evenly;
  then a pass keeps neighbors apart, the last day beside the first: an entry that shares a sura
  with a neighbor, or is a topic of the same list, trades places with the next entry that fits.
  The tests hold every day to that, and every passage to verses the book has.
- **What a day reads.** A passage day reads its passage whole, with its headings and footnotes
  and its sura's outline (`suraOutline`: the sura's length and its headings with the verse each
  opens at). Each topic names its terms, its passages and the appendices that explain it; the day
  reads its passages whole and the verses whose text or footnote holds a term, about 300 in all.
- **One request a day** (`WRITER`, schema output) writes the title, cover sura, the verse with
  its heading and reminder (at most 40 words, a whole sentence, with a note, `STOCK` words
  refused), the study, and the cards. What fails a check is dropped and said in the job's detail.
- **The cards' checks** (`cardsFrom` and `cardProblem`, with `ai/write/quran-text.ts` for the
  text): every verse key a card names exists; a top card's verses are among the day's reading, a
  deeper card's anywhere; any words a card sets in double quotation marks stand word for word in
  one of its own verses (`standsIn`); its own words hold to the house voice
  (`docs/Rules/voice.md`) and use no word the translation does not; its back adds a word of four
  letters or more that the front lacks; and no two cards, deeper ones included, ask the same
  thing. A card that fails is dropped with its deeper cards, a deeper card alone, and so are
  cards past ten and deeper cards past two. A day left with fewer than six cards is not written:
  the job fails with the reason and the next hour's schedule asks again. `write_quran_day`
  refuses a day without six good cards.
- **The study's checks**: the context and the paragraphs at 40 to 900 characters each, two to six
  paragraphs, no list or heading, the house voice, and no verse key that is not a verse, or the
  day is not written. A quote not word for word in one of the day's verses is dropped, and one
  placed after no paragraph goes to the end. A reading (`readingsFrom`) is kept only where both
  keys are verses, in order, in one sura, at most 40 verses (`LONGEST_PASSAGE`), none of them the
  day's own passage or another reading's, with a line of 20 to 140 characters in the house words;
  one that fails is dropped, never the day. The table checks the shape again (`day_reading_ok`).
- **The prompts** are `today-passage` or `today-topic` and `today-rules`, edited on the dashboard
  with the other prompts (rows over the defaults in `_shared/contract/prompts.ts`); a job's note
  comes last as "This time, also: ...". The checks hold to the numbers the default prompts say,
  so a change to one belongs in both. `prompt_version` is `TODAY_PROMPT_VERSION`, with a short
  hash of the prompts once a row changes one.
- **The schedule's run.** Every hour the writer queues the dates from today (UTC) to `ahead` days
  on (7 unless set) whose day is not ready, never one a person edited; a minute later the service
  writes each, the day with its cards upserted in one call (`write_quran_day`). An admin's
  request for a date writes it again with an optional note and clears the edit. What it may spend
  a UTC day (`daily_dollars`, $3 unless set) and whether the schedule runs are set on the
  dashboard (`writer_settings`); a claim reserves `DAY_BOUND` ($0.52: a full 16,000 tokens out
  and a 50,000 token request, more than the longest day's) and the finish settles it
  (`writers.md`). A day comes to about $0.17 to $0.25, so the window costs a few cents a day
  once filled; `--plan` prints each day's request size.

`/health/jobs` reads `job_health()`, whose `days` names today (UTC), `first_unready` (the first
date from today that is not ready), `week` (today and the six days after, each `ready`,
`missing`, `no_study` or `few_cards`, and `edited` where a person edited it) and `last_ready`. A
day not ready within three days of the earliest reader's today (UTC+14) is an outage (503) naming
the date, so the monitor calls while there is time to write it; one a person edited is named as
an admin's, since the writer's schedule leaves it (`apps/web/lib/jobs.ts`).

`pnpm db ai:write today` stays for trials and the plan, reading the same prompts:

```bash
pnpm db ai:write today --local --plan --days=30   # the schedule and a cost estimate; no model, no key
pnpm secrets run pnpm db ai:write today --trial=2026-11-24   # one day, printed, not kept
```

A trial with `--local` reads the local stack and asks for Claude's key alone, since a day is
written from the Quran's text and searches no library. Either takes `--prompts=<file>`, a JSON object of prompt id to text: the day is planned or
written under those words in place of the dashboard's, which is how a change to a day's prompts
is tried before it is live. A run that keeps its days takes no draft.

A run that is not a trial keeps `.written/today` (days.jsonl, a line a day, and today.sql for
`pnpm db prod:run`, a day a person edited left alone), for a range written by hand.

### Prayers

The Daily reading shows no prayers; today's times are Practices' list of rows.
`prayer_marks (user_id, day, prayer)` with `set_prayer` and `prayer_days` is in the database and
neither app calls them. Deleted with the account.

### Notifications

- The Daily verse (`day.verse`) is titled with the day's title, its verse beneath, and opens
  `/quran/daily`. Nothing calls a person to the day's cards.
- Prayer notifications (`prayer.dawn` to `prayer.night`) carry no action that marks a prayer, and
  their payload no day, prayer index or category.

## Where it lives

- Web routes: a page of the Quran, in its sheet over the Quran's front (`quran-reader.md`):
  `/quran/daily` (the calendar and the selected day) and `/quran/daily/<yyyy-mm-dd>` (a day,
  chosen without leaving the page; today or later goes to `/quran/daily`), with `?cards` opening
  the deck. It is no destination of its own in the site map (`packages/site`): `site.daily` names
  the path, the Quran's sitemap lists it, and the way in is the Quran front's card. The reader's
  route table knows the page (`daily` in `apps/web/lib/reader/href.ts`), so choosing a day, which
  renames the address, keeps the sheet where it is.
- Web code: `apps/web/app/quran/daily/_daily` (`daily.tsx` the page, `calendar.tsx`,
  `day-card.tsx`, `study.tsx` the Learn sheet, `read-on.tsx`, `deck.tsx` with `deck.css`,
  `use-today.ts` the reader's today); `apps/web/components/day-study.tsx` draws the study, with
  its verses as `apps/web/components/study-verse.tsx`; `apps/web/lib/daily` (`api.ts`,
  `index.ts`, `cards.ts`, `days.ts`) holds the reads, the parsing and the day arithmetic;
  `apps/web/content/daily.ts` the words. The Quran front's card is
  `apps/web/app/quran/_explore/daily-card.tsx` over `apps/web/components/day-cover.tsx`.
- iOS: `apps/ios/WikiSubmission/Features/Daily/` (`DailyView`, `DailyCover`, `DailyCard`,
  `StudySheet`, `Deck.swift`), the route `.daily` in the Quran room. The Quran tab's head row
  leads with the day's card; Flashcards opens the deck on a full-screen cover over the rooms
  (`DeckCover`, raised by `Router.deck`, no address of its own), which on iOS 18 and later
  zooms out of the day's cover and closes under a pull down, as Now Playing does; Learn is a sheet. The deck's
  back is the solid card (`solidSurface`), as the site's is, since glass turned in perspective
  draws wrongly.
  `docs/Features/ios-app.md` has the screens.
- The writer: `packages/db/supabase/functions/ai/write/today.ts`, with the Quran text it checks
  against in `ai/write/quran-text.ts`, run by the ai service (`ai/writers/today.ts`). Its
  settings and jobs are `writer_settings` and `writer_jobs` (`writers.md`).
- The database: `packages/db/supabase/migrations/20261124204958_daily_cards.sql` (the cards, their
  checks, `job_health()`) and `packages/db/supabase/migrations/20261203174336_writer_day_claim.sql`
  (`write_quran_day`), proved by `packages/db/scripts/sql/check-writers.sql`
  and `check-jobs.sql`. The sample stack uses three days of placeholder text in
  `packages/db/scripts/fixtures/sample/020_daily.sql`.
- Notifications: the contract's streams (`_shared/contract/notifications.ts`), the notify worker.

### On the web

- **Reads.** The page reads only the days its calendar shows (the phone's strip or the month,
  `visibleRange`); the month's read carries of the deck only its first front, which says whether
  a day has cards. The day chosen is read whole (`dayDetail`) once chosen. A read that fails says
  so with Try again (`Failed`): the calendar's in place of the days it did not bring, or beneath
  the days already read, which stay; the study's in the Learn sheet, and the deck's in the deck.
  Today is the browser's and moves on just past midnight and whenever the tab is shown again on a
  new day; a reader on today moves with it, one on an earlier day stays there.
- **The day's card**: the cover, its colors held back and its foot out of focus and shaded, so the words read on
  any painting (`day-cover.css`, `DailyArt` in the apps; Android before 12 has the shade alone); Passage or
  Topic, the title and the place in the Quran; then Learn (the lead) beside Flashcards where the day has cards, else Learn alone. A day
  to come says when it opens.
- **Read on** is a `Shelf` of sura `CoverLink`s, read in context: a card raises its sura's sheet
  at the range from the Daily reading, and opens the sura from the Quran front.
- **The deck** is a full-screen surface beneath the site's navbar, over the sheet and its dock,
  which hides while it is up, always dark on the day's painting blurred behind it. The bar holds
  the close and a segment a card. The cards stand as a stack: the one in hand with the next two
  showing beneath it. A front is the painting with the question over it; a tap on it, or Show
  answer, turns it over. The question on the front is set in the title role. The back holds the question small, the answer, from the card's head, then Ask and
  Verses, folded at first, which drops open the reader's own verse cards, read while the card is
  in hand so they open whole, then, under a hairline, each deeper question, which drops
  its answer, at the card's answer's size, and verse cards open beneath it. The back scrolls inside the card. Ask raises
  SubmissionAI as a sheet over the deck with the card's question in the composer (`openOverlay`),
  lowering back to the same card. The deck is a non-modal dialog, so the dock's field and the
  sheet's Escape still answer over it; while it is open it holds the dock's tabs away
  (`holdTabs`). The foot holds Previous and Next with Show answer, then Next or Done, between; a
  card dragged sideways follows the pointer. Done on the last card closes onto the day's
  reading: on the site the deck already stands over it, and in the apps a deck raised from
  another screen opens the Daily reading as it closes. The arrow keys step, Space turns the card and then
  steps on, and Escape closes; while a sheet stands over the deck the keys are the sheet's.
  Nothing is kept or sent. The deck renders only after hydration, and its close always leaves
  `?cards`.
- **The Quran front's card** is passive: the cover, Passage or Topic, the title and the passage,
  the whole card a link to the Daily reading. Learn (the Learn sheet, raised over the front
  itself), which leads, and Flashcards (`/quran/daily?cards`) in glass stand at its foot, each
  only where the day has it. The day's date ("December 18") with a calendar glyph is a small
  glass button at its top trailing corner, opening the Daily reading's calendar, on the site and
  both apps. Nothing stands until the day is read; then the card fades in (`settle`, none under Reduce
  Motion), and a day not written shows no card.

## What it stores

- `quran_days`: content, as above, the cards with it.
- `prayer_marks`: runtime, private, deleted with the account; unused.

## What it touches

The Quran's verses, footnotes, section headings and covers; Practices for the city and times;
Notifications; the Daily verse on the Quran page.

## Decisions

- 2026-12-25: With the owner's approval, a day's study takes the topic pages' form
  (`today-10`): it teaches two or three things from the day's verses and no longer goes through
  them one by one, sets few verse keys, in parentheses, and bolds the words that carry a
  paragraph's point. Tried on three days against the stored ones, the keys in the prose fell
  from 15, 27 and 20 to 4, 7 and 6 and every check passed. Only the study's prompts changed;
  the cards, the checks and the screens stand. A day written before keeps its study until it is
  asked for again by date.
- 2026-12-23: At the owner's request, the painting on the day's card is settled under its words, on the site and
  both apps. A bright or busy one had shown through them, and stood apart from the page.
- 2026-12-21: At the owner's request, the day's date under the title in both apps is the lede, as every
  page's head sets its line. The iOS app had left it to the navigation bar's subtitle, which the
  system draws small and gray.
- 2026-12-18: At the owner's request, the day's card no longer says the date beside Passage or
  Topic, on the site and both apps: the date already stands over the card or in the bar.
- 2026-12-18: At the owner's request, the front's card carries the day's date as a small button
  at its top trailing corner, the way to the calendar. It opens the Daily reading, whose calendar
  is the month on a desk and the strip with Month on a phone.
- 2026-12-17: At the owner's request, the site's page takes the bar's width and margins
  (`data-sheet-wide`), so the day starts under the navbar's mark, and a verse's key in Learn and
  under a flashcard opens it in its sura in a new tab, leaving the sheet or deck as it was. The
  apps have no tabs: there a tap on the verse opens its own sheet, whose Read in Sura goes there.
- 2026-12-14: As Sarim asked, finishing the flashcards goes to the day's reading on all three
  platforms; Close still returns where the deck rose.
- 2026-12-14: As Sarim asked, a card's back starts at its head on the site as in the app, a
  hairline stands over the deeper questions, and a deeper answer takes the card's answer's size
  rather than its own, on all three platforms.
- 2026-12-05: Learn leads the day's card and the deck is called Flashcards, on the site and in
  the app; a deeper question folds in the accent, its chevron after its words.
- 2026-12-05: See the verses sets its chevron before its words, on the site and in the app.
- 2026-12-06: Ask leads after the answer and the fold beside it is named Verses (Verse for one),
  on the site and in the app.
- 2026-12-06: The app's deck closes under a pull down (a zoom out of the day's cover, iOS 18 and
  later), and the words on a card move with it rather than fading in on their own. The site's
  deck keeps Close and Escape.
- 2026-12-07: A card's Verses start folded, on the site and in the app, so the answer reads
  alone until the verses are asked for.
- 2026-12-10: A card's verses are read as the card comes into the hand, its deeper questions'
  with them, and Verses opens once they are read, on the site and in the app. A card's verse
  quotes no words, so it had opened as its bare key with an empty card beneath until the text
  arrived. The app keeps the verses it has read while it runs (`StudyVerses`), as the site's
  page does.
