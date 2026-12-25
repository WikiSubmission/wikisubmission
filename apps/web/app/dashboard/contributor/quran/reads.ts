import "server-only";

import { libraryWork } from "@ws/db";
import { CHAPTER_COUNT } from "@ws/quran";
import { authClient } from "../../../../lib/auth/server";
import { LANGUAGES } from "../../../../lib/dashboard/quran-data";
import { readAll } from "../../../../lib/read-all";
import type { Job } from "../music/music";
import { stalled } from "../music/reads";
import { following } from "./recitations/keep-up";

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
  const verses = await readAll((from, to) =>
    db
      .from("quran_verses")
      .select("chapter_number, verse_number")
      .neq(language, "")
      .gt("verse_number", 0)
      .order("verse_index")
      .range(from, to),
  );
  const held: Record<number, number> = {};
  for (const v of verses) held[v.chapter_number] = (held[v.chapter_number] ?? 0) + 1;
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
  short_name: string;
  language: string;
  position: number;
  published: boolean;
  in_progress: boolean;
  picture_path: string;
  is_default: boolean;
  /** Its verses with a file, and whether the first of them all has one. */
  held: number;
  opens: boolean;
  /** Its collection in Studio, and whether the viewer keeps it, or null where it is not there. */
  studio: { keeps: boolean } | null;
}

/** Every recitation, in order, with how many of its verses have a file. */
export async function recitations(): Promise<{ verses: number; list: Recitation[] }> {
  const db = await authClient();
  const [rows, studio, count] = await Promise.all([
    db.from("quran_reciters").select("*").order("position").order("name"),
    db.from("quran_reciter_albums").select("reciter,album"),
    db.from("quran_verses").select("*", { count: "exact", head: true }),
  ]);
  if (rows.error ?? studio.error) throw rows.error ?? studio.error;
  const offered = new Map(studio.data?.map((s) => [s.reciter, s.album]));
  const kept = offered.size
    ? await db.rpc("studio_collections", {}).in("id", [...offered.values()])
    : null;
  if (kept?.error) throw kept.error;
  const keeps = new Set(kept?.data?.flatMap((c) => (c.keeps ? c.id : [])));
  const list = await Promise.all(
    (rows.data ?? []).map(async (r) => {
      const { data } = await db.rpc("quran_reciter_files", { p_reciter: r.id });
      const files = data ?? [];
      const album = offered.get(r.id);
      return {
        ...r,
        held: files.reduce((sum, s) => sum + s.files, 0),
        opens: files.some((s) => s.chapter_number === 1),
        studio: album ? { keeps: keeps.has(album) } : null,
      };
    }),
  );
  return { verses: count.count ?? 0, list };
}

/** A sura of a recitation: what of it is here, and what of it is in Studio. */
export interface SuraRead {
  number: number;
  title: string;
  verses: number;
  held: number;
  /** What its files here are, and what its file in Studio was joined from; empty where neither is. */
  heldOf: string;
  madeOf: string;
}

