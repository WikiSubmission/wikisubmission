// What every chapter of the brand page is built with: the chapters' list, a chapter, a specimen
// and a row of them, and the sample lines.
import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import { Band, Grid, Lede, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";

export const t = designTokens;

/*
 * The page's chapters, in the order a visitor meets them: who we are and what we look like, the
 * words the primitives share, then each group of primitives. A chapter's place here is its
 * stripe of the page.
 */
export const CHAPTERS = [
  { id: "mark", title: site.name },
  { id: "color", title: "Color" },
  { id: "type", title: "Type" },
  { id: "space", title: "Space and motion" },
  { id: "grammar", title: "Grammar" },
  { id: "controls", title: "Controls" },
  { id: "links", title: "Links and marks" },
  { id: "surfaces", title: "Surfaces" },
  { id: "records", title: "Lists and records" },
  { id: "flow", title: "One flow" },
  { id: "presented", title: "Presented" },
  { id: "overlays", title: "Overlays" },
  { id: "layout", title: "Layout" },
  { id: "people", title: "People" },
] as const;

/**
 * A chapter: one stripe of the page under a title at full strength, with the one line that says
 * what holds for everything shown beneath it. The details are that line's to allude to; the
 * rules document holds them.
 */
export function Chapter({
  id,
  lede,
  children,
}: {
  id: (typeof CHAPTERS)[number]["id"];
  lede: ReactNode;
  children: ReactNode;
}) {
  const index = CHAPTERS.findIndex((c) => c.id === id);
  return (
    <Band index={index}>
      <VStack
        as="section"
        spacing="lg"
        id={id}
        aria-labelledby={`${id}-title`}
        className="scroll-mt-bars"
      >
        <VStack spacing="xs">
          <Text as="h2" font="title" id={`${id}-title`}>
            {CHAPTERS[index]?.title}
          </Text>
          <Lede>{lede}</Lede>
        </VStack>
        {children}
      </VStack>
    </Band>
  );
}

/**
 * One primitive shown: its name, then the specimen with the room to be looked at. A note is for
 * the few a name does not explain.
 */
export function Specimen({
  name,
  note,
  children,
}: {
  name: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <VStack spacing="md" alignment="leading" className="min-w-0">
      <VStack spacing="xs">
        <Text as="h3" font="heading">
          {name}
        </Text>
        {note ? <Text width="reading">{note}</Text> : null}
      </VStack>
      <div className="w-full min-w-0">{children}</div>
    </VStack>
  );
}

/** Two specimens side by side, from the narrow breakpoint. */
export function Specimens({ children }: { children: ReactNode }) {
  return (
    <Grid cols={2} spacing="xl" alignment="top">
      {children}
    </Grid>
  );
}

export const SAMPLE = "In the name of GOD, Most Gracious, Most Merciful.";
export const ARABIC = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
