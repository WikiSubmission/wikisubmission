import { slug } from "@ws/db/contract";
import { CHAPTER_COUNT, hasVerse, TRANSLATIONS, type Translation } from "@ws/quran";

/**
 * The Quran recited: a file a verse in the public `quran-audio` bucket, at
 * `<reciter>/<chapter>-<verse>.mp3`, the unnumbered opening of a sura its verse 0. A reciter's id
 * is its folder, its language and a name: `arabic-mishary`. See docs/Features/quran-data.md.
 */
export const RECITATION_BUCKET = "quran-audio";

/**
 * The recitation a reader hears until they choose one, where the dashboard has named no other
 * (`quran_reciters.is_default`): Callum, in English.
 */
export const DEFAULT_RECITER = "english-callum";

export interface Reciter {
  id: string;
  name: string;
  /** What a player shows ("Abdul Basit"); empty means the name. */
  short_name: string;
  /** "arabic", or the translation it reads. */
  language: string;
  /** Still being recorded: some verses have no file yet, and a player skips them. */
  in_progress: boolean;
  /** Their picture in the `quran-reciters` bucket, or nothing. */
  picture_path: string;
  /** Heard until a reader chooses. */
  is_default: boolean;
}

/** The reciters' pictures, public as their recitations are. */
export const PICTURE_BUCKET = "quran-reciters";
export const reciterPicture = (backend: string, r: Pick<Reciter, "picture_path">) =>
  r.picture_path ? `${backend}/storage/v1/object/public/${PICTURE_BUCKET}/${r.picture_path}` : null;

/** The one heard until a reader chooses, among those they can hear. */
export const defaultReciter = <R extends Pick<Reciter, "id" | "is_default">>(
  reciters: readonly R[],
): R | null =>
  reciters.find((r) => r.is_default) ??
  reciters.find((r) => r.id === DEFAULT_RECITER) ??
  reciters[0] ??
  null;

/** A reciter as a player names it: the short name where there is one. */
export const shortName = (r: Pick<Reciter, "name" | "short_name">) => r.short_name || r.name;

/** A language's two letters, as a player marks a reciter's: AR, EN, TR. */
export const languageMark = (id: string) =>
  (id === "arabic"
    ? "ar"
    : (TRANSLATIONS[id as Translation]?.lang ?? id.slice(0, 2))
  ).toUpperCase();

/** The languages a recitation may be in: the Arabic, then each translation. */
export const RECITATION_LANGUAGES: ReadonlyArray<{ id: string; label: string }> = [
  { id: "arabic", label: "Arabic" },
  ...(Object.keys(TRANSLATIONS) as Translation[]).map((id) => ({
    id,
    label: TRANSLATIONS[id].label,
  })),
];

/**
 * The reciters gathered by language, each language once in the order it first comes and its
 * voices in theirs, as a menu of them sets each language under one heading.
 */
export function byLanguage<R extends Pick<Reciter, "language">>(
  reciters: readonly R[],
): [string, R[]][] {
  const groups = new Map<string, R[]>();
  for (const r of reciters) {
    const voices = groups.get(r.language);
    if (voices) voices.push(r);
    else groups.set(r.language, [r]);
  }
  return [...groups];
}

export const languageLabel = (id: string) =>
  RECITATION_LANGUAGES.find((l) => l.id === id)?.label ?? id;

export const RECITER_ID = /^[a-z]+-[a-z0-9]+(-[a-z0-9]+)*$/;

/** A new reciter's id from its language and name: "arabic" and "Mishary Alafasy", arabic-mishary-alafasy. */
export function reciterId(language: string, name: string): string | null {
  const words = slug(name, 60);
  const id = `${language}-${words}`;
  return words && RECITER_ID.test(id) ? id : null;
}

/** A verse's file name in its reciter's folder. */
export const verseFile = (chapter: number, verse: number) => `${chapter}-${verse}.mp3`;

/** Whether a sura has an unnumbered opening: all but the first (its Basmalah is verse 1) and the ninth. */
const hasOpening = (chapter: number) => chapter !== 1 && chapter !== 9;

/** A verse's file name as a player asks for it, with no leading zeros: `2-5.mp3`, never `002-005.mp3`. */
const VERSE_FILE = /^([1-9]\d{0,2})-(0|[1-9]\d{0,2})\.mp3$/;

/**
 * Whether a file a contributor adds is a verse's: named as a player asks for it (`2-255.mp3`) and
 * for a verse the sura has, its unnumbered opening `2-0.mp3` included where it has one. The
 * database counts the same names toward publishing (`quran_reciter_files`).
 */
export function isVerseFile(name: string): boolean {
  const m = VERSE_FILE.exec(name);
  if (!m) return false;
  const chapter = Number(m[1]);
  const verse = Number(m[2]);
  return verse === 0 ? chapter <= CHAPTER_COUNT && hasOpening(chapter) : hasVerse(chapter, verse);
}

/**
 * Which verse a file is, from the ways recitations are named: `2-255.mp3`, `002-255.mp3`,
 * `2_255.mp3`, `2.255.mp3`, `2 255.mp3` and `002255.mp3`. Null where the name says no verse the
 * Quran has, or says it with other words that might mean something else.
 */
export function verseOfFile(name: string): { chapter: number; verse: number } | null {
  const m =
    /^(\d{1,3})\s*[-_.:\s]\s*(\d{1,3})\.mp3$/i.exec(name.trim()) ??
    /^(\d{3})(\d{3})\.mp3$/i.exec(name.trim());
  if (!m) return null;
  const [chapter, verse] = [Number(m[1]), Number(m[2])];
  return isVerseFile(verseFile(chapter, verse)) ? { chapter, verse } : null;
}

/** Where a verse's recitation streams from: the bucket's public address, straight from Storage. */
export const recitationUrl = (backend: string, reciter: string, chapter: number, verse: number) =>
  `${backend}/storage/v1/object/public/${RECITATION_BUCKET}/${reciter}/${verseFile(chapter, verse)}`;

/**
 * A sura's verses in the order they are recited: its unnumbered opening (the Basmalah, verse 0)
 * first, which every sura has but the first, whose Basmalah is its verse 1, and the ninth, which
 * has none; then 1 to its count.
 */
export const recitedVerses = (chapter: number, count: number): number[] => [
  ...(hasOpening(chapter) ? [0] : []),
  ...Array.from({ length: count }, (_, i) => i + 1),
];

/**
 * How much of the Quran a recitation has, from each recorded sura's verses (`quran_recorded`): the
 * suras with any verse, and the numbered verses, an opening (verse 0) left out as a sura's own
 * count leaves it out.
 */
export function recordedTotals(suras: ReadonlyMap<number, readonly number[]>): {
  suras: number;
  verses: number;
} {
  let verses = 0;
  for (const held of suras.values()) verses += held.filter((v) => v > 0).length;
  return { suras: suras.size, verses };
}

/** A sura's address marked to start its recitation as the page opens (`?listen`). */
export const LISTEN_PARAM = "listen";
