"use client";

import { CoverLink, Grid, SearchField, Text, VStack } from "@ws/ui";
import { useRef, useState } from "react";
import { SUBJECT_PATTERNS, SUBJECT_TILES, subjectTone } from "../../../lib/quran/chapter-tile";
import type { TopicSummary } from "../../../lib/quran/topics";
import { useFindOnArrival } from "../../../lib/reader/find";
import { type ReaderState, topicHref } from "../../../lib/reader/href";

/**
 * Every subject as a tile, as the app's Explore sheet sets them (`TopicGrid`): the front page's
 * Explore title opens it (`?view=grid`), where its list glyph opens the directory. Each tile keeps
 * its kind's geometry, its tone from its place in the grid; a field over them finds one by name.
 */
export function TopicGrid({ topics, state }: { topics: TopicSummary[]; state: ReaderState }) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLDivElement>(null);
  useFindOnArrival(field);
  const needle = query.trim().toLowerCase();
  const shown = needle ? topics.filter((t) => t.title.toLowerCase().includes(needle)) : topics;
  return (
    <VStack spacing="md">
      <VStack ref={field} width="sheet" className="w-full">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Topic, theme or figure"
          aria-label="Find a topic, theme or figure by name"
        />
      </VStack>
      {shown.length ? (
        <Grid as="ul" cols={3} base={2} aria-label="Subjects">
          {shown.map((t, place) => (
            <li key={t.id} className="flex min-w-0 flex-col">
              <CoverLink
                href={topicHref(state, t.slug)}
                title={t.title}
                seed={SUBJECT_TILES[t.kind].seed}
                kind={SUBJECT_PATTERNS[t.kind]}
                tone={subjectTone("topic", place)}
                shape="card"
                className="aspect-tile"
              />
            </li>
          ))}
        </Grid>
      ) : (
        <Text color="secondary">Nothing matches.</Text>
      )}
    </VStack>
  );
}
