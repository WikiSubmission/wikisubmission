import "server-only";

import { authClient } from "../../../../lib/auth/server";
import { LANGUAGES } from "../../../../lib/dashboard/quran-data";

/** What English, the one every language is translated from, holds: the whole of each kind. */
export interface Whole {
  verses: number;
  subtitles: number;
  footnotes: number;
  titles: number;
}

export interface Progress extends Whole {
  language: string;
}

/** How far each language has come, English first, as the whole it is measured against. */
export async function languageProgress(): Promise<{ whole: Whole; languages: Progress[] }> {
  const db = await authClient();
  const { data, error } = await db.rpc("quran_language_progress", {
    p_languages: LANGUAGES.map((l) => l.id),
  });
  if (error) throw error;
  const english = data.find((r) => r.language === "english");
  const whole: Whole = {
    verses: english?.verses ?? 0,
    subtitles: english?.subtitles ?? 0,
    footnotes: english?.footnotes ?? 0,
    titles: english?.titles ?? 0,
  };
  return { whole, languages: data };
}

/** Where the viewer goes next in a language, and what they did in it. */
export async function languagePlace(language: string) {
  const db = await authClient();
  const [mine, missing] = await Promise.all([
    db.rpc("quran_language_mine", { p_language: language }).maybeSingle(),
    db.rpc("quran_language_next", { p_language: language }),
  ]);
  if (mine.error) throw mine.error;
  if (missing.error) throw missing.error;
  // Where they left off: the first verse missing something after the last one they wrote, so a
  // translator working through a late sura is not sent back to a gap in an early one.
  let resume: string | null = null;
  if (mine.data?.last_verse) {
    const { data: last } = await db
      .from("quran_verses")
      .select("verse_index")
      .eq("verse_id", mine.data.last_verse)
      .maybeSingle();
    if (last) {
      const { data: next } = await db.rpc("quran_language_next", {
        p_language: language,
        p_from: last.verse_index + 1,
      });
      resume = next ?? null;
    }
  }
  return {
    /** The first verse missing something in the language, or null when none is. */
    missing: missing.data,
    /** The first verse missing something after the one the viewer last changed, or null. */
    resume,
    last: mine.data?.last_verse ?? null,
    today: mine.data?.today ?? 0,
  };
}

/**
 * How many of each sura's verses a language has, by the sura's number. The verses are read a
 * thousand at a time, their sura alone, since the count is all that is wanted of them.
 */
export async function versesBySura(language: string): Promise<Record<number, number>> {
  const db = await authClient();
  const held: Record<number, number> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("quran_verses")
      .select("chapter_number, verse_number")
      .neq(language, "")
      .gt("verse_number", 0)
      .order("verse_index")
      .range(from, from + 999);
    if (error) throw error;
    for (const v of data ?? []) held[v.chapter_number] = (held[v.chapter_number] ?? 0) + 1;
    if (!data || data.length < 1000) break;
  }
  return held;
}

/** The suras with their titles in a language, for going to one. */
export async function suraTitles(language: string) {
  const db = await authClient();
  const { data, error } = await db.from("quran_chapters").select("*").order("chapter_number");
  if (error) throw error;
  return data.map((c) => ({
    number: c.chapter_number,
    english: c.title_english,
    title: String((c as Record<string, unknown>)[`title_${language}`] ?? ""),
    verses: c.verse_count,
  }));
}

export interface Recitation {
  id: string;
  name: string;
  language: string;
  position: number;
  published: boolean;
  in_progress: boolean;
  /** Its verses with a file. */
  held: number;
}

/** Every recitation, in order, with how many of its verses have a file. */
export async function recitations(): Promise<{ verses: number; list: Recitation[] }> {
  const db = await authClient();
  const [rows, count] = await Promise.all([
    db.from("quran_reciters").select("*").order("position").order("name"),
    db.from("quran_verses").select("*", { count: "exact", head: true }),
  ]);
  if (rows.error) throw rows.error;
  const list = await Promise.all(
    (rows.data ?? []).map(async (r) => {
      const { data } = await db.rpc("quran_reciter_files", { p_reciter: r.id });
      return { ...r, held: (data ?? []).reduce((sum, s) => sum + s.files, 0) };
    }),
  );
  return { verses: count.count ?? 0, list };
}

/** One recitation, with its files by sura against each sura's verses. */
export async function recitation(id: string) {
  const db = await authClient();
  const [row, files, suras] = await Promise.all([
    db.from("quran_reciters").select("*").eq("id", id).maybeSingle(),
    db.rpc("quran_reciter_files", { p_reciter: id }),
    db
      .from("quran_chapters")
      .select("chapter_number, title_english, verse_count")
      .order("chapter_number"),
  ]);
  if (row.error) throw row.error;
  if (!row.data) return null;
  // A sura's verses with a file, the unnumbered opening among them where the sura has one.
  const { data: openings } = await db
    .from("quran_verses")
    .select("chapter_number")
    .eq("verse_number", 0);
  const opened = new Set((openings ?? []).map((o) => o.chapter_number));
  const held = new Map((files.data ?? []).map((f) => [f.chapter_number, f.files]));
  const bySura = (suras.data ?? []).map((s) => ({
    number: s.chapter_number,
    title: s.title_english,
    verses: s.verse_count + (opened.has(s.chapter_number) ? 1 : 0),
    held: held.get(s.chapter_number) ?? 0,
  }));
  return {
    ...row.data,
    bySura,
    held: bySura.reduce((sum, s) => sum + s.held, 0),
    verses: bySura.reduce((sum, s) => sum + s.verses, 0),
  };
}

/** One sura of a recitation: each verse with its words in the recitation's language and its file. */
export async function recitationSura(id: string, chapter: number) {
  const db = await authClient();
  const [row, sura] = await Promise.all([
    db.from("quran_reciters").select("*").eq("id", id).maybeSingle(),
    db
      .from("quran_chapters")
      .select("chapter_number, title_english")
      .eq("chapter_number", chapter)
      .maybeSingle(),
  ]);
  if (row.error) throw row.error;
  if (!row.data || !sura.data) return null;
  const column = row.data.language;
  const [words, listed] = await Promise.all([
    db
      .from("quran_verses")
      .select(`verse_number, ${column}`)
      .eq("chapter_number", chapter)
      .order("verse_number"),
    stored(db, id, chapter),
  ]);
  if (words.error) throw words.error;
  const verses = (words.data as unknown as Record<string, string | number>[]).map((v) => ({
    verse: Number(v.verse_number),
    text: String(v[column] ?? ""),
    // When the file last changed, which keeps a replaced file from playing from a cache.
    updated: listed.get(Number(v.verse_number)) ?? null,
  }));
  return { reciter: row.data, title: sura.data.title_english, verses };
}

/** The verses of one sura that have a file in a reciter's folder, with when each last changed. */
async function stored(db: Awaited<ReturnType<typeof authClient>>, id: string, chapter: number) {
  const found = new Map<number, string>();
  const name = new RegExp(`^${chapter}-(\\d{1,3})\\.mp3$`);
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage
      .from("quran-audio")
      .list(id, { limit: 1000, offset, search: `${chapter}-` });
    if (error) throw error;
    for (const f of data) {
      const m = name.exec(f.name);
      if (m) found.set(Number(m[1]), f.updated_at ?? f.created_at ?? "");
    }
    if (data.length < 1000) return found;
  }
}
