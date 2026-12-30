import type { Suggestion } from "@ws/quran";
import {
  BookmarkGlyph,
  ButtonLink,
  ChevronGlyph,
  cn,
  focusRing,
  type GeometryKind,
  type GeometryTone,
  GlyphLink,
  HStack,
  ListGlyph,
  NavLink,
  PlusGlyph,
  PromptButton,
  Rail,
  Section,
  Shelf,
  SparkleGlyph,
  shuffle,
  Text,
  TileLink,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import {
  DocumentShelf,
  type DocumentSummary,
  drawSubjects,
  SubjectWall,
} from "../../../components/book-shelves";
import { LanguagesButton } from "../../../components/reader/languages-button";
import { RandomVerseButton } from "../../../components/reader/random-verse";
import { ShownSuraShelf } from "../../../components/reader/shown-sura-shelf";
import { SuraOrderButton } from "../../../components/reader/sura-order";
import { QuranRecent } from "../../../components/recent-row";
import { ASSISTANT, MESSAGE_PROMPT } from "../../../content/assistant";
import { BOOKMARKS } from "../../../content/bookmarks";
import { aiConfigured } from "../../../lib/ai";
import type { TopicSummary } from "../../../lib/quran/topics";
import {
  appendicesHref,
  bookmarksHref,
  type ChapterSummary,
  chaptersHref,
  chatHref,
  DOCUMENTS,
  plainState,
  topicsHref,
  withView,
} from "../../../lib/reader/href";
import { QuranHead } from "./head";
import { QuranHero } from "./hero";

/** A tile in the chat's row: a question, or New chat. */
interface Tile {
  key: string;
  href: string;
  title: string;
  /** The sparkle at the foot: a way into the chat. */
  sparkle?: boolean;
  /** A glyph at the foot, naming what the tile opens. */
  glyph?: ReactNode;
  /** The link opens the chat's composer in the same tap, the caret in it (`data-compose`). */
  compose?: boolean;
}

/** A list in a new random order. */
const inTurn = <T,>(list: readonly T[]): T[] =>
  shuffle(list.length).flatMap((i) => (list[i] === undefined ? [] : [list[i] as T]));

/** The chat's row: its heading, the composer it opens, then its tiles sharing one pattern. */
interface Row {
  id: string;
  title: string;
  pattern: GeometryKind;
  /** The order this row takes the tones in. */
  tones: GeometryTone[];
  tiles: Tile[];
  /** What stands between the title and the tiles: the chat's composer. */
  lead?: ReactNode;
}

/**
 * The front page, and the base every sheet opens over. There is no page header: the navbar's
 * second row says where the reader is and switches between the works. The page opens on the
 * work's name over the veil (hero.tsx), then the suras with the ways in under them, then the
 * day's cards and where the reader is, then the rest of the book a row each, as the app's Quran
 * tab lays it out: every sura and the introduction and the appendices,
 * each a shelf that scrolls sideways under its heading (the suras as rows, the documents as posters), the title the way to the whole set
 * in its sheet and a search glyph at its end, then Explore, the subjects a row a kind, each kind's name the way to all of it; then the
 * way into the chat. The rows alternate between the page and
 * the panel band. Links carry the plain state: the frame adds the reader's languages as they are
 * followed.
 */
export function Explore({
  day,
  chapters,
  appendices,
  documents,
  suggestions,
  topics,
}: {
  /** The day the suggestions were read for: UTC's, as the page was rendered. */
  day: string;
  /** With each one's place in revelation, so the shelf can stand as revealed. */
  chapters: (ChapterSummary & { revelationOrder?: number | null })[];
  appendices: ReadonlyArray<{ number: number; title: string }>;
  /** The introduction and the appendices with their opening words, for their cards. */
  documents: DocumentSummary[];
  suggestions: Omit<Suggestion, "generatedAt">[];
  /** The Library's topics with how many positions readers may see under each, most first. */
  topics: TopicSummary[];
}) {
  const subjects = drawSubjects(topics);
  // The chat as a row: its way in, drawn as the composer it opens so it stands apart from every
  // tile on the page, then the questions the daily run chose. A site with no AI service has no
  // chat, so no row.
  const ask: Row = {
    id: "ask",
    title: `Ask ${ASSISTANT}`,
    pattern: "rings",
    tones: ["indigo", "plum", "teal", "amber", "rose", "sage"],
    lead: (
      <VStack width="reading">
        <PromptButton
          glyph={<SparkleGlyph />}
          href={chatHref(plainState)}
          data-compose=""
          data-new-chat=""
        >
          {MESSAGE_PROMPT}
        </PromptButton>
      </VStack>
    ),
    // New chat leads, as the composer above it does; then the questions, in a new order on every
    // visit, as in the chat itself.
    tiles: [
      {
        key: "new-chat",
        href: chatHref(plainState),
        title: "New chat",
        glyph: <PlusGlyph className="glyph-text" />,
        compose: true,
      },
      ...inTurn(suggestions.filter((s) => s.section === "questions" && s.kind === "question")).map(
        (s) => ({
          key: s.slot,
          href: chatHref(plainState, s.title),
          title: s.title,
          sparkle: true,
        }),
      ),
    ],
  };

  return (
    // Under the navbar and the scripture bar (the frame's, drawn by the layout), so an anchored
    // row lands clear of both.
    <main id="content" className="under-bars flex-1">
      <QuranHero />
      {/* The book leads: its chapters and the ways in, then the day's cards. */}
      <Section padding="sm">
        <VStack spacing="lg">
          <VStack spacing="md">
            <BookRow
              id="chapters"
              title="Chapters"
              href={chaptersHref(plainState)}
              list="Suras as a list"
              listHref={withView(chaptersHref(plainState), "list")}
              control={<SuraOrderButton />}
            >
              <ShownSuraShelf chapters={chapters} rows={5} />
            </BookRow>
            {/* The ways in that need no choosing, close under the suras as on Home: the languages
                it is read in first, then what the reader keeps and a verse at random. Three labels
                outgrow a phone's width, so the row scrolls sideways, each label whole, rather than
                breaking onto a second line. */}
            <Rail className="gap-sm">
              <LanguagesButton />
              <ButtonLink variant="glass" href={bookmarksHref(plainState)}>
                <BookmarkGlyph aria-hidden />
                {BOOKMARKS}
              </ButtonLink>
              <RandomVerseButton
                title={DOCUMENTS.random}
                chapters={chapters.map((c) => ({ number: c.number, verses: c.verses }))}
              />
            </Rail>
          </VStack>
          <QuranHead
            day={day}
            suggestions={suggestions}
            chapters={chapters}
            appendices={appendices}
          />
          {/* Under the cards, every kind of history with the latest chats, as the app's front. */}
          <QuranRecent />
        </VStack>
      </Section>
      <Section padding="sm" treatment="band">
        <BookRow
          id="appendices"
          title={DOCUMENTS.appendices}
          href={appendicesHref(plainState)}
          list="Appendices as a list"
          listHref={withView(appendicesHref(plainState), "list")}
        >
          <DocumentShelf documents={documents} />
        </BookRow>
      </Section>
      {subjects.length ? (
        <Section padding="sm">
          {/* The subjects in three rows in an order of chance, as the Chapters stand, every kind
              together; the title every subject at once as a grid and the glyph as the
              directory's list, as the app's heading opens them. */}
          <BookRow
            id="explore"
            title="Explore"
            href={topicsHref(plainState)}
            list="Topics as a list"
            listHref={withView(topicsHref(plainState), "list")}
          >
            <SubjectWall subjects={subjects} />
          </BookRow>
        </Section>
      ) : null}
      {/* Then the way into the chat, the next tone along. */}
      {aiConfigured ? (
        <Section padding="sm" {...(subjects.length ? { treatment: "band" as const } : {})}>
          <AskRow row={ask} />
        </Section>
      ) : null}
    </main>
  );
}

/**
 * A row of the book, headed as the app heads it: the title, which where the row has a whole set
 * (`href`) is the way to it with a chevron after it; at the trailing end, a round glass list glyph
 * that opens the same set as a list with its field taking the caret (`data-find`,
 * `lib/reader/find.ts`), and before it any control of the row's own (`control`: the suras' order). Then its shelf, and close under it any buttons beside it. The heading is
 * an anchor that lands clear of the bars.
 */
function BookRow({
  id,
  title,
  href,
  list,
  listHref,
  control,
  actions,
  children,
}: {
  id: string;
  title: string;
  /** The whole set, in its sheet; a row whose parts each lead to theirs has none. */
  href?: string;
  /** What the list glyph is called. */
  list?: string;
  /** The whole set as a list. */
  listHref?: string;
  /** A control before the list glyph: the suras' order. */
  control?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <VStack spacing="md">
        <HStack spacing="sm" className="justify-between">
          <Text as="h2" id={id} font="title" className="scroll-mt-bars">
            {href ? (
              <NavLink
                href={href}
                font="title"
                color="primary"
                className={cn("inline-flex items-baseline gap-xs rounded-control", focusRing)}
              >
                {title}
                {/* At the heading's own scale, as the app's section headings draw it. */}
                <ChevronGlyph color="secondary" className="heading-chevron" aria-hidden />
              </NavLink>
            ) : (
              title
            )}
          </Text>
          {(list && listHref) || control ? (
            <HStack spacing="sm">
              {control}
              {list && listHref ? (
                <GlyphLink href={listHref} variant="glass" aria-label={list} data-find="">
                  <ListGlyph aria-hidden />
                </GlyphLink>
              ) : null}
            </HStack>
          ) : null}
        </HStack>
        <VStack>
          {children}
          {actions ? <div className="flex flex-wrap gap-sm">{actions}</div> : null}
        </VStack>
      </VStack>
    </section>
  );
}

/** The chat's row: its heading, the composer, then a shelf of its tiles. */
function AskRow({ row }: { row: Row }) {
  return (
    <section aria-labelledby={row.id}>
      <VStack spacing="md">
        {/* A row's heading is an anchor: it lands clear of the bars above it. */}
        <Text as="h2" id={row.id} font="title" className="scroll-mt-bars">
          {row.title}
        </Text>
        {row.lead}
        <Shelf label={row.title}>
          {row.tiles.map((tile, i) => (
            <TileLink
              key={tile.key}
              seed={row.id}
              kind={row.pattern}
              tone={row.tones[i % row.tones.length] ?? "indigo"}
              intensity="fill"
              href={tile.href}
              {...(tile.compose ? { "data-compose": "" } : {})}
              {...(tile.key === "new-chat" ? { "data-new-chat": "" } : {})}
              className="aspect-tile flex-col justify-between"
            >
              <Text as="span" font="heading">
                {tile.title}
              </Text>
              {tile.sparkle ? (
                <Text as="span" font="numeral" className="self-end" aria-hidden>
                  <SparkleGlyph className="glyph-text" />
                </Text>
              ) : tile.glyph ? (
                <Text as="span" font="numeral" className="self-end" aria-hidden>
                  {tile.glyph}
                </Text>
              ) : null}
            </TileLink>
          ))}
        </Shelf>
      </VStack>
    </section>
  );
}
