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
import { subjectTone } from "../lib/quran/chapter-tile";
import type { TopicSummary } from "../lib/quran/topics";
import {
  appendixHref,
  DOCUMENTS,
  introductionHref,
  plainState,
  suraHref,
  topicHref,
  topicKindHref,
  topicsHref,
} from "../lib/reader/href";
import { DocumentArtwork, SuraArtwork } from "./cover-image";
import { ShelfName } from "./shelf-name";
import { SubjectChoice } from "./subject-choice";

/**
 * The book's shelves, as the home page's Final Testament and the Quran's front page both hold
 * them: every sura, the introduction and the appendices, each a shelf of rows with a small square
 * of its painting, and the subjects by kind, each a row of posters on its tone, all scrolling
 * sideways. The home page chooses
 * one with chips; the front page sets each as a row of its own. The subjects stand as a row a
 * kind, each under its name, the way to every one of the kind.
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
    <Shelf label={DOCUMENTS.documents} size="large">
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

/** The subjects a shelf holds of each kind; the rest are in the directory. */
const SUBJECTS_A_SHELF = 24;

/** The topics are the vast kind: three rows of them, scrolling as one, as the suras do. */
const TOPIC_ROWS = 3;
const TOPICS_A_ROW = 16;

/** A shelf's worth of a kind, in a new order of chance. */
const drawn = <T,>(list: readonly T[], most = SUBJECTS_A_SHELF): T[] =>
  shuffle(list.length)
    .slice(0, most)
    .flatMap((i) => (list[i] === undefined ? [] : [list[i] as T]));

/**
 * The subjects by kind, as the app holds them under Topics: the Library's topics, then the book's
 * themes and its figures, two dozen of each drawn at random every time the page is drawn, so each
 * visit shows others (the directory keeps them all, most discussed first); each kind its own
 * turn of tones (`SUBJECT_TILES`), drawn plain, and a kind with none left out.
 */
export function subjectKinds(topics: readonly TopicSummary[]) {
  return (
    [
      ["topic", "Topics"],
      ["theme", "Themes"],
      ["figure", "Figures"],
    ] as const
  )
    .map(([kind, label]) => ({
      kind,
      label,
      topics: drawn(
        topics.filter((t) => t.kind === kind),
        kind === "topic" ? TOPIC_ROWS * TOPICS_A_ROW : SUBJECTS_A_SHELF,
      ),
    }))
    .filter((k) => k.topics.length);
}

/**
 * The subjects a row a kind, the Library's topics first, each under its name with a chevron, the
 * way to every one of the kind in the directory, as the Library's shelves stand under theirs.
 */
export function SubjectShelves({ kinds }: { kinds: ReturnType<typeof subjectKinds> }) {
  return (
    <VStack spacing="lg">
      {kinds.map((k) => (
        <VStack key={k.kind} as="section" spacing="md" aria-labelledby={`subjects-${k.kind}`}>
          <ShelfName
            id={`subjects-${k.kind}`}
            href={topicKindHref(plainState, k.kind)}
            title={k.label}
            font="heading"
          />
          <Shelf
            label={k.label}
            {...(k.kind === "topic"
              ? { rows: Math.min(TOPIC_ROWS, Math.ceil(k.topics.length / TOPICS_A_ROW)) }
              : {})}
          >
            {k.topics.map((t, i) => (
              <CoverLink
                key={t.slug}
                href={topicHref(plainState, t.slug)}
                title={t.title}
                plain
                tone={subjectTone(k.kind, i)}
              />
            ))}
          </Shelf>
        </VStack>
      ))}
    </VStack>
  );
}

/**
 * The subjects every kind mixed, four dozen at random, in three rows that scroll as one, as the
 * app's Explore sets its book row: no kind named, each tile its tone alone from its place.
 */
export function SubjectWall({ kinds }: { kinds: ReturnType<typeof subjectKinds> }) {
  const shown = mixed(kinds);
  if (!shown.length) return null;
  return (
    <Shelf
      label="Subjects"
      size="large"
      rows={Math.min(TOPIC_ROWS, Math.ceil(shown.length / TOPICS_A_ROW))}
    >
      {shown.map((t, i) => (
        <CoverLink
          key={t.slug}
          href={topicHref(plainState, t.slug)}
          title={t.title}
          plain
          aspect="tile"
          tone={subjectTone("topic", i)}
        />
      ))}
    </Shelf>
  );
}

