# Metadata

What each page tells search engines and link previews: its title, description, canonical
address, card image, structured data, and whether it may be indexed. Update this file in the same
change that makes it stale.

## What it is

One builder that every public route calls, one image route that draws the card for any page, the
sitemaps, robots.txt and llms.txt. No route writes a `Metadata` object by hand.

## Where it lives

- Identity: `packages/site`. `site.tagline` (the home title and the default card),
  `site.summary` (the default description), `site.logo` (the stable path of the mark),
  `site.handles.x`. `@ws/site/meta` holds the pure parts: `describe(text, max)`,
  `organizationJsonLd()`, `webSiteJsonLd()`, `breadcrumbJsonLd()`, with tests beside them.
- The builder: `apps/web/lib/meta/`.
  - `page-meta.ts`: `pageMeta(page)` returns Next's `Metadata`; `pageGraph(page)` returns the
    JSON-LD for the same input, and `jsonLdText(page)` the script's text with `<` escaped.
    `cardImage(spec, alt)` is the card as Open Graph and X take it. `NOINDEX` for layouts.
  - `json-ld.tsx`: `<JsonLd page={meta} />`, rendered by the page next to its content.
  - `kinds.ts`: one row per kind of page, with its Open Graph and schema.org types.
  - `scripture.ts`: `suraMeta`, `appendixMeta`, `introductionMeta` for the Quran's routes, their
    paths from the reader's builders (`apps/web/lib/reader/href.ts`).
  - `card-spec.ts`: the card vocabulary, `cardPath(spec)` and `parseCard(query)`.
  - `card.tsx`: the card template and the files it reads.
  - `sitemaps.ts`: the list of section sitemaps and the XML writers.
- Redirects: `apps/web/lib/redirects.ts` and `apps/web/lib/old-site/`.
- Routes: `app/og/route.tsx` (cards), `app/sitemap.xml` (the index), `app/sitemap-pages.xml`
  (pages outside a section), `app/quran/sitemap.ts` (served at `/quran/sitemap.xml`),
  `app/communities/sitemap.xml`, `app/music/sitemap.xml`, `app/library/sitemap.xml`,
  `app/topics/sitemap.ts` (served at `/topics/sitemap.xml`), `app/robots.ts`, `app/llms.txt`, `app/favicon.ico`, `app/apple-touch-icon.png` and
  `app/logo.png` (bytes at stable paths).
- Icons: `packages/ui/assets/favicon`, drawn from the mark by `pnpm icons` (`scripts/icons.mjs`).
- Check: `pnpm --filter @ws/web seo:check [origin]`, in `apps/web/scripts/seo-check.mjs`.

## How it works

A route describes itself as a `PageMeta`: kind, title, description, canonical path, and
optionally a language, a card spec, breadcrumbs, `index: false`, and dates. It exports
`pageMeta(meta)` as its metadata (or returns it from `generateMetadata`) and renders
`<JsonLd page={meta} />`, so the head and the structured data come from one value.

- Titles: the root layout's template adds " | WikiSubmission". A title that would run past 60
  characters with it stands alone; an appendix whose "Appendix N:" title is still too long drops
  the number.
- A preview stands alone in a chat, so it is titled more fully than its tab wherever the tab's title
  is one bare word or name (`shareTitle`): Studio shares as "WikiSubmission Studio", a collection as
  "Sky and water, a collection in WikiSubmission Studio", a work as "<title>, the WikiSubmission
  Library". Its description says what the link opens, once.
- Descriptions: outside production, `pageMeta` throws on a description under 50 or over 160
  characters (`docs/Rules/voice.md` has the rule for writing one). Text from the book arrives
  plain and goes through `describe`, which strips the Arabic pause marks and cuts at a sentence,
  else a whole word: never inside a verse key or an open bracket, and never on a verse key with
  fewer than four words of its verse after it.
- Canonicals: the path alone. Settings (`t`, `also`, `arabic`, `mode`), landing marks (`verse`,
  `block`, `ask`) and sheets (`open`) never enter it. Every relative address in the head
  resolves against `metadataBase` (`apps/web/lib/meta/base.ts`), which is `site.url`, as
  JSON-LD, the sitemaps, robots.txt and llms.txt are.
- Hosts: `apps/web/lib/redirects.ts` is every permanent redirect, read by `next.config.ts`.
  Every host that is not `site.url`'s sends each path there with a 308, except that a host the
  site was once served from (`web.`, `www.`) still serves `/.well-known/*`, `/api/*`,
  `/email/unsubscribe/one-click`, `/library/file/*` and `/quran/figures/*` itself
  (`FORMER_HOST_SERVES`), and the bare domain `/.well-known/*`. It also sends `/legal` to the
  Nonprofit page and `/support` to Contact.
