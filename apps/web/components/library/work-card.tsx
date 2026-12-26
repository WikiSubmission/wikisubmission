"use client";

import type { LibraryTile } from "@ws/db";
import {
  CardLink,
  ChipLink,
  cn,
  focusRing,
  LinkElement,
  Popover,
  Rail,
  Text,
  TileLink,
  useGlance,
  VStack,
} from "@ws/ui";
import { type ReactNode, useId } from "react";
import { librarySectionTone, type WorkLook, workMore, workWords } from "../../lib/library/labels";
import { plainState, topicHref } from "../../lib/reader/href";

/** The way to a work's page. */
const hrefOf = (work: LibraryTile) => `/library/work/${work.slug}`;

/**
 * A work on a shelf, drawn by the shelf's look (`shelfLook`): scripture's poster, a recording's
 * picture, or a card of the words of anything else. Every look says the same two things, the
 * title and one line at its foot, which the shelf chooses on the dashboard (`workWords`), and
 * leaves the rest, the work's kind, its date, what it is
 * about and the articles an issue lists, to a glance beside the card (`workMore`, shown as
 * `useGlance` shows one: a pointer at rest or the keyboard's focus, never a touch, which opens
 * the work). Every card is one link to the work's page, and none carries a glyph or a label for
 * its kind: what it is shows in its shape and its words. What it is about stands at the card's foot,
 * its topics on one line that scrolls sideways, each the way to its page and outside the card's link
 * (`foot`), so a row's cards stand one height whether a work has topics or none. A recording's card
 * has no ground, so there they close its words.
 */
export function WorkCard({ work, look }: { work: LibraryTile; look: WorkLook }) {
  const { anchor, open, on } = useGlance<HTMLAnchorElement>();
  const id = useId();
  const { facts, about, contents } = workMore(work);
  const more = facts.length > 0 || about.length > 0 || contents.length > 0;
  const link = {
    ref: anchor,
    href: hrefOf(work),
    "aria-describedby": more && open ? id : undefined,
    ...on,
  };
  // The home page keeps the Library's rows for a day (`libraryFront`), so a row kept before the
  // topics were read with it has none.
  const topics = work.topics?.length ? (
    <Rail className="gap-xs" role="group" aria-label={`Topics of ${work.title ?? "this work"}`}>
      {work.topics.map((t) => (
        <ChipLink
          key={t.slug}
          size="small"
          variant={look === "poster" ? "glass" : "bordered"}
          href={topicHref(plainState, t.slug)}
        >
          {t.title}
        </ChipLink>
      ))}
    </Rail>
  ) : null;
  return (
    <>
      {look === "poster" ? (
        <WorkTile work={work} link={link} topics={topics} />
      ) : look === "video" ? (
        <div className="grid min-w-0 grid-rows-[1fr_auto]">
          <VideoCard work={work} link={link} />
          {topics}
        </div>
      ) : (
        <CardLink {...link} foot={topics} className="flex min-w-0 flex-col">
          <WorkWords work={work} font="heading" />
        </CardLink>
      )}
      {more ? (
        <Popover anchor={anchor} open={open} id={id} role="tooltip" className="glance">
          <VStack padding="sm" spacing="xs" width="status" className="whitespace-normal">
            {facts.length ? (
              <Text font="caption" color="tertiary">
                {facts.join(" · ")}
              </Text>
            ) : null}
            {about ? (
              <Text font="subhead" color="primary" className="line-clamp-6">
                {about}
              </Text>
            ) : null}
            {contents.map((title) => (
              <Text key={title} font="subhead" color="secondary" className="line-clamp-1">
                {title}
              </Text>
            ))}
          </VStack>
        </Popover>
      ) : null}
    </>
  );
}

/** What a card's link takes from `WorkCard`: where it goes, and what shows its glance. */
type WorkLink = ReturnType<typeof useGlance<HTMLAnchorElement>>["on"] & {
  ref: ReturnType<typeof useGlance<HTMLAnchorElement>>["anchor"];
  href: string;
  "aria-describedby": string | undefined;
};

/**
 * A card's words: its title in the card's own ink, whole, in up to three lines, then its line
 * quiet at the card's foot, level across a row whose titles run to different lengths; a shelf
 * set to the title alone has no line. The words never change under the pointer (`Text`, not
 * `CardTitle`): a Library card's hover is on its ground, a card's edge a step darker.
 */
function WorkWords({ work, font }: { work: LibraryTile; font: "heading" | "label" }) {
  const { line, title } = workWords(work);
  return (
    <span className="flex flex-1 flex-col gap-xs">
      <Text as="span" font={font} color="primary" className="line-clamp-3 hyphens-none">
        {title}
      </Text>
      {line ? (
        <Text as="span" font="subhead" color="tertiary" className="mt-auto line-clamp-1">
          {line}
        </Text>
      ) : null}
    </span>
  );
}

/**
 * Scripture as a poster on its section's tone with the drifting pixels behind its words
 * (`TileLink` with `field`): its title at the top leading corner with room for three lines, and
 * its line at the bottom trailing corner, over its topics where it has any.
 */
function WorkTile({
  work,
  link,
  topics,
}: {
  work: LibraryTile;
  link: WorkLink;
  topics: ReactNode;
}) {
  const { line, title } = workWords(work);
  return (
    <TileLink
      {...link}
      seed={`library-${work.id}`}
      tone={librarySectionTone(work.section_slug)}
      intensity="fill"
      plain
      field
      foot={topics}
      className="aspect-cover h-full"
    >
      <span className="relative flex min-w-0 flex-1 flex-col justify-between gap-sm">
        <Text
          as="span"
          font="heading"
          color="on-tile"
          className="line-clamp-3 text-balance hyphens-none"
        >
          {title}
        </Text>
        {line ? (
          <Text
            as="span"
            font="subhead"
            color="on-tile"
            className="line-clamp-1 self-end text-right opacity-85"
          >
            {line}
          </Text>
        ) : null}
      </span>
    </TileLink>
  );
}

/**
 * A recording as its picture, as a row of episodes stands: the video's thumbnail at 16:9 (its
 * 4:3 frame cropped to the picture), then its title and, beneath, its line.
 */
function VideoCard({ work, link }: { work: LibraryTile; link: WorkLink }) {
  return (
    <LinkElement
      {...link}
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
      <WorkWords work={work} font="label" />
    </LinkElement>
  );
}
