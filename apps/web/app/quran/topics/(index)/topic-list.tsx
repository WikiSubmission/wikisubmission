"use client";

import { SearchField, Table, TableRow, VStack } from "@ws/ui";
import { useRef, useState } from "react";
import type { TopicSummary } from "../../../../lib/quran/topics";
import { useFindOnArrival } from "../../../../lib/reader/find";
import { type ReaderState, topicHref } from "../../../../lib/reader/href";

/**
 * Every topic as a directory: its name, how many statements readers may see under it and how many
 * works are filed there, one row each, found by name. A row opens the topic in the sheet. The
 * front page lays every topic out as a tile; a list is how two hundred are searched, as the suras
 * are.
 */
export function TopicList({ topics, state }: { topics: TopicSummary[]; state: ReaderState }) {
  const [query, setQuery] = useState("");
  // Opened from a row's search glyph, the field takes the caret as the sheet arrives.
  const field = useRef<HTMLDivElement>(null);
  useFindOnArrival(field);
  const needle = query.trim().toLowerCase();
  const shown = needle ? topics.filter((t) => t.title.toLowerCase().includes(needle)) : topics;
  return (
    <Table
      label="Topics"
      columns={[
        { key: "title", header: "Topic", name: true },
        { key: "positions", header: "Statements", kind: "mono", alignment: "trailing" },
        { key: "works", header: "Works", kind: "mono", alignment: "trailing", wide: true },
      ]}
      toolbar={
        <VStack ref={field} width="sheet" className="w-full">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Find a topic"
            aria-label="Find a topic by name"
          />
        </VStack>
      }
      footer={needle ? `${shown.length} of ${topics.length} topics` : `${topics.length} topics`}
      empty="No topic matches."
    >
      {shown.map((t) => (
        <TableRow
          key={t.id}
          href={topicHref(state, t.slug)}
          cells={{
            title: t.title,
            positions: String(t.positions),
            works: String(t.works),
          }}
        />
      ))}
    </Table>
  );
}
