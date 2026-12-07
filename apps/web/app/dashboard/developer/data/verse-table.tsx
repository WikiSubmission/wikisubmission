"use client";

import {
  Button,
  ButtonLink,
  ChevronGlyph,
  HStack,
  Pill,
  SearchField,
  Select,
  Spacer,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { plural } from "../../../../lib/format";
import { type ChapterChoice, chapterHref, dataHref, type VerseLine, verseHref } from "./reads";

/**
 * What a verse holds beside its words, in a pill after its English. Not on a phone, where the
 * English has the width.
 */
function holds(l: VerseLine) {
  return (
    <>
      {l.subtitle ? (
        <Pill size="small" className="shrink-0 max-md:hidden">
          Subtitle
        </Pill>
      ) : null}
      {l.footnote ? (
        <Pill size="small" className="shrink-0 max-md:hidden">
          Footnote
        </Pill>
      ) : null}
    </>
  );
}

/**
 * The Quran's verses as a table, a sura at a time: the sura chosen by name, the steps to the one
 * before and after (closed at either end of the book, so neither moves), and a field that goes to a verse by its key ("2:255") or finds verses by
 * their English words across the book. A row is a verse and its English, with a pill beside it
 * for a subtitle or a footnote; it opens everything stored for the verse in the sheet.
 */
export function VerseTable({
  chapter,
  chapters,
  lines,
  query = "",
}: {
  /** The sura shown, or null for a search's results. */
  chapter: number | null;
  chapters: ChapterChoice[];
  lines: VerseLine[];
  query?: string;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState(query);
  const go = (words: string) => {
    // A key goes to its verse, the unnumbered opening (2:0) among them.
    const key = /^(\d{1,3})\s*[:.]\s*(\d{1,3})$/.exec(words.trim());
    if (key) router.push(verseHref(Number(key[1]), Number(key[2])));
    else if (words.trim()) router.push(`${dataHref()}?q=${encodeURIComponent(words.trim())}`);
    else router.push(dataHref());
  };
  const step = (n: number, label: string, glyph: React.ReactNode) =>
    n >= 1 && n <= chapters.length ? (
      <ButtonLink href={chapterHref(n)} size="small" aria-label={label}>
        {glyph}
      </ButtonLink>
    ) : (
      <Button size="small" disabled aria-label={label}>
        {glyph}
      </Button>
    );
  return (
    <Table
      label={chapter ? `Sura ${chapter}` : "Verses found"}
      columns={[
        { key: "key", header: "Verse", kind: "mono", size: "fit" },
        // The verse's words take the row's width, the key and the pills only their own.
        { key: "english", header: "English", size: "grow" },
      ]}
      toolbar={
        <VStack spacing="sm" className="w-full">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              go(typed);
            }}
          >
            <VStack width="sheet" className="w-full">
              <SearchField
                value={typed}
                onChange={setTyped}
                placeholder="Go to 2:255, or find words"
                aria-label="Go to a verse by its key, or find verses by their English words"
              />
            </VStack>
          </form>
          <HStack spacing="sm">
            <Select
              aria-label="Sura"
              value={chapter ?? ""}
              onChange={(e) => router.push(chapterHref(Number(e.target.value)), { scroll: false })}
            >
              {chapter ? null : <option value="">Choose a sura</option>}
              {chapters.map((c) => (
                <option key={c.number} value={c.number}>
                  {c.number}. {c.title}
                </option>
              ))}
            </Select>
            <Spacer />
            {chapter
              ? step(chapter - 1, "The sura before", <ChevronGlyph className="rotate-180" />)
              : null}
            {chapter ? step(chapter + 1, "The sura after", <ChevronGlyph />) : null}
          </HStack>
        </VStack>
      }
      footer={
        chapter
          ? plural(lines.length, "verse", "verses")
          : `${lines.length === 50 ? "The first 50 verses" : plural(lines.length, "verse", "verses")} with “${query}”`
      }
      empty={
        chapter ? (
          "This sura has no verses stored."
        ) : (
          <Text as="span">No verse’s English has “{query}”.</Text>
        )
      }
    >
      {lines.map((l) => {
        const [c] = l.id.split(":");
        return (
          <TableRow
            key={l.id}
            href={verseHref(Number(c), l.verse)}
            cells={{
              key: l.id,
              english: (
                <HStack spacing="xs" wrap className="min-w-0">
                  <span className="min-w-0 break-words">{l.english}</span>
                  {holds(l)}
                </HStack>
              ),
            }}
          />
        );
      })}
    </Table>
  );
}
