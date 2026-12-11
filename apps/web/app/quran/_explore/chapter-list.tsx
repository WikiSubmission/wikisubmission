"use client";

import { SearchField, Table, type TableColumn, TableRow, VStack } from "@ws/ui";
import { useRef, useState } from "react";
import { useFindOnArrival } from "../../../lib/reader/find";
import { type ChapterSummary, type ReaderState, suraHref } from "../../../lib/reader/href";

/**
 * Every sura as a directory: number, name, transliterated name and verse count, one row each,
 * found by any of them. A row opens its sura in the sheet. The sura's name in the sheet's bar shows
 * it, with the open sura marked: a jump from inside a sura scans the whole book, as the app's
 * list of suras opens. The chapters page sets the suras as rows with their
 * paintings (`chapters/sura-grid.tsx`).
 */
export function ChapterList({
  chapters,
  state,
  selected,
  onChoose,
}: {
  chapters: ChapterSummary[];
  state: ReaderState;
  /** The sura open in the reader, marked. */
  selected?: number | undefined;
  /** A row was chosen: the selector's sheet closes as its link opens. */
  onChoose?: (() => void) | undefined;
}) {
  const [query, setQuery] = useState("");
  // Opened from a row's search glyph, the field takes the caret as the sheet arrives.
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
  const columns: TableColumn[] = [
    { key: "number", header: "No.", kind: "mono" },
    { key: "title", header: "Sura", name: true },
    { key: "transliterated", header: "Arabic name", size: "flex", wide: true },
    { key: "verses", header: "Verses", kind: "mono", alignment: "trailing" },
  ];
  const rows = (list: readonly ChapterSummary[]) =>
    list.map((c) => (
      <TableRow
        key={c.number}
        href={suraHref(state, c.number)}
        selected={c.number === selected}
        onClick={onChoose}
        cells={{
          number: c.number,
          title: c.title,
          transliterated: c.transliterated,
          verses: c.verses,
        }}
      />
    ));
  const toolbar = (
    <VStack ref={field} width="sheet" className="w-full">
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Find a sura"
        aria-label="Find a sura by number or name"
      />
    </VStack>
  );
  // A count only while finding, when it says how many of the book matched.
  const footer = needle ? { footer: `${shown.length} of ${chapters.length} suras` } : {};
  // One layout whether or not anything is typed, so the field stays the same element and keeps
  // the caret, the list narrowed as one types.
  return (
    <VStack spacing="sm">
      {toolbar}
      <Table label="Suras" columns={columns} empty="No sura matches." {...footer}>
        {rows(shown)}
      </Table>
    </VStack>
  );
}
