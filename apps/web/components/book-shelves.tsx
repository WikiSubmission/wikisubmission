import { CoverLink, Grid, GridGlyph, MoreLink, Shelf, shuffle, VStack } from "@ws/ui";
import { type Cover, cover } from "@ws/ui/covers";
import {
  DOCUMENT_TILE,
  documentTone,
  SUBJECT_PATTERNS,
  SUBJECT_TILES,
  subjectTone,
} from "../lib/quran/chapter-tile";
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
import { CoverImage } from "./cover-image";
import { ShelfName } from "./shelf-name";
import { SubjectChoice } from "./subject-choice";

/**
 * The book's shelves, as the home page's Final Testament and the Quran's front page both hold
 * them: every sura, the introduction and the appendices, and the subjects by kind, each a row of
 * posters that scrolls sideways (on its tile until its painting is made). The home page chooses
 * one with chips; the front page sets each as a row of its own. The subjects stand as a row a
 * kind, each under its name, the way to every one of the kind.
 */

/** A poster's picture, sized for a shelf of them. */
function posterImage(src: Cover | undefined) {
  return src ? (
    <CoverImage
      src={src}
      sizes="(min-width: 1024px) 17vw, (min-width: 768px) 25vw, 42vw" // tokens-allow: a responsive image hint for the browser, not a visual value
    />
  ) : undefined;
}

/** The suras' rows: thirty-eight to a row, three rows, as the app sets them. */
const SURAS_A_ROW = 38;

/**
 * Every sura, a poster each, its number at the head and its names at the foot, in three rows of
 * thirty-eight (1 to 38, 39 to 76, 77 to 114) that scroll sideways as one, as the app's do, where
 * one row of 114 ran on and on. The rows scroll freely, no card catching a swipe, and fade at the
 * trailing edge while more follows.
 */
export function SuraShelf({
  chapters,
}: {
  chapters: ReadonlyArray<{ number: number; title: string; transliterated: string }>;
}) {
  return (
    <Shelf label="Suras" rows={Math.ceil(chapters.length / SURAS_A_ROW)} fade>
      {chapters.map((c) => (
        <CoverLink
          key={c.number}
          href={suraHref(plainState, c.number)}
          figure={String(c.number)}
          title={c.title}
          subtitle={c.transliterated}
          seed={`sura-${c.number}`}
          aspect="chapter"
          picture={posterImage(cover("sura", c.number))}
        />
      ))}
    </Shelf>
  );
}

/**
 * The introduction, then every appendix by number, on appendix 4's waves in a tone by number, in
 * two rows that scroll sideways as one and shade at the trailing edge, as the suras stand in
 * three and as the app sets them.
 */
export function DocumentShelf({
  appendices,
}: {
  appendices: ReadonlyArray<{ number: number; title: string }>;
}) {
  const documents = [
    {
      key: "introduction",
      href: introductionHref(plainState),
      title: DOCUMENTS.introduction,
      number: undefined,
    },
    ...appendices.map((a) => ({
      key: `appendix-${a.number}`,
      href: appendixHref(plainState, a.number),
      title: a.title,
      number: a.number,
    })),
  ];
  return (
    <Shelf label={DOCUMENTS.documents} rows={2} fade>
      {documents.map((d) => (
        <CoverLink
          key={d.key}
          href={d.href}
          figure={d.number === undefined ? undefined : String(d.number)}
          title={d.title}
          titleLines={5}
          seed={DOCUMENT_TILE.seed}
          kind={DOCUMENT_TILE.pattern}
          tone={documentTone(d.number)}
          picture={posterImage(cover(d.key))}
        />
      ))}
    </Shelf>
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
 * pattern, corner and turn of tones (`SUBJECT_TILES`), and a kind with none left out.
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
      pattern: SUBJECT_PATTERNS[kind],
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
              ? {
                  rows: Math.min(TOPIC_ROWS, Math.ceil(k.topics.length / TOPICS_A_ROW)),
                  fade: true,
                }
              : {})}
          >
            {k.topics.map((t, i) => (
              <CoverLink
                key={t.slug}
                href={topicHref(plainState, t.slug)}
                title={t.title}
                seed={SUBJECT_TILES[k.kind].seed}
                kind={k.pattern}
                tone={subjectTone(k.kind, i)}
              />
            ))}
          </Shelf>
        </VStack>
      ))}
    </VStack>
  );
}

/** A subject as Explore's rows draw it, ready for a client component to filter and lay out. */
export interface SubjectTile {
  slug: string;
  title: string;
  href: string;
  seed: string;
  pattern: ReturnType<typeof subjectKinds>[number]["pattern"];
}

/** How many subjects All mixes: three rows of sixteen, as many as the topics' own rows hold. */
const SUBJECTS_ALL = TOPIC_ROWS * TOPICS_A_ROW;

/**
 * Explore's subjects in rows that scroll as one, as the Chapters stand above them, drawn anew each
 * time the page is, with a chip for each kind after All (`SubjectChoice`): All mixes the kinds,
 * four dozen at random; a kind narrows to its own. Each tile keeps its kind's pattern; its tone
 * comes from its place in the rows, so no two side by side or one above another share one.
 */
export function SubjectExplore({ kinds }: { kinds: ReturnType<typeof subjectKinds> }) {
  const tiled = (k: (typeof kinds)[number]): SubjectTile[] =>
    k.topics.map((t) => ({
      slug: t.slug,
      title: t.title,
      href: topicHref(plainState, t.slug),
      seed: SUBJECT_TILES[k.kind].seed,
      pattern: k.pattern,
    }));
  const each = kinds.map((k) => [k.kind, tiled(k)] as const);
  const together = each.flatMap(([, tiles]) => tiles);
  const all = shuffle(together.length)
    .slice(0, SUBJECTS_ALL)
    .flatMap((i) => (together[i] ? [together[i] as SubjectTile] : []));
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
 * of chance, each tile keeping its kind's pattern, its tone from its place in the grid, and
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
                seed={SUBJECT_TILES[k.kind].seed}
                kind={k.pattern}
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
