import { site } from "@ws/site";
import {
  ArrowGlyph,
  Artwork,
  ButtonLink,
  ChevronGlyph,
  cn,
  focusRing,
  Lede,
  LinkElement,
  NavLink,
  Section,
  Shelf,
  Text,
  VStack,
} from "@ws/ui";
import { BookShelves } from "../../components/book-section";
import { WorkCard } from "../../components/library/work-card";
import { FeaturedShelf } from "../../components/music/featured-shelf";
import { ShelfName } from "../../components/shelf-name";
import { GLYPHS, STUDIO_GLYPHS } from "../../components/studio/shelf-glyphs";
import { LIBRARY_LEDE } from "../../content/library";
import { BOOK_SHORT } from "../../content/quran";
import { libraryFront } from "../../lib/library/front";
import { SHELF_SIZE, shelfLook } from "../../lib/library/labels";
import { tracks } from "../../lib/music/catalog";
import { getChapters, getDocuments } from "../../lib/quran";
import { getTopicsOrNone } from "../../lib/quran/topics";
import { indexHref, plainState, topicsHref } from "../../lib/reader/href";
import { HomeTopics } from "./home-topics";
import "./studio-banner.css";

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
            <ChevronGlyph color="secondary" className="heading-chevron" aria-hidden />
          </NavLink>
        ) : (
          title
        )}
      </Text>
      {lede ? <Lede>{lede}</Lede> : null}
    </VStack>
  );
}

export async function BookSection({ treatment }: Placed) {
  const [chapters, documents] = await Promise.all([getChapters(), getDocuments()]);
  return (
    <Section padding="lg" treatment={treatment} reveal aria-labelledby="book-title">
      <BookShelves
        chapters={chapters}
        documents={documents}
        heading={
          <Text as="h2" id="book-title" font="hero" className="title-one-line scroll-mt-hit-lg">
            <NavLink
              href={indexHref(plainState)}
              font="hero"
              color="primary"
              className="inline! rounded-control"
            >
              {BOOK_SHORT}
              {"\u2060"}
              <ChevronGlyph
                color="secondary"
                className="heading-chevron ms-xs inline align-baseline"
                aria-hidden
              />
            </NavLink>
          </Text>
        }
      />
    </Section>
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

/** The pictures share one link. A clip contributes its still so hovering never plays several at once. */
export function StudioSection({ treatment, pictures }: Placed & { pictures: string[] }) {
  return (
    <Section padding="lg" treatment={treatment} reveal aria-labelledby="studio-title">
      <LinkElement
        href={site.studio}
        className={cn(
          "studio-banner on-tile swell relative isolate grid place-items-center overflow-hidden rounded-card",
          focusRing,
        )}
      >
        <span className="studio-panels" aria-hidden>
          {pictures.map((src) => (
            <span key={src}>
              <Artwork
                src={src}
                seed={src}
                size="fill"
                glyph={false}
                className="size-full rounded-none"
              />
            </span>
          ))}
        </span>
        <span aria-hidden className="studio-tools absolute inset-0">
          {STUDIO_GLYPHS.map((medium) => {
            const Glyph = GLYPHS[medium];
            return <Glyph key={medium} className="absolute size-icon-lg md:size-xl" />;
          })}
        </span>
        <h2 id="studio-title" className="relative flex flex-col items-center">
          <Text as="span" font="body" weight="medium" className="tracking-wider">
            {site.name}
          </Text>
          <Text as="span" font="display">
            Studio
          </Text>
        </h2>
      </LinkElement>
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
                  <WorkCard key={work.id} work={work} look={shelfLook(works)} />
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
