// The Quran as a source: a document per sura, a passage per verse and per footnote.

import { clean } from "../text.ts";
import { all, type MaterialPart, type Reader } from "./common.ts";

/**
 * The Quran: a document per sura and a passage per verse, with its footnote. The section heading
 * a verse falls under is told to the embedding model, so "the story of Joseph" finds its verses.
 */
export const quran: Reader = async function* (db) {
  type Verse = {
    verse_id: string;
    chapter_number: number;
    verse_number: number;
    english: string;
  };
  type Note = { verse_id: string; english: string | null };
  const [chapters, verses, notes, headings] = await Promise.all([
    all<{ chapter_number: number; title_english: string }>(
      db,
      "quran_chapters",
      "chapter_number,title_english",
      "chapter_number",
    ),
    all<Verse>(
      db,
      "quran_verses",
      "verse_index,verse_id,chapter_number,verse_number,english",
      "verse_index",
    ),
    all<Note>(db, "quran_footnotes", "verse_id,english", "verse_id"),
    all<Note>(db, "quran_subtitles", "verse_id,english", "verse_id"),
  ]);
  const note = new Map(notes.map((n) => [n.verse_id, n.english ?? ""]));
  const heading = new Map(headings.map((h) => [h.verse_id, h.english ?? ""]));
  for (const c of chapters) {
    const n = c.chapter_number;
    const title = `Sura ${n}, ${c.title_english}`;
    const own = verses.filter((v) => v.chapter_number === n);
    yield {
      key: `sura-${n}`,
      title,
      url: `/quran/${n}`,
      meta: { chapter: n },
      material: () =>
        Promise.resolve(
          own.flatMap((v): MaterialPart[] => {
            const place = { chapter: n, verse: v.verse_number };
            const footnote = note.get(v.verse_id);
            return [
              { body: v.english, location_kind: "verse", authority: "scripture", ...place },
              ...(footnote
                ? [
                    {
                      body: footnote,
                      location_kind: "footnote" as const,
                      authority: "primary" as const,
                      ...place,
                    },
                  ]
                : []),
            ];
          }),
        ),
      // A verse and its footnote are two passages: a verse's meaning is its own,
      // so a verse that says "we sent him to a hundred thousand" is found for Jonah and not
      // drowned by a footnote listing thirty numbers, and a footnote's point ranks on its own
      // words. Both cite the verse's key; the footnote says it is his, and its embedding keeps
      // the verse beside it, so a question about the verse finds the footnote too.
      passages: () => {
        let under = "";
        return Promise.resolve(
          own.flatMap((v) => {
            under = heading.get(v.verse_id) || under;
            const footnote = note.get(v.verse_id);
            const locator = `${n}:${v.verse_number}`;
            const place = { chapter: n, verse: v.verse_number };
            const context = [title, under].filter(Boolean).join(". ");
            return [
              { body: clean(v.english), locator, meta: place, context },
              ...(footnote
                ? [
                    {
                      body: clean(footnote),
                      locator,
                      meta: { ...place, footnote: true },
                      context: `${context}. Dr. Khalifa's footnote to ${locator}: ${clean(v.english)}`,
                    },
                  ]
                : []),
            ];
          }),
        );
      },
    };
  }
};