- The old site's addresses live in `apps/web/lib/old-site/`: `redirects.ts` maps each fixed path
  with a home here, and `quran-query.ts` reads its reader's query in the path, which the sura's
  layout hands it when a segment is no sura: one verse (`/quran/2:62`, `/quran/2 255`) lands on
  the verse, a range, a list or words (`/quran/god`) on the search; its index's topic query
  (`/quran/topics people-of-the-scripture`) or a slug alone lands on the topic when there is one,
  since search engines list those addresses and the search is not indexed; `/quran/games` stays a
  404.
  Asked on another host, each of these paths goes to its home in one step (`direct` in
  `lib/redirects.ts`, ahead of the host rules).
- Suras: "Sura 2: The Heifer (Al-Baqarah)", described by its opening verses alone, each after
  its key. A translated sura (`?t=`) reads in its own words and names its `og:locale`.
- Verses: a sura address that opens a verse (`?open=verse:2:255`) or lands on one
  (`?verse=255`) takes the title "Verse 2:255", the verse after its key as the description (a
  short verse runs on into the ones after it, or at a sura's end takes the ones before it), and
  the verse card. The canonical stays the sura. A root sheet names the root.
- Library works: `workDescription` (`lib/library/labels.ts`) describes a work by its own
  description where that says enough (50 characters or more), else from its record: "The
  Computer Speaks: a book by Dr. Rashad Khalifa, 1981, in the Library's Books." Topic pages are
  titled where they are read, "Fasting in the Quran" or "The Mathematical Miracle in the
  Library", so a topic and a page of the same name do not share a title.
- Crawlers: `htmlLimitedBots` in `next.config.ts` is Next's list of crawlers that get a page
  whole, its metadata in the head, with Googlebot added; for any other visitor Next streams a
  slow page's title and canonical into the body.
- Headings: one `h1` a page. The Quran's front band (`QuranHero`) is the heading on `/quran`
  alone; under a sura, a document or a topic the sheet's title is.
- Private pages (sign in, search, brand, not found) pass `index: false`; the dashboard layout
  sets `NOINDEX`. They are not disallowed in robots.txt, so a crawler can read the tag.
- JSON-LD: the home page carries `WebSite` (with the search action), `Organization` (logo,
  501(c)(3) status, EIN, profiles) and its own `WebPage`. Every page names its card as its
  picture; a track or an artist keeps its own. A sura is a `Chapter` of the `Book`; an appendix
  or the introduction is an `Article` by Rashad Khalifa; other pages are `WebPage`, with
  `dateModified` when the page gives one. A community's page is `about` a `Place` with its
  locality, region, country and coordinates, and carries an `Event` for each gathering: one
  that repeats with its `eventSchedule` (`repeatFrequency` P1W, P2W or P1M, `byDay`,
  `byMonthWeek`, `startTime`, `endTime`, `scheduleTimezone`), a single date with its `endDate`.
  Each node's type is its kind's `schema` in `kinds.ts`. Every page with a trail carries
  `BreadcrumbList`. The book's name is `DOCUMENTS.book` in `apps/web/content/quran.ts`.

### Cards

`pageMeta` turns a card spec into `/og?k=...&rev=N`. The kinds: default, chapter, verse,
document, track, artist, apps, page, topic, work, community and vicinity.

- A page with nothing of its own to show takes its area's card (`page`, from the closed table in
  `lib/meta/card-pages.ts`): the page's name, the site map's line for it, and the area's name
  above, where the page's name does not already say it.
- A topic, a Library work, a track and a community have cards of their own: what it is above
  (Theme, Library, Music), the name, then its facts (a topic's passages, statements and works; a
  work's credit, kind and year; a track's artists, year and genre, or its length where it has no
  genre; a community's region and country).
- A track and an artist take the painted card's layout with their artwork square on the trailing side: the
  track's cover, else its first artist's picture, else what stands in for a cover in the player, the note
  on the tone its id picks over a still of the drifting pixels (`lib/meta/track-art.ts`). The name is set
  so that its longest word fits beside the square. Music's own card is a wall of its newest tracks'
  artwork (`trackWall`), those with covers where they are seen best. A track also sends its card as a video with
  the recording playing (`og:video`, `music.md`). `lib/meta/draw-card.tsx` draws a card for both.
- Every card is in color and sets its words large, to read in a feed's small preview: the mark
  with the site's name beside it at the leading top, then at the leading foot a small line naming
  the place, the name semibold and tracked tight, and its line under it in the regular weight. No
  card names the domain. A verse keeps the regular weight, as scripture.
- A page with a painted cover (the Quran, a sura, a verse of it, the introduction, an appendix)
  takes the painting's own light as its ground (the painting far out of focus and dimmed,
  `castLight`) and shows the painting on the trailing side with its number at the foot
  (`coverPicture`, JPEGs made from the WebP once per process, since Satori draws no WebP).
- Any other page's card is plain: the page's deepest tone with the meridians across it, as the
  Apps card stands on, and its words alone (`PlainCard`), the area named above the title where
  the title does not say it. A topic, a work, a community or a vicinity with
  no picture of its own, and a shared chat, take it too. A shared chat's card never quotes its
  words: a preview a messenger or a cache keeps would show the question after its owner stopped
  sharing it.
