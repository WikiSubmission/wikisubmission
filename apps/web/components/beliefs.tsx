import { Card, Disclosure, Grid, HStack, Lede, NavLink, Pill, Text, VStack } from "@ws/ui";
import type { Tenet } from "../content/beliefs";
import { plainState, verseHref } from "../lib/reader/href";

function Belief({ tenet }: { tenet: Tenet }) {
  const { title, body, more, graphic, chapter, verse } = tenet;
  return (
    <Card padding="md" className="flex flex-col gap-sm md:gap-md md:p-lg md:pb-md">
      {/* The title the card's whole width, so it breaks evenly; the drawing beside the summary,
          whose lines bear a narrower measure. Beside the title, it broke a title into three. */}
      <Text as="h3" font="title" className="text-balance">
        {title}
      </Text>
      <HStack spacing="md" className="items-start justify-between">
        <Lede width="reading" className="min-w-0 flex-1">
          {body}
        </Lede>
        {graphic ? (
          // biome-ignore lint/performance/noImgElement: a stored ink drawing from the artwork bucket
          <img
            src={graphic.src}
            alt=""
            width={graphic.width}
            height={graphic.height}
            loading="lazy"
            decoding="async"
            className="h-auto w-1/4 shrink-0 dark:invert"
          />
        ) : null}
      </HStack>
      <Disclosure
        className="mt-auto border-t border-hairline-1 pt-xs"
        summary={
          <>
            <Pill aria-hidden className="tabular-nums">
              ±{chapter}:{verse}
            </Pill>
            <span className="sr-only">
              Footnote for {title}, chapter {chapter}, verse {verse}
            </span>
          </>
        }
      >
        <VStack spacing="sm">
          {more.map((paragraph) => (
            <Text key={paragraph}>{paragraph}</Text>
          ))}
          <NavLink
            href={verseHref(plainState, chapter, verse)}
            font="label-sm"
            color="accent"
            className="w-fit"
          >
            Read verse {chapter}:{verse}
          </NavLink>
        </VStack>
      </Disclosure>
    </Card>
  );
}

export function Beliefs({ tenets }: { tenets: readonly Tenet[] }) {
  return (
    <VStack spacing="md">
      <Text as="h2" id="beliefs-title" font="hero" className="scroll-mt-hit-lg">
        What we believe
      </Text>
      <Grid cols={2} spacing="lg" className="has-open:items-start">
        {tenets.map((tenet) => (
          <Belief key={tenet.id} tenet={tenet} />
        ))}
      </Grid>
    </VStack>
  );
}
