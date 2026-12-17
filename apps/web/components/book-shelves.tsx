import {
  CardLink,
  CardTitle,
  CoverLink,
  Grid,
  GridGlyph,
  MoreLink,
  Shelf,
  shuffle,
  Text,
  Thumb,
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
 * them: every sura a card with a small square of its painting, the introduction and the appendices
 * each a card of its words beside a small painting, and the subjects, every kind together as tiles
 * on their tones, all scrolling sideways. The home page chooses one with chips; the front page sets each as a row of its own.
 */

/**
 * Every sura as a small card: a square of its painting with its number on it, its name and its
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
    <Shelf label="Suras" size="large" rows={4} flow="column" cards className="book-shelf">
      {chapters.map((c) => (
        <CardLink
          key={c.number}
          href={suraHref(plainState, c.number)}
          className="flex items-center gap-sm p-sm"
        >
          <Thumb number={c.number}>
            <SuraArtwork number={c.number} />
          </Thumb>
          <span className="min-w-0 flex-1">
            <CardTitle className="block truncate">{c.title}</CardTitle>
            <Text as="span" font="caption" color="secondary" className="block truncate">
              {c.transliterated}
            </Text>
          </span>
        </CardLink>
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
 * The introduction, then every appendix by number, each a quiet card of its words: a small
 * upright thumb of its painting with its number on it, as a sura's row carries its own, then its
 * title, whole, and its opening words, so a reader sees what it argues before opening it. Two
 * rows that scroll sideways as one, read down each column in turn: the introduction over
 * appendix 1, then 2 over 3, as the suras' columns read.
 */
export function DocumentShelf({ documents }: { documents: readonly DocumentSummary[] }) {
  return (
    // Wide cards, so a title stands whole, as the app's appendices stand.
    <Shelf label={DOCUMENTS.documents} size="extraLarge" rows={2} flow="column" cards>
      {documents.map((d) => (
        <DocumentCard key={d.key} document={d} />
      ))}
    </Shelf>
  );
}

/** How wide a card's painting is asked for: its thumb at two pixels to the point, and its double. */
const CARD_THUMB_WIDTH = 96; // tokens-allow: how many pixels of a picture the browser asks for, not a visual value

function DocumentCard({ document: d }: { document: DocumentSummary }) {
  const href =
    d.number === undefined ? introductionHref(plainState) : appendixHref(plainState, d.number);
  return (
    <CardLink href={href} className="flex items-start gap-sm">
      <Thumb shape="cover" number={d.number}>
        <DocumentArtwork id={d.key} number={d.number} width={CARD_THUMB_WIDTH} />
      </Thumb>
      {/* Three lines in all, shared: a title on one leaves the words two, a title on two leaves
          them one. A row's cards stand at one height, so a longest title two lines over words on
          two left every other card an empty line at its foot. */}
      <span className="line-clamp-3 min-w-0 flex-1">
        <CardTitle className="block">{d.title}</CardTitle>
        {d.preview ? (
          <Text as="span" font="subhead" color="secondary" className="mt-xs block">
            {d.preview}
          </Text>
        ) : null}
      </span>
    </CardLink>
  );
}

/** How many subjects a wall or a grid draws; the rest are in the directory. */
export const SUBJECTS_SHOWN = 48;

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

/** The heading opens the full directory even when the shelf shows only a selection. */
export function TopicShelf({
  id,
  title,
  subjects,
}: {
  id: string;
  title: string;
  subjects: readonly TopicSummary[];
}) {
  return (
    <VStack as="section" spacing="md" aria-labelledby={id}>
      <ShelfName id={id} href={topicsHref(plainState)} title={title} font="title" level="h2" />
      <SubjectWall subjects={subjects} />
    </VStack>
  );
}

/**
 * The subjects in up to three rows that scroll as one, as the Chapters stand, each row holding six
 * at least. The tiles are the app's: wide by default, smaller from the medium width on Home under Explore and Topics, at the tile's shape,
 * the name at the heading's size. Tones run by place in the rows (`placedTone`), so no two
 * neighbors match.
 */
export function SubjectWall({
  subjects,
  compact = false,
}: {
  subjects: readonly Pick<TopicSummary, "slug" | "title">[];
  compact?: boolean;
}) {
  if (!subjects.length) return null;
  const rows = Math.max(1, Math.min(SUBJECT_ROWS, Math.floor(subjects.length / LEAST_A_ROW)));
  const cols = Math.ceil(subjects.length / rows);
  return (
    <Shelf
      label="Subjects"
      size={compact ? "regular" : "large"}
      rows={rows}
      {...(compact ? { className: "tile-shelf" } : {})}
    >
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
