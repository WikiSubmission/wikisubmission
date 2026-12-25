// What every chapter of the brand page is built with: the chapters' list and heading, a
// specimen and a row of them, and the sample lines.
import { designTokens } from "@ws/tokens";
import { Grid, Lede, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";

export const t = designTokens;

/*
 * The gallery's chapters, in the order a screen is composed: what it stands on, the words it
 * shares, then each group of primitives. Every chapter is a section the contents can reach.
 */
export const CHAPTERS = [
  { id: "foundations", title: "Foundations" },
  { id: "grammar", title: "Grammar" },
  { id: "color", title: "Color" },
  { id: "type", title: "Type" },
  { id: "space", title: "Space and motion" },
  { id: "controls", title: "Controls" },
  { id: "links", title: "Links and marks" },
  { id: "surfaces", title: "Surfaces" },
  { id: "records", title: "Lists and records" },
  { id: "flow", title: "One flow" },
  { id: "presented", title: "Presented" },
  { id: "overlays", title: "Overlays" },
  { id: "layout", title: "Layout" },
  { id: "people", title: "People" },
  { id: "figures", title: "Figures" },
] as const;

/** A chapter's heading: the title, and its one line, at the head of its section. */
export function Chapter({ id, note }: { id: (typeof CHAPTERS)[number]["id"]; note: string }) {
  const chapter = CHAPTERS.find((c) => c.id === id);
  return (
    <VStack spacing="xs" className="mb-lg">
      <Text as="h2" font="title" id={`${id}-title`}>
        {chapter?.title}
      </Text>
      <Lede>{note}</Lede>
    </VStack>
  );
}

/**
 * One primitive shown: its name, the line a call site writes, the specimen, and what to notice.
 * The usage line is the whole of the documentation a reader needs at a glance; the rules hold
 * the rest.
 */
export function Specimen({
  name,
  usage,
  note,
  children,
}: {
  name: string;
  usage?: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <VStack spacing="sm" alignment="leading" className="min-w-0">
      <VStack spacing="xs">
        <Text as="h3" font="label" color="primary">
          {name}
        </Text>
        {usage ? (
          <Text as="code" font="caption" color="tertiary" className="whitespace-pre-wrap">
            {usage}
          </Text>
        ) : null}
      </VStack>
      {children ? <div className="w-full min-w-0">{children}</div> : null}
      {note ? <Text font="caption">{note}</Text> : null}
    </VStack>
  );
}

/** A few specimens side by side, from the narrow breakpoint. */
export function Specimens({ cols = 2, children }: { cols?: 2 | 3; children: ReactNode }) {
  return (
    <Grid cols={cols} spacing="xl" alignment="top">
      {children}
    </Grid>
  );
}

export const SAMPLE = "In the name of GOD, Most Gracious, Most Merciful.";
export const ARABIC = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
