"use client";

import { List, Row, SearchField, Text, VStack } from "@ws/ui";
import { useRef, useState } from "react";
import { SuraArtwork } from "../../../components/cover-image";
import { useFindOnArrival } from "../../../lib/reader/find";
import { type ChapterSummary, type ReaderState, suraHref } from "../../../lib/reader/href";

/**
 * Every sura as a row, its number, a small square of its painting, its name, and its
 * transliteration and verses beneath, as the front page's shelf sets them (`SuraShelf`): a field
 * over them finds one by number or either name, and takes the caret where the sheet was opened
 * from the Chapters row's list glyph. Each opens its sura in the sheet.
 */
export function SuraGrid({ chapters, state }: { chapters: ChapterSummary[]; state: ReaderState }) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLDivElement>(null);
  useFindOnArrival(field);
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? chapters.filter(
        (c) =>
          String(c.number) === needle ||
          c.title.toLowerCase().includes(needle) ||
          c.transliterated.toLowerCase().includes(needle),
      )
    : chapters;
  return (
    <VStack spacing="md">
      <VStack ref={field} width="sheet" className="w-full">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Number or name"
          aria-label="Find a sura by number or name"
        />
      </VStack>
      {shown.length ? (
        <List as="ul" aria-label="Suras">
          {shown.map((c) => (
            <li key={c.number}>
              <Row
                leading={c.number}
                artwork={<SuraArtwork number={c.number} />}
                title={c.title}
                meta={`${c.transliterated}, ${c.verses} verses`}
                href={suraHref(state, c.number)}
              />
            </li>
          ))}
        </List>
      ) : (
        <Text color="secondary">No sura matches.</Text>
      )}
    </VStack>
  );
}
