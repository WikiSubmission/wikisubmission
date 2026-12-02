import { Feature, Text, TextLink, VStack } from "@ws/ui";
import type { Tenet } from "../content/beliefs";
import { plainState, verseHref } from "../lib/reader/href";

/** Where a belief's verse lives in the reader. */
const tenetHref = (t: Tenet) => verseHref(plainState, t.chapter, t.verse);

/**
 * One belief as a block of its own: its title, its sentence, what more is said of it, and its
 * verse, beside its picture. The picture is held smaller than its column (a cap, and three quarters
 * of the width on a phone), since the drawing is quiet and a large one overwhelms its words.
 */
function Belief({ tenet, picture }: { tenet: Tenet; picture: "leading" | "trailing" }) {
  const words = (
    <>
      <Text as="h3" font="title">
        {tenet.title}
      </Text>
      {[tenet.body, ...tenet.more].map((w) => (
        <Text key={w}>{w}</Text>
      ))}
      <TextLink href={tenetHref(tenet)} font="label-sm" className="self-start">
        {tenet.chapter}:{tenet.verse}
      </TextLink>
    </>
  );
  const { graphic } = tenet;
  if (!graphic)
    return (
      <div className="grid gap-lg md:grid-cols-2 md:gap-xl">
        <VStack className={picture === "leading" ? "md:col-start-2" : ""}>{words}</VStack>
      </div>
    );
  return (
    <Feature
      picture={picture}
      figure={
        <VStack width="status" className="mx-auto w-3/4 md:w-full">
          {/* biome-ignore lint/performance/noImgElement: a stored graphic from the artwork bucket, at its own proportions */}
          <img
            src={graphic.src}
            alt=""
            width={graphic.width}
            height={graphic.height}
            loading="lazy"
            decoding="async"
            // An ink graphic is black lines on nothing: a dark page turns it to white lines.
            className="h-auto w-full dark:invert"
          />
        </VStack>
      }
    >
      {words}
    </Feature>
  );
}

/**
 * What the site believes, each belief a block of its own: the heading above, not beside, so
 * nothing is squeezed on a narrow screen, and an anchor to it clears the navbar. A belief's title
 * is `title`; the section's header is `hero`, which steps down to `title` on a phone, so there the
 * two match until a font steps down with it (docs/Features/landing-page.md). The beliefs stay in
 * the order they are given. On a desktop pictures alternate sides, the first at the
 * trailing side so its figure reaches toward the words; on a phone each picture comes first with
 * its words beneath. A belief without a picture yet keeps its place in the order and the rhythm,
 * its words in the column its picture would leave them, so the picture slots in when it is made.
 */
export function Beliefs({ tenets }: { tenets: readonly Tenet[] }) {
  return (
    <VStack spacing="lg">
      <Text as="h2" id="beliefs-title" font="hero" className="scroll-mt-hit-lg">
        What we believe
      </Text>
      {tenets.map((t, i) => (
        <Belief key={t.id} tenet={t} picture={i % 2 === 0 ? "trailing" : "leading"} />
      ))}
    </VStack>
  );
}