- Studio, each of its categories (`studio-shelf`) and a collection (`studio-collection`) are walls of
  their own works (`artworkWall`), posters where most stand upright and squares otherwise. A category
  with too few takes all of Studio's; a collection with too few
  is its first file on a pile (`piled`), under the words Studio collection. A file
  (`studio-file`) takes the painted card's layout with its picture, or the tile that stands for it on
  the site. A clip's is its still, and a clip also sends a small MP4 of itself (`og:video`, `studio.md`).
  A file's and a collection's card address carries a mark of what it shows (`at`, `cardMark`), so a still
  that comes after the link was first posted is a new card.
- A community's photograph fills its card, its words in white over a shade at the foot; one
  without a photograph takes the Communities' tone.
- The site's own card is a wall of twelve of the book's paintings leaning off the trailing edge
  (`wallPictures`), its tagline before them.
- The Apps card keeps the page's black, the meridians and the app's devices.
- The home page, the private pages and the dashboard keep the default card.

The route parses the spec (a closed set of kinds, integer ids in range, a translation the card
can draw), checks it against the data, and returns 404 for anything else, so it draws only cards
the site links. The default card is immutable for a year; a card that quotes the book is kept a
day with a week of stale-while-revalidate, since its text is corrected in production. Any other
spelling of a valid card's address is a 301 to the one `cardPath` writes. `CARD_VERSION` in
`card-spec.ts` is in every address and is bumped when the design changes.

The route draws the card with Satori and sends it as a JPEG (`cardJpeg`, `CARD_TYPE`), which a
page's head names as the picture's type: a card of paintings is close to a megabyte as a PNG and
about a tenth of that as a JPEG. The Apps card's meridians are `backdropSvg` from `@ws/ui`
(`backdrops.md`). The face is Inter in its Latin, Latin Extended and Cyrillic subsets, read from
`@fontsource/inter`; `outputFileTracingIncludes` in `next.config.ts` carries the files into the
standalone build.

### Sitemaps

`/sitemap.xml` is an index of `SECTION_SITEMAPS`. Each section owns a sitemap beside its routes;
the Quran's takes its paths from the reader's builders, as `/llms.txt` does. Entries carry no
`lastModified`: the Quran's text is corrected in production, not by a migration, so nothing the
build can read dates it, and a wrong date is worse than none. robots.txt lists the index and
every section file.

## What it stores

Nothing. Card addresses (`/og` and its parameters `k`, `n`, `c`, `v`, `t`, `a`, `rev`) and the
stable paths `/logo.png`, `/favicon.ico` and `/apple-touch-icon.png` are a compatibility surface:
scrapers keep them.

## What it touches

`@ws/site` for identity, `@ws/quran` and `lib/quran/index.ts` for suras, verses and documents, the
reader's `quranQuery` for the overlay stack, and `@ws/tokens` for the card's colors.

## Adding a section

A new section is one row in `kinds.ts` (and its case in `pageGraph`, which fails to type check
without one), a sitemap beside its routes listed in `SECTION_SITEMAPS`, a card kind if it needs
its own, and pages that call `pageMeta` with the new kind.

## Decisions

- 2026-12-24: At the owner's request, previews say what they open. A collection's was its bare title,
  a sentence that said collection twice, and a picture no different from one file's. The design version is 22.
- 2026-12-23: The owner asked for better cards for Music. A track's cover was never on its card, and every card
  was the same words on black. Each now shows its artwork as a sura's shows its painting, so the note
  leaves the corner for the artwork. This takes back December 14 below for Music alone: a tone there is
  the track's own artwork, not its area's color. The design version is 19.
- 2026-12-22: As Sarim asked, Music's cards carry a note at the top trailing corner, and a track's
  card names its genre in place of its length.
- 2026-12-14: At the owner's request, the cards that were an area's tile (its tone and a large
  line glyph) are plain, on the page's black with the meridians, the words alone. The tiles read
  as off brand; painted and wall versions were drawn and passed over. This takes back the color
  of December 9 below, which had left the plain black as bland. The design version is 17.
- 2026-12-14: A shared chat's card no longer quotes its first question. The card was kept a day
  and served stale for a week, so a chat its owner stopped sharing kept its words in previews.
- 2026-12-09: the cards are in color. Every card but a painted one was white words on black with
  the same faint globe, which read as bland and told no area from another. Two directions were
  drawn (the tone across the card, or the picture bleeding in from the trailing side on black)
  and the tone was chosen. A pattern picked by a hash of the title was tried on the tone and
  dropped as random; the plain tone and the globe on the tone were drawn too, and the area's
  glyph was chosen. A glyph on a tone is the card's own exception to the rule that a symbol
  stands on no colored ground.
- 2026-12-09: the cards are JPEGs. The site's own card, a wall of paintings, was 966 KB as a
  PNG and is about 150 KB as a JPEG; a sura's went from about 540 KB to under 100 KB.
