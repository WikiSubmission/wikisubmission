import { site } from "@ws/site";
import {
  ArrowGlyph,
  BookGlyph,
  BookmarkGlyph,
  ButtonLink,
  ChevronGlyph,
  DocumentGlyph,
  GlyphLink,
  GridGlyph,
  Lede,
  NavLink,
  Rail,
  Section,
  Shelf,
  Text,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import { AskExamples, AskPrompt } from "../../components/ask-prompt";
import { DocumentShelf, drawSubjects, SubjectWall } from "../../components/book-shelves";
import { WorkCard } from "../../components/library/work-card";
import { FeaturedShelf } from "../../components/music/featured-shelf";
import { LanguagesButton } from "../../components/reader/languages-button";
import { RandomVerseButton } from "../../components/reader/random-verse";
import { ShownSuraShelf } from "../../components/reader/shown-sura-shelf";
import { SuraOrderButton } from "../../components/reader/sura-order";
import { QuranRecent } from "../../components/recent-row";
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
import {
  getAppendices,
  getChapters,
  getChatOpenings,
  getDocuments,
  getSuggestions,
} from "../../lib/quran";
import { getTopicsOrNone } from "../../lib/quran/topics";
import { bookmarksHref, DOCUMENTS, indexHref, plainState, topicsHref } from "../../lib/reader/href";
import { QuranHead } from "../quran/_explore/head";
import { HomeTopics } from "./home-topics";
import { RAIL } from "./pill-rail";
import { RecentlyRead } from "./recently-read";

/** Where a section sits in the page's alternation of the band and the page. */
interface Placed {
  treatment: "band" | "page";
}

/** A section's heading and its one line, as each of the home's sections opens. */
function Heading({
  id,
  title,
  lede,
  href,
}: {
  id: string;
  title: string;
  lede?: string;
  /** The section's own page, the title the way to it with a chevron, as the book's heading is. */
  href?: string;
}) {
  return (
    <VStack spacing="sm">
      <Text as="h2" id={id} font="hero" className="scroll-mt-hit-lg">
        {href ? (
          <NavLink
            href={href}
            font="hero"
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
      {lede ? <Lede>{lede}</Lede> : null}
    </VStack>
  );
}

/**
 * The Final Testament, as the app's Explore sets it: its name with a chevron, the way to the Quran's
 * front page, then chips that choose what the row holds, every sura a row with its painting, the
 * introduction and the appendices as cards of their words (`DocumentShelf`), as on the Quran front
 * page, or the subjects. Beneath the row, the languages it is read in, Bookmarks, a verse at random and
 * History; then, with `ask`, SubmissionAI folded in (`AskSection`); then the day's row
 * (`QuranHead`), shared with the Quran front page. Recent closes the section when History has entries.
 */
export async function BookSection({ treatment, ask = false }: Placed & { ask?: boolean }) {
  return (
    <Section padding="lg" treatment={treatment} reveal aria-labelledby="book-title">
      <BookShelves ask={ask} />
    </Section>
  );
}

/** The book section's heading, chips, rows, ways in, day's row and Recent, inside its band. */
async function BookShelves({ ask = false }: { ask?: boolean }) {
  const day = utcDay();
  const [chapters, appendices, documents, subjects, chosen] = await Promise.all([
    getChapters(),
    getAppendices(),
    getDocuments(),
    getTopicsOrNone(),
    getSuggestions(day),
  ]);
  const drawn = drawSubjects(subjects);
  const counts = chapters.map((c) => ({ number: c.number, verses: c.verses }));
  /**
   * A row with the ways in close beneath it, the languages, Bookmarks, a verse at random and
   * History, one row of pills that scrolls, as the app's Explore sets it.
   */
  const withActions = (row: ReactNode) => (
    <VStack spacing="sm">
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
    // The app's rhythm (`ExploreHome`): the chips close under the name, SubmissionAI a step under
    // the book's row, the day's row close under SubmissionAI, and Recent a step under that.
    <VStack spacing="lg">
      <VStack spacing="sm">
        <Text as="h2" id="book-title" font="hero" className="title-one-line scroll-mt-hit-lg">
          <NavLink
            href={indexHref(plainState)}
            font="hero"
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
              icon: <BookGlyph />,
              // In the order chosen at the Quran front's Chapters heading, the menu that
              // sets it at the chips' end while the suras show, as the app's Explore has it.
              row: withActions(<ShownSuraShelf chapters={chapters} />),
              control: <SuraOrderButton />,
            },
            {
              id: "appendices",
              label: DOCUMENTS.appendices,
              icon: <DocumentGlyph />,
              row: withActions(<DocumentShelf documents={documents} />),
            },
            ...(drawn.length
              ? [
                  {
                    // Every kind mixed in one wall, as the app's Explore sets it; every subject
                    // as cards is the grid glyph at the chips' end, where the suras' order sits.
                    id: "explore",
                    label: "Explore",
                    icon: <GridGlyph />,
                    row: withActions(<SubjectWall subjects={drawn} compact />),
                    control: (
                      <GlyphLink
                        href={topicsHref(plainState)}
                        variant="glass"
                        aria-label="Every subject"
                      >
                        <GridGlyph aria-hidden />
                      </GlyphLink>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </VStack>
      <VStack spacing="md">
        {ask ? <AskSection /> : null}
        <QuranHead
          day={day}
          suggestions={withFallback(chosen)}
          chapters={chapters}
          appendices={appendices}
        />
      </VStack>
      <QuranRecent />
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

/** Start with featured tracks, or the latest releases if none are featured. */
export async function MusicSection({ treatment }: Placed) {
  const list = await tracks().catch(() => []);
  if (!list.length) return null;
  const featured = list.filter((track) => track.featured);
  return (
    <Section
      padding="lg"
      treatment={treatment}
      backdrop="echo"
      place="section-head"
      reveal
      aria-labelledby="music-title"
    >
      <VStack spacing="md">
        <Heading id="music-title" title="Music" href={site.music} />
        <FeaturedShelf
          tracks={(featured.length ? featured : list).slice(0, 12)}
          label={featured.length ? "Featured" : "New"}
        />
      </VStack>
    </Section>
  );
}

/** The directory's most discussed subjects, in the same order as the full list. */
export async function TopicsSection({ treatment }: Placed) {
  const subjects = (await getTopicsOrNone()).map(({ slug, title }) => ({ slug, title }));
  if (!subjects.length) return null;
  return (
    <Section padding="lg" treatment={treatment} reveal aria-labelledby="topics-title">
      <HomeTopics topics={subjects}>
        <Heading id="topics-title" title="Topics" href={topicsHref(plainState)} />
      </HomeTopics>
    </Section>
  );
}

/**
 * The Library, as the app's Explore sets it: every shelf a row of its own under its name, the
 * name the way to the shelf, its works as cards of their words (`WorkCard`), the first shelf as
 * far under the section's line as each shelf stands under the one before: a section without series is its one shelf under the section's name (Books, International),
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
      padding="lg"
      treatment={treatment}
      backdrop="shelves"
      place="section-head"
      reveal
      aria-labelledby="library-title"
    >
      <VStack spacing="lg">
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
                font="title"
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
