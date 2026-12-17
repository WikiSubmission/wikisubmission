import type { LibraryTile } from "@ws/db";
import { CardLink, cn, focusRing, LinkElement, Text, TileLink } from "@ws/ui";
import {
  creditInitials,
  issueParts,
  libraryCredit,
  libraryDate,
  libraryFormat,
  librarySectionTone,
  type WorkLook,
} from "../../lib/library/labels";

/** The way to a work's page. */
const hrefOf = (work: LibraryTile) => `/library/work/${work.slug}`;

/**
 * A work on a shelf, drawn by the shelf's look (`shelfLook`): scripture's poster, a recording's
 * picture, an issue's masthead and issue, or a card of the words of anything else. Every card is
 * one link to the work's page, and none carries a glyph or a label for its kind: what it is
 * shows in its shape and its words.
 */
export function WorkCard({
  work,
  look,
  shelfTitle,
}: {
  work: LibraryTile;
  look: WorkLook;
  shelfTitle?: string;
}) {
  switch (look) {
    case "poster":
      return <WorkTile work={work} />;
    case "video":
      return <VideoCard work={work} />;
    case "issue":
      return <IssueCard work={work} shelfTitle={shelfTitle} />;
    default:
      return <StoryCard work={work} shelfTitle={shelfTitle} />;
  }
}

/**
 * A work's title as a card sets it, in the card's own ink, whole: a part after a colon or a
 * question mark is no longer held a step quieter. The words never change under the
 * pointer (`Text`, not `CardTitle`): a Library card's hover is on its ground, a tile's sheen
 * reaching a little further, a card's edge a step darker.
 */
function WorkTitle({
  title,
  font,
  color,
  className,
}: {
  title: string;
  font: "heading" | "label";
  color: "on-tile" | "primary";
  className: string;
}) {
  return (
    <Text as="span" font={font} color={color} className={cn("relative hyphens-none", className)}>
      {title}
    </Text>
  );
}

/**
 * Scripture as a poster on its section's tone with the drifting pixels behind its words
 * (`TileLink` with `field`): its title at the top leading corner with room for three lines, the
 * rest after a colon or a question mark held back (`WorkTitle`), what it is beneath it in three
 * lines, and who wrote it at the bottom trailing corner.
 */
function WorkTile({ work }: { work: LibraryTile }) {
  return (
    <TileLink
      href={hrefOf(work)}
      seed={`library-${work.id}`}
      tone={librarySectionTone(work.section_slug)}
      intensity="fill"
      plain
      field
      className="flex aspect-cover h-full flex-col justify-between gap-sm"
    >
      <span className="relative flex flex-col gap-sm">
        <WorkTitle
          title={work.title ?? ""}
          font="heading"
          color="on-tile"
          className="line-clamp-3 text-balance"
        />
        {work.description ? (
          <Text as="span" font="body" color="on-tile" className="line-clamp-3 opacity-85">
            {work.description}
          </Text>
        ) : null}
      </span>
      <Text
        as="span"
        font="subhead"
        color="on-tile"
        className="relative line-clamp-1 self-end text-right opacity-85"
      >
        {libraryCredit(work)}
      </Text>
    </TileLink>
  );
}

/**
 * A recording as its picture, as a row of episodes stands: the video's thumbnail at 16:9 (its
 * 4:3 frame cropped to the picture), then its title in up to three lines, what it is about in
 * three, and at the card's foot, level across the row, its date, or who speaks where it has none.
 * A recording's title seldom wraps, so it keeps no second line's room: the row's foot lines up.
 */
