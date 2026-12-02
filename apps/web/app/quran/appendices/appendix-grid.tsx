"use client";

import { CoverLink, Grid, List, Row, SearchField, Text, VStack } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { useRef, useState } from "react";
import { CoverImage } from "../../../components/cover-image";
import { DOCUMENT_TILE, documentTone } from "../../../lib/quran/chapter-tile";
import { useFindOnArrival } from "../../../lib/reader/find";

/** One of the documents: the introduction (no number) or an appendix. */
export interface AppendixItem {
  key: string;
  href: string;
  title: string;
  number?: number | undefined;
}

/**
 * The documents as posters, or with `list` as a row each, its number and title, found by number or
 * title as the app's sheet finds them: a field over them, which takes the caret where the sheet
 * was opened from the Appendices row's list glyph.
 */
export function AppendixGrid({ items, list = false }: { items: AppendixItem[]; list?: boolean }) {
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
      {shown.length && list ? (
        <List as="ul" aria-label="Documents">
          {shown.map((d) => (
            <li key={d.key}>
              <Row
                leading={d.number ?? ""}
                title={d.title}
                meta={d.number === undefined ? "Introduction" : `Appendix ${d.number}`}
                href={d.href}
              />
            </li>
          ))}
        </List>
      ) : shown.length ? (
        // Each a poster as the suras are, on its tile until its painting is made.
        <Grid as="ul" cols={3} base={2} aria-label="Documents">
          {shown.map((d) => {
            const art = cover(d.key);
            return (
              <li key={d.key} className="flex min-w-0">
                <CoverLink
                  href={d.href}
                  title={d.title}
                  figure={d.number === undefined ? undefined : String(d.number)}
                  titleLines={5}
                  seed={DOCUMENT_TILE.seed}
                  kind={DOCUMENT_TILE.pattern}
                  tone={documentTone(d.number)}
                  className="flex-1"
                  picture={
                    art ? (
                      <CoverImage
                        src={art}
                        // A third of the sheet's column from the narrow breakpoint, half of it below.
                        sizes="(min-width: 768px) 247px, 48vw" // tokens-allow: a responsive image hint for the browser, not a visual value
                      />
                    ) : undefined
                  }
                />
              </li>
            );
          })}
        </Grid>
      ) : (
        <Text color="secondary">No appendix matches.</Text>
      )}
    </VStack>
  );
}
