"use client";

import { CoverLink, Grid, List, Row, SearchField, Text, VStack } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { useRef, useState } from "react";
import { CoverImage } from "../../../components/cover-image";
import { useFindOnArrival } from "../../../lib/reader/find";
import { type ChapterSummary, type ReaderState, suraHref } from "../../../lib/reader/href";

/**
 * Every sura as a poster, as the appendices' sheet sets its documents (`AppendixGrid`), or with
 * `list` as a row each, its number, name, transliteration and verses, as the app's list sets them
 * (`SuraRow`): a field over them finds one by number or either name, and takes the caret where
 * the sheet was opened from the Chapters row's list glyph. Each opens its sura in the sheet.
 */
export function SuraGrid({
  chapters,
  state,
  list = false,
}: {
  chapters: ChapterSummary[];
  state: ReaderState;
  list?: boolean;
}) {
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
      {shown.length && list ? (
        <List as="ul" aria-label="Suras">
          {shown.map((c) => (
            <li key={c.number}>
              <Row
                leading={c.number}
                title={c.title}
                meta={`${c.transliterated}, ${c.verses} verses`}
                href={suraHref(state, c.number)}
              />
            </li>
          ))}
        </List>
      ) : shown.length ? (
        <Grid as="ul" cols={3} base={2} aria-label="Suras">
          {shown.map((c) => {
            const art = cover("sura", c.number);
            return (
              <li key={c.number} className="flex min-w-0">
                <CoverLink
                  href={suraHref(state, c.number)}
                  figure={String(c.number)}
                  title={c.title}
                  subtitle={c.transliterated}
                  seed={`sura-${c.number}`}
                  aspect="chapter"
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
        <Text color="secondary">No sura matches.</Text>
      )}
    </VStack>
  );
}
