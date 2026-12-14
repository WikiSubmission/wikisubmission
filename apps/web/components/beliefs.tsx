import { Card, ChevronGlyph, Disclosure, Grid, HStack, NavLink, Text, VStack } from "@ws/ui";
import type { Tenet } from "../content/beliefs";
import { plainState, verseHref } from "../lib/reader/href";

function Belief({ tenet }: { tenet: Tenet }) {
  const { title, body, more, graphic, chapter, verse } = tenet;
  return (
    <Card padding="lg" className="flex flex-col gap-md">
      <HStack className="justify-between">
        <NavLink href={verseHref(plainState, chapter, verse)} font="title" className="gap-xs">
          {chapter}:{verse}
          <ChevronGlyph aria-hidden className="heading-chevron" />
        </NavLink>
        {graphic ? (
          // biome-ignore lint/performance/noImgElement: a stored ink drawing from the artwork bucket
          <img
            src={graphic.src}
            alt=""
            width={graphic.width}
            height={graphic.height}
            loading="lazy"
            decoding="async"
            className="h-auto w-1/3 shrink-0 dark:invert"
          />
        ) : null}
      </HStack>
      <VStack spacing="sm">
        <Text as="h3" font="title">
          {title}
        </Text>
        <Text>{body}</Text>
      </VStack>
      <Disclosure
        className="mt-auto border-hairline-1 border-t"
        summary={
          <Text as="span" font="label-sm">
            <span className="group-open:hidden">Read more</span>
            <span className="hidden group-open:inline">Show less</span>
            <span className="sr-only"> about {title}</span>
          </Text>
        }
      >
        <VStack spacing="sm">
          {more.map((paragraph) => (
            <Text key={paragraph}>{paragraph}</Text>
          ))}
        </VStack>
      </Disclosure>
    </Card>
  );
}

export function Beliefs({ tenets }: { tenets: readonly Tenet[] }) {
  return (
    <VStack spacing="lg">
      <Text as="h2" id="beliefs-title" font="hero" className="scroll-mt-hit-lg">
        What we believe
      </Text>
      <Grid cols={2} spacing="md" className="has-open:items-start">
        {tenets.map((tenet) => (
          <Belief key={tenet.id} tenet={tenet} />
        ))}
      </Grid>
    </VStack>
  );
}
