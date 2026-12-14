import { Card, Disclosure, Grid, HStack, NavLink, Pill, Text, VStack } from "@ws/ui";
import type { Tenet } from "../content/beliefs";
import { plainState, verseHref } from "../lib/reader/href";

function Belief({ tenet }: { tenet: Tenet }) {
  const { title, body, more, graphic, chapter, verse } = tenet;
  return (
    <Card padding="lg" className="flex flex-col gap-md pb-md md:gap-lg md:p-xl md:pb-lg">
      <HStack spacing="sm" className="justify-between">
        <Text as="h3" font="title" className="min-w-0 text-balance">
          {title}
        </Text>
        {graphic ? (
          // biome-ignore lint/performance/noImgElement: a stored ink drawing from the artwork bucket
          <img
            src={graphic.src}
            alt=""
            width={graphic.width}
            height={graphic.height}
            loading="lazy"
            decoding="async"
            className="h-auto w-1/4 shrink-0 lg:w-1/3 dark:invert"
          />
        ) : null}
      </HStack>
      <Text font="lead">{body}</Text>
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