function VideoCard({ work }: { work: LibraryTile }) {
  const meta = libraryDate(work.published_on, work.format) || libraryCredit(work);
  return (
    <LinkElement
      href={hrefOf(work)}
      className={cn("group swell flex flex-col gap-sm rounded-card", focusRing)}
    >
      <span
        aria-hidden
        className="artwork-edge relative aspect-video overflow-hidden rounded-card bg-fill"
      >
        {work.cover ? (
          // biome-ignore lint/performance/noImgElement: a thumbnail on YouTube's host, which next/image is not set up for; decoration, loaded lazily
          <img
            src={work.cover}
            alt=""
            loading="lazy"
            decoding="async"
            className="geometry-image geometry-image-letterboxed"
          />
        ) : null}
      </span>
      <span className="flex flex-1 flex-col gap-xs">
        <WorkTitle title={work.title ?? ""} font="label" color="primary" className="line-clamp-3" />
        {work.description ? (
          <Text as="span" font="subhead" color="secondary" className="line-clamp-3">
            {work.description}
          </Text>
        ) : null}
        <Text as="span" font="subhead" color="tertiary" className="mt-auto line-clamp-1">
          {meta}
        </Text>
      </span>
    </LinkElement>
  );
}

/**
 * A book, a post, a paper or a talk as an issue stands (`IssueCard`), the words on the card
 * rather than on a tone: what it is small at the top (Book, Article; a document says the shelf
 * it is filed under, Research), its title in up to three lines, what it is about in four right
 * beneath it, and at the card's foot, level across the row, an article's date or a book's author.
 */
function StoryCard({ work, shelfTitle }: { work: LibraryTile; shelfTitle?: string | undefined }) {
  const book = work.format === "book";
  const from =
    book || work.format === "article"
      ? libraryFormat(work.format)
      : shelfTitle || libraryCredit(work);
  // A book's foot is who wrote it, since its kind stands at the top; an article's, its date.
  const date = book ? libraryCredit(work) : libraryDate(work.published_on, work.format);
  return (
    <CardLink href={hrefOf(work)} className="flex flex-col gap-sm">
      <span className="flex flex-col gap-xs">
        {from ? (
          <Text as="span" font="caption" color="tertiary" className="line-clamp-1">
            {from}
          </Text>
        ) : null}
        <WorkTitle
          title={work.title ?? ""}
          font="heading"
          color="primary"
          className="line-clamp-3"
        />
      </span>
      {work.description ? (
        <Text as="span" font="subhead" color="secondary" className="line-clamp-4">
          {work.description}
        </Text>
      ) : null}
      {date ? (
        <Text as="span" font="subhead" color="tertiary" className="mt-auto line-clamp-1">
          {date}
        </Text>
      ) : null}
    </CardLink>
  );
}

/**
 * An issue of a newsletter: its masthead small over its issue as the title ("Submitters
 * Perspective" over "March 1990"), then the articles it lists, each a line, where the Library
 * knows them, else what the issue is about; and beneath, close, who published it as initials
 * where that says more than the shelf or the masthead already does ("ICS"), at the card's foot.
 */
function IssueCard({ work, shelfTitle }: { work: LibraryTile; shelfTitle?: string | undefined }) {
  const { masthead, issue } = issueParts(work.title ?? "");
  const credit = libraryCredit(work);
  const byline = credit === shelfTitle || credit === masthead ? "" : creditInitials(credit);
  // The home page keeps the Library's rows for a day (`libraryFront`), so a row kept before the
  // articles were read with it has none.
  const contents = work.contents ?? [];
  return (
    <CardLink href={hrefOf(work)} className="flex flex-col gap-sm">
      <span className="flex flex-col gap-xs">
        {masthead ? (
          <Text as="span" font="caption" color="tertiary" className="line-clamp-1">
            {masthead}
          </Text>
        ) : null}
        <Text as="span" font="heading" color="primary" className="line-clamp-2 hyphens-none">
          {issue}
        </Text>
      </span>
      {contents.length ? (
        <span className="flex flex-col gap-xs">
          {contents.map((title) => (
            <Text key={title} as="span" font="subhead" color="secondary" className="line-clamp-1">
              {title}
            </Text>
          ))}
        </span>
      ) : work.description ? (
        <Text as="span" font="subhead" color="secondary" className="line-clamp-2">
          {work.description}
        </Text>
      ) : null}
      {byline ? (
        <Text as="span" font="subhead" color="tertiary" className="mt-auto line-clamp-1">
          {byline}
        </Text>
      ) : null}
    </CardLink>
  );
}
