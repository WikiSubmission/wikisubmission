import type { Row, WsClient } from "@ws/db";
import { TRANSLATIONS, type Translation } from "@ws/quran";

/**
 * The Quran's data as the dashboard reads and changes it: the tables, how a row is found, and the
 * fields of each in every language. Developer, Data, Quran shows all of it; Contributor, Quran,
 * Translations walks one language through it. Both change it through `save_quran_text`, which
 * allows a contributor a translation and a developer the source words as well.
 */
export type QuranTable =
  | "quran_verses"
  | "quran_subtitles"
  | "quran_footnotes"
  | "quran_words"
  | "quran_chapters";

/** A row's key, as the database's save takes it. */
export type QuranKey =
  | { verse_id: string }
  | { verse_id: string; word_index: number }
  | { chapter_number: number };

/** A field of a row: its column, its name in the dashboard, and how its words are set. */
export interface QuranField {
  column: string;
  label: string;
  dir: "ltr" | "rtl";
  lang: string;
  /** The source words, which only a developer changes. */
  source?: true;
}

/**
 * The languages, in the reader's order (English, the one translated from, first), those still
 * being written among them: the dashboard is where they are written.
 */
export const LANGUAGES = (Object.keys(TRANSLATIONS) as Translation[]).map((id) => ({
  id,
  ...TRANSLATIONS[id],
}));
export type Language = (typeof LANGUAGES)[number];

export const isLanguage = (value: unknown): value is Translation =>
  typeof value === "string" && LANGUAGES.some((l) => l.id === value);

const ARABIC = { dir: "rtl", lang: "ar" } as const;
const LATIN = { dir: "ltr", lang: "en" } as const;

const inEach = (column: (l: Language) => string): QuranField[] =>
  LANGUAGES.map((l) => ({
    column: column(l),
    label: l.label,
    dir: l.dir,
    lang: l.lang,
    ...(l.id === "english" ? { source: true as const } : {}),
  }));

/** A verse's words: the Arabic as written and plain, how it sounds, then each translation. */
export const VERSE_FIELDS: QuranField[] = [
  { column: "arabic", label: "Arabic", ...ARABIC, source: true },
  { column: "arabic_clean", label: "Arabic, plain", ...ARABIC, source: true },
  { column: "transliterated", label: "Transliteration", ...LATIN, source: true },
  ...inEach((l) => l.id),
];

/** A subtitle or a footnote: one in each language. */
export const NOTE_FIELDS: QuranField[] = inEach((l) => l.id);

/** A sura's titles: the Arabic, how it sounds, then each language's. */
export const TITLE_FIELDS: QuranField[] = [
  { column: "title_arabic", label: "Arabic", ...ARABIC, source: true },
  { column: "title_transliterated", label: "Transliteration", ...LATIN, source: true },
  ...inEach((l) => `title_${l.id}`),
];

/** A word of a verse: the Arabic, how it sounds, its gloss, its root and what the root means. */
export const WORD_FIELDS: QuranField[] = [
  { column: "arabic", label: "Arabic", ...ARABIC, source: true },
  { column: "transliterated", label: "Transliteration", ...LATIN, source: true },
  { column: "english", label: "English", ...LATIN, source: true },
  { column: "root_word", label: "Root", ...ARABIC, source: true },
  { column: "meanings", label: "Meanings", ...LATIN, source: true },
];

/** A verse's key from its address's parts, or null when they are not numbers. */
export function verseIdOf(chapter: string, verse: string): string | null {
  return /^\d{1,3}$/.test(chapter) && /^\d{1,3}$/.test(verse)
    ? `${Number(chapter)}:${Number(verse)}`
    : null;
}

export interface VerseRecord {
  verse: Row<"quran_verses">;
  subtitle: Row<"quran_subtitles"> | null;
  footnote: Row<"quran_footnotes"> | null;
  words: Array<Row<"quran_words">>;
  chapter: Row<"quran_chapters">;
}

/** Everything stored for one verse, and its sura's titles. */
export async function verseRecord(db: WsClient, id: string): Promise<VerseRecord | null> {
  const [verse, subtitle, footnote, words] = await Promise.all([
    db.from("quran_verses").select("*").eq("verse_id", id).maybeSingle(),
    db.from("quran_subtitles").select("*").eq("verse_id", id).maybeSingle(),
    db.from("quran_footnotes").select("*").eq("verse_id", id).maybeSingle(),
    db.from("quran_words").select("*").eq("verse_id", id).order("word_index"),
  ]);
  const failed = verse.error ?? subtitle.error ?? footnote.error ?? words.error;
  if (failed) throw failed;
  if (!verse.data) return null;
  const chapter = await db
    .from("quran_chapters")
    .select("*")
    .eq("chapter_number", verse.data.chapter_number)
    .single();
  if (chapter.error) throw chapter.error;
  return {
    verse: verse.data,
    subtitle: subtitle.data,
    footnote: footnote.data,
    words: words.data ?? [],
    chapter: chapter.data,
  };
}

const PLACE = "verse_id, chapter_number, verse_number";
/** Where a verse is: its key, sura and number. */
export type Place = Pick<Row<"quran_verses">, "verse_id" | "chapter_number" | "verse_number">;

/** The verse before and after one, in the book's order, for the sheet's steps. */
export async function neighbors(
  db: WsClient,
  index: number,
): Promise<{ previous: Place | null; next: Place | null }> {
  const at = (i: number) =>
    db.from("quran_verses").select(PLACE).eq("verse_index", i).maybeSingle<Place>();
  const [previous, next] = await Promise.all([at(index - 1), at(index + 1)]);
  return { previous: previous.data, next: next.data };
}
