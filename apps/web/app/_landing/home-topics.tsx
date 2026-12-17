"use client";

import { GlyphButton, HStack, ShuffleGlyph, shuffle, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";
import { SUBJECTS_SHOWN, SubjectWall } from "../../components/book-shelves";
import type { TopicSummary } from "../../lib/quran/topics";

type Topic = Pick<TopicSummary, "slug" | "title">;

export function HomeTopics({ topics, children }: { topics: Topic[]; children: ReactNode }) {
  const [selection, setSelection] = useState(() => topics.slice(0, SUBJECTS_SHOWN));
  function randomize() {
    const order = shuffle(topics.length);
    // Keep the first tile from looking unchanged, even with a small directory.
    if (topics[order[0] ?? 0]?.slug === selection[0]?.slug) order.reverse();
    setSelection(order.slice(0, SUBJECTS_SHOWN).flatMap((index) => topics[index] ?? []));
  }

  return (
    <VStack spacing="md">
      <HStack spacing="sm" alignment="center" className="justify-between">
        {children}
        {topics.length > 1 ? (
          <GlyphButton
            variant="glass"
            aria-label="Shuffle topics"
            title="Shuffle topics"
            onClick={randomize}
          >
            <ShuffleGlyph aria-hidden />
          </GlyphButton>
        ) : null}
      </HStack>
      {/* A fresh shelf starts at the first column even after browsing to the end. */}
      <SubjectWall key={selection[0]?.slug} subjects={selection} compact />
    </VStack>
  );
}
