import {
  CoverLink,
  cn,
  focusRing,
  Grid,
  GridGlyph,
  LinkElement,
  MoreLink,
  Row,
  Shelf,
  shuffle,
  Text,
  VStack,
} from "@ws/ui";
import { placedTone, SUBJECT_TONES, subjectTone } from "../lib/quran/chapter-tile";
import type { TopicSummary } from "../lib/quran/topics";
import {
  appendixHref,
  DOCUMENTS,
  introductionHref,
  plainState,
  suraHref,
  topicHref,
  topicsHref,
} from "../lib/reader/href";
import { DocumentArtwork, SuraArtwork } from "./cover-image";
import { ShelfName } from "./shelf-name";

/**
 * The book's shelves, as the home page's Final Testament and the Quran's front page both hold
 * them: every sura, the introduction and the appendices, each a shelf of rows with a small square
 * of its painting, and the subjects, every kind together as tiles on their tones, all scrolling
 * sideways. The home page chooses one with chips; the front page sets each as a row of its own.
 */

/**
 * Every sura as a row: a small square of its painting with its number on it, its name and its
 * name as it is said, four to a column and the columns scrolling sideways in order (1 to 4, then
 * 5 to 8), so the whole book is a few swipes long and a screen's height holds a column whole. The
 * posters stand at the head of a sura's own page.
 */
export function SuraShelf({
  chapters,
}: {
  chapters: ReadonlyArray<{ number: number; title: string; transliterated: string }>;
}) {
  return (
    <Shelf label="Suras" size="large" rows={4} flow="column" className="book-shelf">
      {chapters.map((c) => (
        <Row
          key={c.number}
          href={suraHref(plainState, c.number)}
          artworkNumber={c.number}
          artwork={<SuraArtwork number={c.number} />}
          title={c.title}
          meta={c.transliterated}
          className="rounded-control px-xs"
        />
      ))}
    </Shelf>
  );
}

/** The introduction or an appendix as its card shows it; the introduction has no number. */
export interface DocumentSummary {
  key: string;
  number: number | undefined;
  title: string;
  preview: string;
}

/**
 * The introduction, then every appendix by number, each a card shaped for an essay rather than a
 * row: its painting wide with its title and number on it, then its opening words, so a reader
 * sees what it argues before opening it. One row that scrolls sideways, in order.
 */
export function DocumentShelf({ documents }: { documents: readonly DocumentSummary[] }) {
  return (
    // Two rows filled a column at a time, as the app's appendices stand.
    <Shelf label={DOCUMENTS.documents} size="large" rows={2} flow="column" cards>
      {documents.map((d) => (
        <DocumentCard key={d.key} document={d} />
      ))}
    </Shelf>
  );
}

function DocumentCard({ document: d }: { document: DocumentSummary }) {
  const href =
    d.number === undefined ? introductionHref(plainState) : appendixHref(plainState, d.number);
  return (
    <LinkElement href={href} className={cn("group flex flex-col gap-sm rounded-card", focusRing)}>
      {/* The title and the number on the painting's shade, so the opening words beneath start at
          the same height on every card, whether the title takes one line or two. */}
      <span className="artwork-edge relative aspect-video overflow-hidden rounded-card bg-fill">
        <span aria-hidden className="absolute inset-0">
          <DocumentArtwork
            id={d.key}
            number={d.number}
            sizes="(min-width: 64rem) 25vw, (min-width: 48rem) 33vw, 66vw"
          />
        </span>
        <span className="artwork-shade appearance-dark absolute inset-0 flex items-end justify-between gap-sm px-md">
          <Text as="span" font="heading" color="on-tile" className="line-clamp-3">
            {d.title}
          </Text>
          {d.number !== undefined ? (
            <Text as="span" font="title" color="secondary" className="shrink-0 tabular-nums">
              {d.number}
            </Text>
          ) : null}
        </span>
      </span>
      {d.preview ? (
        <Text as="span" font="subhead" color="secondary" className="line-clamp-3">
          {d.preview}
        </Text>
      ) : null}
    </LinkElement>
  );
}

/** How many subjects a wall or a grid draws; the rest are in the directory. */
const SUBJECTS_SHOWN = 48;

/** The rows a wall of subjects stands in, scrolling as one, while each holds this many at least. */
const SUBJECT_ROWS = 3;
const LEAST_A_ROW = 6;

/** How many subjects the grid holds; the rest are a chevron away. */
const SUBJECTS_A_GRID = 24;

/**
 * The subjects a page shows: every topic, theme and figure together, with no kind named, four
 * dozen in an order of chance drawn every time the page is, so each visit shows others (the
 * directory keeps them all, most discussed first).
 */
export function drawSubjects(topics: readonly TopicSummary[]): TopicSummary[] {
  return shuffle(topics.length)
    .slice(0, SUBJECTS_SHOWN)
    .flatMap((i) => (topics[i] === undefined ? [] : [topics[i] as TopicSummary]));
}

/**
 * The subjects in up to three rows that scroll as one, as the Chapters stand, each row holding six
 * at least. The tiles are the app's: wide (`large`, as its `tiles` shelf), at the tile's shape,
 * the name at the heading's size. Tones run by place in the rows (`placedTone`), so no two
 * neighbors match.
 */
export function SubjectWall({ subjects }: { subjects: readonly TopicSummary[] }) {
  if (!subjects.length) return null;
  const rows = Math.max(1, Math.min(SUBJECT_ROWS, Math.floor(subjects.length / LEAST_A_ROW)));
  const cols = Math.ceil(subjects.length / rows);
  return (
    <Shelf label="Subjects" size="large" rows={rows}>
      {subjects.map((t, i) => (
        <CoverLink
          key={t.slug}
          href={topicHref(plainState, t.slug)}
          title={t.title}
          plain
          aspect="tile"
          tone={placedTone(SUBJECT_TONES, i, cols)}
        />
      ))}
    </Shelf>
  );
}

/**
 * What the book teaches by subject as one grid to wander, as the app's Search holds it before a
 * search (`ExploreGrid`): under Explore, its chevron the way to every subject, two dozen in an
 * order of chance, each tile its tone alone from its place in the grid, and Explore all at its
 * foot.
 */
export function SubjectGrid({ subjects }: { subjects: readonly TopicSummary[] }) {
  const shown = subjects.slice(0, SUBJECTS_A_GRID);
  if (!shown.length) return null;
  return (
    <VStack as="section" spacing="md" aria-labelledby="subjects-explore">
      <ShelfName
        id="subjects-explore"
        href={topicsHref(plainState)}
        title="Explore"
        font="heading"
      />
      <Grid as="ul" base={2} cols={3} aria-label="Explore">
        {shown.map((t, place) => (
          <li key={t.slug} className="flex min-w-0 flex-col">
            {/* A tile's shape, as the app's grid draws its subjects, not a poster's. */}
            <CoverLink
              href={topicHref(plainState, t.slug)}
              title={t.title}
              plain
              tone={subjectTone(place)}
              aspect="tile"
            />
          </li>
        ))}
      </Grid>
      <MoreLink href={topicsHref(plainState)} glyph={<GridGlyph aria-hidden />}>
        Explore all
      </MoreLink>
    </VStack>
  );
}
