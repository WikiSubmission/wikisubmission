import { notFound, redirect } from "next/navigation";
import { authClient } from "../../../../../../../lib/auth/server";
import {
  isLanguage,
  LANGUAGES,
  neighbors,
  verseIdOf,
  verseRecord,
} from "../../../../../../../lib/dashboard/quran-data";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../_frame/access";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { verseHref as dataVerseHref } from "../../../../../developer/data/reads";
import { languageHref, workHref } from "../../../links";
import { VerseWork } from "./verse-work";

type Params = { params: Promise<{ language: string; chapter: string; verse: string }> };

export async function generateMetadata({ params }: Params) {
  const { language, chapter, verse } = await params;
  return pageMeta({
    kind: "page",
    title: `Verse ${chapter}:${verse}`,
    description:
      "One verse of the Quran to translate: the Arabic and the English it is translated from, and its words, subtitle and footnote in the language.",
    path: workHref(language, Number(chapter), Number(verse)),
    index: false,
  });
}

const text = (row: Record<string, unknown> | null, column: string) => String(row?.[column] ?? "");

/**
 * One verse to write in a language, a page within the language's sheet: what it is translated
 * from, and its words, subtitle, footnote and, at a sura's start, the sura's title, in the
 * language, saved together, and on to the next verse.
 */
export default async function VerseWorkPage({ params }: Params) {
  const p = await params;
  const id = verseIdOf(p.chapter, p.verse);
  await requireTool(
    "quran-translations",
    id ? workHref(p.language, Number(p.chapter), Number(p.verse)) : undefined,
  );
  if (!id || !isLanguage(p.language)) notFound();
  // English is the source, written here against itself; it is corrected in Data, a developer's.
  if (p.language === "english") redirect(dataVerseHref(Number(p.chapter), Number(p.verse)));
  const l = LANGUAGES.find((x) => x.id === p.language);
  if (!l) notFound();
  const db = await authClient();
  const record = await verseRecord(db, id);
  if (!record) notFound();
  const { verse, subtitle, footnote, chapter } = record;
  const { previous, next } = await neighbors(db, verse.verse_index);
  const lang = l.id;
  const englishSubtitle = text(subtitle, "english");
  const englishFootnote = text(footnote, "english");
  const fields = [
    // The sura's title is written once, where the sura opens: its opening where it has one,
    // else its first verse.
    ...(verse.verse_number === 0 ||
    (verse.verse_number === 1 && previous?.chapter_number !== chapter.chapter_number)
      ? [
          {
            table: "quran_chapters" as const,
            key: { chapter_number: chapter.chapter_number },
            column: `title_${lang}`,
            label: "Sura title",
            source: chapter.title_english,
            value: text(chapter, `title_${lang}`),
            multiline: false,
          },
        ]
      : []),
    ...(englishSubtitle || text(subtitle, lang)
      ? [
          {
            table: "quran_subtitles" as const,
            key: { verse_id: id },
            column: lang,
            label: "Subtitle",
            source: englishSubtitle,
            value: text(subtitle, lang),
            multiline: false,
          },
        ]
      : []),
    {
      table: "quran_verses" as const,
      key: { verse_id: id },
      column: lang,
      label: "Verse",
      source: verse.english,
      value: text(verse, lang),
      multiline: true,
    },
    ...(englishFootnote || text(footnote, lang)
      ? [
          {
            table: "quran_footnotes" as const,
            key: { verse_id: id },
            column: lang,
            label: "Footnote",
            source: englishFootnote,
            value: text(footnote, lang),
            multiline: true,
          },
        ]
      : []),
  ];
  const href = (place: { chapter_number: number; verse_number: number } | null) =>
    place ? workHref(lang, place.chapter_number, place.verse_number) : undefined;
  return (
    <>
      <SheetTitle
        title={id}
        caption={chapter.title_english}
        back={{ href: languageHref(lang), label: l.label }}
      />
      <VerseWork
        key={id}
        arabic={verse.arabic}
        language={{ label: l.label, dir: l.dir, lang: l.lang }}
        fields={fields}
        previous={previous ? { id: previous.verse_id, href: href(previous) ?? "" } : null}
        next={next ? { id: next.verse_id, href: href(next) ?? "" } : null}
        done={languageHref(lang)}
      />
    </>
  );
}