/** Every kind together, four dozen in an order of chance drawn each time the page is. */
function mixed<T>(kinds: ReadonlyArray<{ topics: readonly T[] }>): T[] {
  const together = kinds.flatMap((k) => k.topics);
  return shuffle(together.length)
    .slice(0, SUBJECTS_ALL)
    .flatMap((i) => (together[i] === undefined ? [] : [together[i] as T]));
}

/** A subject as Explore's rows draw it, ready for a client component to filter and lay out. */
export interface SubjectTile {
  slug: string;
  title: string;
  href: string;
}

/** How many subjects All mixes: three rows of sixteen, as many as the topics' own rows hold. */
const SUBJECTS_ALL = TOPIC_ROWS * TOPICS_A_ROW;

/**
 * Explore's subjects in rows that scroll as one, as the Chapters stand above them, drawn anew each
 * time the page is, with a chip for each kind after All (`SubjectChoice`): All mixes the kinds,
 * four dozen at random; a kind narrows to its own. Each tile is its tone alone, which
 * comes from its place in the rows, so no two side by side or one above another share one.
 */
export function SubjectExplore({ kinds }: { kinds: ReturnType<typeof subjectKinds> }) {
  const tiled = (k: (typeof kinds)[number]): SubjectTile[] =>
    k.topics.map((t) => ({
      slug: t.slug,
      title: t.title,
      href: topicHref(plainState, t.slug),
    }));
  const each = kinds.map((k) => [k.kind, tiled(k)] as const);
  const all = mixed(each.map(([, topics]) => ({ topics })));
  return (
    <SubjectChoice
      kinds={kinds.map((k) => ({ kind: k.kind, label: k.label }))}
      lists={{ all, ...Object.fromEntries(each) }}
    />
  );
}

/** How many subjects the grid holds; the rest are a chevron away. */
const SUBJECTS_A_GRID = 24;

/**
 * What the book teaches by subject as one grid to wander, as the app's Search holds it before a
 * search (`ExploreGrid`): under Explore, its chevron the way to every subject with its filters, the
 * topics, themes and figures together, taken from each kind in turn so the three mix, in an order
 * of chance, each tile its tone alone, from its place in the grid, and
 * Explore all at its foot.
 */
export function SubjectGrid({ kinds }: { kinds: ReturnType<typeof subjectKinds> }) {
  const tiles: Array<{ kind: (typeof kinds)[number]; index: number }> = [];
  for (let index = 0; tiles.length < SUBJECTS_A_GRID; index++) {
    const next = kinds.filter((k) => index < k.topics.length);
    if (!next.length) break;
    for (const kind of next) if (tiles.length < SUBJECTS_A_GRID) tiles.push({ kind, index });
  }
  if (!tiles.length) return null;
  // In an order of chance, drawn anew each time the page is asked for, so it is new every visit.
  const order = shuffle(tiles.length).flatMap((i) => (tiles[i] ? [tiles[i]] : []));
  return (
    <VStack as="section" spacing="md" aria-labelledby="subjects-explore">
      <ShelfName
        id="subjects-explore"
        href={topicsHref(plainState)}
        title="Explore"
        font="heading"
      />
      <Grid as="ul" base={2} cols={3} aria-label="Explore">
        {/* Tones by place, in the topics' turn of six: two or three to a row, no two side by
            side or one above another share one, whatever kinds the draw mixed. */}
        {order.map(({ kind: k, index }, place) => {
          const t = k.topics[index];
          if (!t) return null;
          return (
            <li key={t.slug} className="flex min-w-0 flex-col">
              {/* A tile's shape, as the app's grid draws its subjects, not a poster's. */}
              <CoverLink
                href={topicHref(plainState, t.slug)}
                title={t.title}
                plain
                tone={subjectTone("topic", place)}
                shape="card"
                className="aspect-tile"
              />
            </li>
          );
        })}
      </Grid>
      <MoreLink href={topicsHref(plainState)} glyph={<GridGlyph aria-hidden />}>
        Explore all
      </MoreLink>
    </VStack>
  );
}
