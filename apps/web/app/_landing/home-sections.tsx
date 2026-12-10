import { site } from "@ws/site";
import {
  ArrowGlyph,
  BACKDROP_HOST,
  Backdrop,
  type BackdropKind,
  BookmarkGlyph,
  ButtonLink,
  CardLink,
  CardTitle,
  ChevronGlyph,
  cn,
  HStack,
  NavLink,
  Rail,
  Section,
  Shelf,
  Text,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import { AskExamples, AskPrompt } from "../../components/ask-prompt";
import { DocumentShelf, SubjectWall, subjectKinds } from "../../components/book-shelves";
import { WorkCard } from "../../components/library/work-card";
import { LanguagesButton } from "../../components/reader/languages-button";
import { RandomVerseButton } from "../../components/reader/random-verse";
import { ShownSuraShelf } from "../../components/reader/shown-sura-shelf";
import { SuraOrderButton } from "../../components/reader/sura-order";
import { ShelfChoice } from "../../components/shelf-choice";
import { ShelfName } from "../../components/shelf-name";
import { BOOKMARKS } from "../../content/bookmarks";
import { withFallback } from "../../content/fallback-suggestions";
import { LIBRARY_LEDE } from "../../content/library";
import { BOOK_SHORT } from "../../content/quran";
import { utcDay } from "../../lib/daily/days";
import { libraryFront } from "../../lib/library/front";
import { SHELF_SIZE, shelfLook } from "../../lib/library/labels";
import { tracks } from "../../lib/music/catalog";
import { getAppendices, getChapters, getChatOpenings, getSuggestions } from "../../lib/quran";
import { getTopicsOrNone } from "../../lib/quran/topics";
import {
  bookmarksHref,
  DOCUMENTS,
  indexHref,
  plainState,
  topicsHref,
  withView,
} from "../../lib/reader/href";
import { QuranHead } from "../quran/_explore/head";
import { MusicChoice } from "./music-choice";
import { RAIL } from "./pill-rail";
import { RecentlyRead } from "./recently-read";

/** Where a section sits in the page's alternation of the band and the page. */
interface Placed {
  treatment: "band" | "page";
}

/**
 * A section heading's size: the hero on the home page, where it heads a band of its own; the
 * title on a page of its own (Scripture, Media), under that page's hero title.
 */
type HeadingFont = "hero" | "title";

/** The book's short name inside a sentence: "Open the Final Testament". */
const BOOK_LOWER = BOOK_SHORT.replace(/^The /, "the ");

/**
 * The way on to a section's own front, closing it on a group's page (Scripture, Media), where the
 * section stands for its whole: one card across the column on its room's animated backdrop
 * (`canopy` for the Quran, `echo` for Music), "Open" and the section's name at the title's size,
 * and the arrow at its trailing end. No line beneath: the name says it.
 */
function Onward({
  href,
  title,
  backdrop,
}: {
  href: string;
  title: string;
  backdrop: BackdropKind;
}) {
  return (
    <CardLink href={href} className={cn(BACKDROP_HOST, "p-lg")}>
      <Backdrop kind={backdrop} place="band" />
      <HStack spacing="md" className="relative justify-between">
        <CardTitle font="title">Open {title}</CardTitle>
        <ArrowGlyph color="secondary" className="size-icon-lg shrink-0" aria-hidden />
      </HStack>
    </CardLink>
  );
}

/** A section's heading and its one line, as each of the home's sections opens. */
function Heading({
  id,
  title,
  lede,
  href,
  font = "hero",
}: {
  id: string;
  title: string;
  lede: string;
  /** The section's own page, the title the way to it with a chevron, as the book's heading is. */
  href?: string;
  font?: HeadingFont;
}) {
  return (
    <VStack spacing="xs">
      <Text as="h2" id={id} font={font}>
        {href ? (
          <NavLink
            href={href}
            font={font}
            color="primary"
            className="inline-flex items-baseline gap-xs rounded-control"
          >
            {title}
            <ChevronGlyph color="tertiary" className="heading-chevron" aria-hidden />
          </NavLink>
        ) : (
          title
        )}
      </Text>
      <Text font="lead" width="status">
        {lede}
      </Text>
    </VStack>
  );
}

/**
 * The Final Testament, as the app's Explore sets it: its name with a chevron, the way to the Quran's
 * front page, then chips that choose what the row holds, every sura or the introduction and the
 * appendices, each a poster as the front page draws them (on its tile until its painting is made),
 * or the subjects. Beneath the row, the languages it is read in, Bookmarks and a verse at random,
 * then what was read lately; then, with `ask`, SubmissionAI folded in (`AskSection`), as
 * the app's Explore closes the book's section on it.
 */
export async function BookSection({ treatment, ask = false }: Placed & { ask?: boolean }) {
  return (
    <Section treatment={treatment} reveal aria-labelledby="book-title">
      <BookShelves ask={ask} today />
    </Section>
  );
}

/**
 * The book's heading, chips and rows and the ways in beneath them, without a band of their own:
 * the home page's book section, and Scripture's page, where the Quran stands under the page's
 * title with its heading at the title's size.
 */
export async function BookShelves({
  ask = false,
  font = "hero",
  onward = false,
  today = false,
}: {
  ask?: boolean;
  font?: HeadingFont;
  /** Close on the way to the Quran's front (`Onward`). */
  onward?: boolean;
  /**
   * Close on the day's row, compact (`QuranHead`): the Daily reading, the day's verse and where
   * the reader is, under SubmissionAI as the app's Explore closes the section on its `TodayRow`.
   */
  today?: boolean;
}) {
  const day = utcDay();
  const [chapters, appendices, subjects, chosen] = await Promise.all([
    getChapters(),
    getAppendices(),
    getTopicsOrNone(),
    today ? getSuggestions(day) : null,
  ]);
  const kinds = subjectKinds(subjects);
  const counts = chapters.map((c) => ({ number: c.number, verses: c.verses }));
  /**
   * A row with the ways in beneath it, the languages, Bookmarks, a verse at random and History, one row of pills
   * that scrolls, as the app's Explore sets it.
   */
  const withActions = (row: ReactNode) => (
    <VStack spacing="md">
      {row}
      <Rail className={RAIL} aria-label="Ways in">
        <LanguagesButton />
        <ButtonLink variant="glass" href={bookmarksHref(plainState)} className="shrink-0">
          <BookmarkGlyph aria-hidden />
          {BOOKMARKS}
        </ButtonLink>
        <RandomVerseButton title={DOCUMENTS.random} chapters={counts} />
        <RecentlyRead />
      </Rail>
    </VStack>
  );
  return (
    <VStack spacing="lg">
      {/* The chips belong to the heading, so they sit close under it. */}
      <VStack spacing="sm">
        <Text as="h2" id="book-title" font={font}>
          <NavLink
            href={indexHref(plainState)}
            font={font}
            color="primary"
            className="inline-flex items-baseline gap-xs rounded-control"
          >
            {BOOK_SHORT}
            {/* At the heading's own scale, as the app's section headings draw it. */}
            <ChevronGlyph color="tertiary" className="heading-chevron" aria-hidden />
          </NavLink>
        </Text>
        <ShelfChoice
          label={BOOK_SHORT}
          shelves={[
            {
              id: "chapters",
              label: "Chapters",
              // In the order chosen at the Quran front's Chapters heading, the menu that
              // sets it at the chips' end while the suras show, as the app's Explore has it.
              row: withActions(<ShownSuraShelf chapters={chapters} />),
              control: <SuraOrderButton />,
            },
            {
              id: "appendices",
              label: DOCUMENTS.appendices,
              row: withActions(<DocumentShelf appendices={appendices} />),
            },
            ...(kinds.length
              ? [
                  {
                    // Every kind mixed in one wall, as the app's Explore sets it, under View
                    // all, a shelf's name with its chevron, the way to every subject as cards.
                    id: "explore",
                    label: "Explore",
                    row: withActions(
                      <VStack as="section" spacing="sm" aria-labelledby="subjects-all">
                        <ShelfName
                          id="subjects-all"
                          href={withView(topicsHref(plainState), "grid")}
                          title="View all"
                          font="heading"
                        />
                        <SubjectWall kinds={kinds} />
                      </VStack>,
                    ),
                  },
                ]
              : []),
          ]}
        />
      </VStack>
      {ask ? <AskSection /> : null}
      {chosen ? (
        <QuranHead
          day={day}
          suggestions={withFallback(chosen)}
          chapters={chapters}
          appendices={appendices}
          compact
        />
      ) : null}
      {onward ? <Onward href={indexHref(plainState)} title={BOOK_LOWER} backdrop="canopy" /> : null}
    </VStack>
  );
}

/**
 * SubmissionAI within the book's section, as the app's Explore folds it in: the composer that
 * raises the chat over the home page, which says what it is with no heading over it, then the
 * day's questions to begin with. The chats themselves stand in Recent (`RecentRow`).
 */
async function AskSection() {
  const questions = await getChatOpenings();
  return (
    // The questions to begin with a small step under the field, so the two read as one.
    <VStack spacing="xs">
      <VStack width="reading">
        <AskPrompt />
      </VStack>
      <AskExamples questions={questions} />
    </VStack>
  );
}

/**
 * Music: its name with a chevron, the way to the rest, as the Library's is; then a row of artwork,
 * each a press that plays it here, chosen with chips (Featured, New, Favorites, each where it holds
 * a track).
 * Nothing published, no section.
 */
export async function MusicSection({ treatment }: Placed) {
  const list = await tracks().catch(() => []);
  if (!list.length) return null;
  return (
    <Section
      treatment={treatment}
      backdrop="echo"
      place="section-head"
      reveal
      aria-labelledby="music-title"
    >
      <MusicShelf tracks={list} />
    </Section>
  );
}

/**
 * Music's heading and its row of artwork without a band of their own: the home page's music
 * section, and Media's page, under the page's title with its heading at the title's size.
 */
export function MusicShelf({
  tracks: list,
  font = "hero",
  onward = false,
}: {
  tracks: Awaited<ReturnType<typeof tracks>>;
  font?: HeadingFont;
  /** Close on the way to Music's front (`Onward`). */
  onward?: boolean;
}) {
  return (
    <VStack spacing="lg">
      <Heading
        id="music-title"
        title="Music"
        lede="Tracks from the community, free to hear."
        href={site.music}
        font={font}
      />
      <MusicChoice tracks={list} />
      {onward ? <Onward href={site.music} title="Music" backdrop="echo" /> : null}
    </VStack>
  );
}

/**
 * The Library, as the app's Explore sets it: every shelf a row of its own under its name, the
 * name the way to the shelf, its works as cards of their words (`WorkCard`), one gap between every
 * row: a section without series is its one shelf under the section's name (Books, International),
 * a section with series a row a series under the series' name (Research, Sermons). Then Open the
 * Library. Scripture is left out, as the app's Explore leaves it: the Final Testament leads the
 * page already.
 */
export async function LibrarySection({ treatment }: Placed) {
  const sections = (await libraryFront().catch(() => [])).filter(
    ({ section }) => section.slug !== "scripture",
  );
  if (!sections.length) return null;
  const shelves = sections.flatMap(({ section, rows }) =>
    rows.map(({ shelf, works }) => ({
      shelf,
      works,
      href: section.series.length
        ? `/library/${section.slug}/${shelf.slug}`
        : `/library/${section.slug}`,
    })),
  );
  return (
    <Section
      treatment={treatment}
      backdrop="shelves"
      place="section-head"
      reveal
      aria-labelledby="library-title"
    >
      <VStack spacing="xl">
        <Heading id="library-title" title="Library" lede={LIBRARY_LEDE} href={site.library} />
        <VStack spacing="lg">
          {shelves.map(({ shelf, works, href }) => (
            <VStack
              as="section"
              key={shelf.id}
              spacing="md"
              aria-labelledby={`home-library-${shelf.id}`}
            >
              <ShelfName
                id={`home-library-${shelf.id}`}
                href={href}
                title={shelf.title}
                font="heading"
                level="h3"
              />
              <Shelf label={shelf.title} size={SHELF_SIZE[shelfLook(works)]}>
                {works.map((work) => (
                  <WorkCard
                    key={work.id}
                    work={work}
                    look={shelfLook(works)}
                    shelfTitle={shelf.title}
                  />
                ))}
              </Shelf>
            </VStack>
          ))}
        </VStack>
        <div>
          <ButtonLink href="/library" variant="glass" size="large">
            Open the Library
            <ArrowGlyph />
          </ButtonLink>
        </div>
      </VStack>
    </Section>
  );
}
