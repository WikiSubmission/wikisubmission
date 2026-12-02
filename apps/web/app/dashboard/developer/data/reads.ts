import type { WsClient } from "@ws/db";
import { CHAPTER_COUNT } from "@ws/quran";
import { toolById } from "../../../../lib/dashboard/tools";

/** The server's client or the browser's, as the viewer: every Quran table is public to read. */
export type Db = WsClient;

/** The tool's address, a sura's view of it, and a verse's sheet over that. */
export const dataHref = () => toolById("data-quran").href;
export const chapterHref = (chapter: number) => `${dataHref()}/${chapter}`;
export const verseHref = (chapter: number, verse: number) => `${dataHref()}/${chapter}/${verse}`;
/** Every sura's view, which lowering a verse's sheet returns to. */
export const CHAPTER_VIEWS = Array.from({ length: CHAPTER_COUNT }, (_, i) => chapterHref(i + 1));

export interface ChapterChoice {
  number: number;
  title: string;
  verses: number;
}

/** The suras, by number, for the sura picker. */
export async function chapterChoices(db: Db): Promise<ChapterChoice[]> {
  const { data, error } = await db
    .from("quran_chapters")
    .select("chapter_number, title_english, verse_count")
    .order("chapter_number");
  if (error) throw error;
  return data.map((c) => ({
    number: c.chapter_number,
    title: c.title_english,
    verses: c.verse_count,
  }));
}

export interface VerseLine {
  id: string;
  verse: number;
  english: string;
  subtitle: boolean;
  footnote: boolean;
}

/** A sura's verses as the table lists them: the English, and whether each has a subtitle or footnote. */
export async function chapterLines(db: Db, chapter: number): Promise<VerseLine[]> {
  const [verses, subtitles, footnotes] = await Promise.all([
    db
      .from("quran_verses")
      .select("verse_id, verse_number, english")
      .eq("chapter_number", chapter)
      .order("verse_index"),
    db.from("quran_subtitles").select("verse_id, english").eq("chapter_number", chapter),
    db.from("quran_footnotes").select("verse_id, english").eq("chapter_number", chapter),
  ]);
  const failed = verses.error ?? subtitles.error ?? footnotes.error;
  if (failed) throw failed;
  const has = (rows: Array<{ verse_id: string; english: string }>) =>
    new Set(rows.filter((r) => r.english.trim()).map((r) => r.verse_id));
  const subtitled = has(subtitles.data ?? []);
  const noted = has(footnotes.data ?? []);
  return (verses.data ?? []).map((v) => ({
    id: v.verse_id,
    verse: v.verse_number,
    english: v.english,
    subtitle: subtitled.has(v.verse_id),
    footnote: noted.has(v.verse_id),
  }));
}

/** Verses whose English holds the words, across the Quran, for the search; fifty at most. */
export async function findLines(db: Db, words: string): Promise<VerseLine[]> {
  const { data, error } = await db
    .from("quran_verses")
    .select("verse_id, verse_number, english")
    .ilike("english", `%${words.replace(/[%_\\]/g, (c) => `\\${c}`)}%`)
    .order("verse_index")
    .limit(50);
  if (error) throw error;
  return data.map((v) => ({
    id: v.verse_id,
    verse: v.verse_number,
    english: v.english,
    subtitle: false,
    footnote: false,
  }));
}