/** One recitation, its suras, and its collection in Studio where it has one. */
export async function recitation(id: string) {
  const db = await authClient();
  const [row, suras, into, pictures, jobs] = await Promise.all([
    db.from("quran_reciters").select("*").eq("id", id).maybeSingle(),
    db.rpc("quran_reciter_suras", { p_reciter: id }),
    db.from("quran_reciter_albums").select("album").eq("reciter", id).maybeSingle(),
    db
      .from("quran_reciter_pictures")
      .select("id, path")
      .eq("reciter", id)
      .order("created_at", { ascending: false }),
    db
      .from("music_jobs")
      .select("id, kind, status, detail, created_at, started_at, finished_at")
      .eq("reciter", id)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  for (const { error } of [row, suras, into, pictures, jobs]) if (error) throw error;
  if (!row.data) return null;
  const asked = (jobs.data ?? []) as Array<Job & { id: string }>;
  const album = into.data
    ? await db.rpc("studio_collections", {}).eq("id", into.data.album).maybeSingle()
    : null;
  if (album?.error) throw album.error;
  // The public page is addressed by the collection's code, which the listing does not carry.
  const coded = album?.data
    ? await db.from("studio_albums").select("code").eq("id", album.data.id).single()
    : null;
  if (coded?.error) throw coded.error;
  const read: SuraRead[] = (suras.data ?? []).map((s) => ({
    number: s.chapter_number,
    title: s.title,
    verses: s.verses,
    held: s.held,
    heldOf: s.held_of,
    madeOf: s.made_of ?? "",
  }));
  return {
    ...row.data,
    pictures: pictures.data ?? [],
    // What was asked of the studio that draws them.
    jobs: asked,
    stalled: await stalled(db, asked),
    suras: read,
    held: read.reduce((sum, s) => sum + s.held, 0),
    verses: read.reduce((sum, s) => sum + s.verses, 0),
    studio: album?.data
      ? {
          id: album.data.id,
          code: coded?.data?.code ?? album.data.id,
          title: album.data.title,
          keeper: album.data.keeper,
          mine: album.data.mine,
          keeps: album.data.keeps,
          following: following(id),
        }
      : null,
  };
}
export type RecitationRead = NonNullable<Awaited<ReturnType<typeof recitation>>>;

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
  return { reciter: row.data, title: sura.data.title_english, last: CHAPTER_COUNT, verses };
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

/** The Library's work for a language's edition, whose credits name its translator. */
export const languageWorkSlug = (language: string) => `quran-the-final-testament-${language}`;

/**
 * Everything a language's page holds beside its writing: its editions as kept (the language alone
 * and with the Arabic, either missing until it is built, then those it shares with a second
 * language), its work in the Library with the credits the editions are signed with, and the
 * recitations in the language.
 */
export async function languageShelf(language: string) {
  const db = await authClient();
  const standard = [language, `${language}+arabic`];
  const [editions, work, reciters] = await Promise.all([
    db.from("quran_editions").select("key, size_bytes, built_from").order("key"),
    db.from("library_works").select("id").eq("slug", languageWorkSlug(language)).maybeSingle(),
    db
      .from("quran_reciters")
      .select("id, name, published, in_progress, picture_path")
      .eq("language", language)
      .order("position")
      .order("name"),
  ]);
  if (editions.error) throw editions.error;
  if (work.error) throw work.error;
  if (reciters.error) throw reciters.error;
  const credited = work.data ? await libraryWork(db, work.data.id) : null;
  const shared = editions.data
    .map((e) => e.key)
    .filter((key) => !standard.includes(key) && key.split("+").includes(language));
  return {
    editions: [...standard, ...shared].map((key) => ({
      key,
      kept: editions.data.find((e) => e.key === key) ?? null,
    })),
    work: credited?.work ? { id: credited.work.id, authors: credited.authors } : null,
    reciters: reciters.data,
  };
}

/** One verse of a language as an export takes it, with its subtitle and footnote where it has them. */
export interface ExportVerse {
  key: string;
  sura: number;
  verse: number;
  subtitle: string;
  text: string;
  footnote: string;
}

/**
 * A language's whole text, for an export: every verse in the book's order, an opening as verse 0,
 * each with its subtitle and footnote, and every sura's title in the language. Read a thousand
 * rows at a time, as PostgREST serves them.
 */
export async function languageText(language: string) {
  const db = await authClient();
  const all = async <T>(table: "quran_verses" | "quran_subtitles" | "quran_footnotes") =>
    (await readAll((from, to) =>
      db
        .from(table)
        .select(`verse_id, chapter_number, verse_number, ${language}`)
        .order("chapter_number")
        .order("verse_number")
        .range(from, to),
    )) as unknown as T[];
  type Line = { verse_id: string; chapter_number: number; verse_number: number } & Record<
    string,
    unknown
  >;
  const [verses, subtitles, footnotes, chapters] = await Promise.all([
    all<Line>("quran_verses"),
    all<Line>("quran_subtitles"),
    all<Line>("quran_footnotes"),
    db.from("quran_chapters").select("*").order("chapter_number"),
  ]);
  if (chapters.error) throw chapters.error;
  const words = (row: Line | undefined) => String(row?.[language] ?? "").trim();
  const subtitle = new Map(subtitles.map((s) => [s.verse_id, s]));
  const footnote = new Map(footnotes.map((f) => [f.verse_id, f]));
  return {
    titles: new Map(
      chapters.data.map((c) => [
        c.chapter_number,
        String((c as Record<string, unknown>)[`title_${language}`] ?? ""),
      ]),
    ),
    verses: verses.map(
      (v): ExportVerse => ({
        key: v.verse_id,
        sura: v.chapter_number,
        verse: v.verse_number,
        subtitle: words(subtitle.get(v.verse_id)),
        text: words(v),
        footnote: words(footnote.get(v.verse_id)),
      }),
    ),
  };
}
