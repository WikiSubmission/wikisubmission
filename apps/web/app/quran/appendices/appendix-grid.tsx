"use client";

import { List, Row, SearchField, Text, VStack } from "@ws/ui";
import { useRef, useState } from "react";
import { DocumentArtwork } from "../../../components/cover-image";
import { useFindOnArrival } from "../../../lib/reader/find";

/** One of the documents: the introduction (no number) or an appendix. */
export interface AppendixItem {
  key: string;
  href: string;
  title: string;
  number?: number | undefined;
}

/**
 * The documents as rows, as the suras stand: each its number, a small square of its painting (on
 * its tile until it is made) and its title, whole, found by number or title as the app's sheet
 * finds them: a field over them, which takes the caret where the sheet was opened from the
 * Appendices row's list glyph.
 */
export function AppendixGrid({ items }: { items: AppendixItem[] }) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLDivElement>(null);
  useFindOnArrival(field);
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? items.filter(
        (d) => String(d.number ?? "") === needle || d.title.toLowerCase().includes(needle),
      )
    : items;
  return (
    <VStack spacing="md">
      <VStack ref={field} width="sheet" className="w-full">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Number or title"
          aria-label="Find an appendix by number or title"
        />
      </VStack>
      {shown.length ? (
        <List as="ul" aria-label="Documents">
          {shown.map((d) => (
            <li key={d.key}>
              <Row
                leading={d.number ?? ""}
                artwork={<DocumentArtwork id={d.key} number={d.number} />}
                title={d.title}
                wrap
                href={d.href}
              />
            </li>
          ))}
        </List>
      ) : (
        <Text color="secondary">No appendix matches.</Text>
      )}
    </VStack>
  );
}
