import { notFound } from "next/navigation";
import { authClient } from "../../../../../../lib/auth/server";
import {
  isLanguage,
  LANGUAGES,
  neighbors,
  type QuranField,
  type QuranKey,
  type QuranTable,
  VERSE_FIELDS,
  verseIdOf,
  verseRecord,
  WORD_FIELDS,
} from "../../../../../../lib/dashboard/quran-data";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import type { StoredText } from "../../lines";
import { chapterHref, verseHref } from "../../reads";
import { StoredVerse } from "./verse";

type Params = {
  params: Promise<{ chapter: string; verse: string }>;
  searchParams: Promise<{ in?: string | string[] }>;
};

export async function generateMetadata({ params }: Params) {
  const { chapter, verse } = await params;
  return pageMeta({
    kind: "page",
    title: `Verse ${chapter}:${verse}`,
    description:
      "One verse of the Quran as stored: its text, subtitle, footnote and words, in every language.",
    path: verseHref(Number(chapter), Number(verse)),
    index: false,
  });
}

/** A field of a row with the words it holds, as the page reads and corrects it. */
const stored = (
  table: QuranTable,
  rowKey: QuranKey,
  row: Record<string, unknown> | null,
  f: Pick<QuranField, "column" | "label" | "lang">,
): StoredText => ({
  table,
  rowKey,
  column: f.column,
  label: f.label,
  lang: f.lang,
  value: String(row?.[f.column] ?? ""),
});

/**
 * One verse, everything stored for it, in one language at a time: `in` names it, English unless said.
 * Every field is corrected in place, the change logged as every content edit is.
 */
export default async function DataVersePage({ params, searchParams }: Params) {
  const p = await params;
  const asked = (await searchParams).in;
  const id = verseIdOf(p.chapter, p.verse);
  await requireTool("data-quran", id ? verseHref(Number(p.chapter), Number(p.verse)) : undefined);
  if (!id) notFound();
  const db = await authClient();
  const record = await verseRecord(db, id);
  if (!record) notFound();
  const { verse, subtitle, footnote, words, chapter } = record;
  const { previous, next } = await neighbors(db, verse.verse_index);
  const key = { verse_id: id };
  const language = isLanguage(asked) ? asked : "english";
  const { lang = "en" } = LANGUAGES.find((l) => l.id === language) ?? {};
  // The language carries on to the verse before and after, English being the one unsaid.
  const at = (place: { chapter_number: number; verse_number: number }, within: string = language) =>
    `${verseHref(place.chapter_number, place.verse_number)}${within === "english" ? "" : `?in=${within}`}`;
  const [arabic, ...forms] = VERSE_FIELDS.filter((f) => !isLanguage(f.column)).map((f) =>
    stored("quran_verses", key, verse, f),
  );
  if (!arabic) notFound();
  const part = (table: QuranTable, row: Record<string, unknown> | null, label: string) =>
    stored(table, key, row, { column: language, label, lang });
  return (
    <StoredVerse
      key={id}
      id={id}
      sura={{
        title: `${chapter.chapter_number}. ${chapter.title_english}`,
        href: chapterHref(chapter.chapter_number),
      }}
      language={language}
      languages={LANGUAGES.map((l) => ({
        id: l.id,
        label: l.label,
        lang: l.lang,
        words: verse[l.id],
        href: at(verse, l.id),
      }))}
      arabic={[arabic, ...forms]}
      verse={part("quran_verses", verse, "Verse")}
      subtitle={part("quran_subtitles", subtitle, "Subtitle")}
      footnote={part("quran_footnotes", footnote, "Footnote")}
      words={words.map((w) => ({
        n: w.word_index,
        arabic: w.arabic,
        english: w.english,
        root: w.root_word ?? "",
        texts: WORD_FIELDS.map((f) =>
          stored("quran_words", { ...key, word_index: w.word_index }, w, f),
        ),
      }))}
      previous={previous ? { id: previous.verse_id, href: at(previous) } : null}
      next={next ? { id: next.verse_id, href: at(next) } : null}
    />
  );
}
