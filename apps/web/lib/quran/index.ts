import { createWsClient } from "@ws/db";
import {
  type AccountKind,
  type ChapterReading,
  createQuran,
  DEFAULT_TRANSLATION,
  formatRef,
  isRange,
  isTranslation,
  QURAN_SHAPE,
  type Translation,
  type VerseKey,
  type VerseRange,
} from "@ws/quran";
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";
import { withFallback } from "../../content/fallback-suggestions";
import { serverSupabaseEnv, supabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";
import { dayIn } from "../practices";

const DAY = 60 * 60 * 24;

/**
 * What every key starts with: the shape of the package's values, so a cache filled by older code
 * is never read as the new shape, and the database the rows came from, since `pnpm dev` (the local
 * stack) and `pnpm dev:prod` (production) share one `.next` and would otherwise read each other's.
 */
const shape = () => `${QURAN_SHAPE} ${supabaseEnv().url}`;

/**
 * Every cached Quran read carries this tag, so one revalidation call refreshes them all. The cache
 * is this process's own, which is why the web service runs as one replica: a second would keep its
 * own copy and miss the revalidation.
 */
export const CACHE_TAG = "quran";

/**
 * One client per server process, made on first use so modules that only need the pure helpers
 * (the redirect routes, the state helper) never touch it. The publishable key is public by
 * design; row-level security decides access. Missing values fail with the variable names. Its
 * reads go through `timedFetch`, so a stalled one fails in seconds rather than holding the page.
 */
let instance: ReturnType<typeof createQuran> | null = null;
const quran = new Proxy({} as ReturnType<typeof createQuran>, {
  get(_, key) {
    instance ??= createQuran(createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch }));
    return instance[key as keyof typeof instance];
  },
});

/**
 * Reference data changes rarely: a day of cache under the Quran's tag. Every part of a key comes
 * from a closed set (a sura, a translation, a document), so the entries on disk are bounded.
 */
export const daily = <T>(read: () => Promise<T>, name: string, ...parts: string[]) =>
  unstable_cache(read, [name, shape(), ...parts], { revalidate: DAY, tags: [CACHE_TAG] })();

export const getChapters = cache((t: Translation = DEFAULT_TRANSLATION) =>
  daily(() => quran.chapters(t), "quran-chapters", t),
);

/** A sura in one translation, the unit the cache keeps. */
const readingIn = cache((n: number, t: Translation) =>
  daily(() => quran.reading(n, t), "quran-reading", String(n), t),
);

/**
 * A sura with appended translations of its verse text, in the order asked. Each translation is
 * read and cached on its own, so the address's list of languages never enters a key: twelve
 * entries a sura, whatever combination a reader asks for.
 */
export const getReading = cache(
  async (
    n: number,
    t: Translation = DEFAULT_TRANSLATION,
    also: Translation[] = [],
  ): Promise<ChapterReading | null> => {
    const extras = also.filter((a) => a !== t);
    const [reading, ...others] = await Promise.all([
      readingIn(n, t),
      ...extras.map((a) => readingIn(n, a)),
    ]);
    if (!reading || !extras.length) return reading ?? null;
    const texts = others.map((o) => new Map(o?.verses.map((v) => [v.key, v.plain])));
    return {
      ...reading,
      verses: reading.verses.map((v) => ({
        ...v,
        alternates: extras.map((translation, i) => ({
          translation,
          text: texts[i]?.get(v.key) ?? "",
        })),
      })),
    };
  },
);

/**
 * A verse or a range of one sura, read on its own so a note on several verses lands under the
 * first verse in it that carries the mark. Deduped within a request and kept no longer: ranges
 * come from free text, so a cache keyed by them would grow without end.
 */
export const getVerses = cache(
  (chapter: number, from: number, to: number, t: Translation = DEFAULT_TRANSLATION) =>
    quran.verses({ chapter, from, to }, t),
);

/**
 * A set of passages as a page reads them: the suras they fall in, and each passage's footnotes as
 * it reads alone. The cached sura keeps a note on several verses under the verse it is stored
 * with, so a part that starts after that verse would show the mark without the note. Keyed by the
 * part as well as the verse: two parts can share a verse and place a note apart.
 */
export async function getPassages(
  parts: Array<VerseKey | VerseRange>,
  t: Translation = DEFAULT_TRANSLATION,
  also: Translation[] = [],
) {
  const [readings, alone] = await Promise.all([
    Promise.all([...new Set(parts.map((r) => r.chapter))].map((c) => getReading(c, t, also))),
    Promise.all(
      parts.map((r) =>
        isRange(r)
          ? getVerses(r.chapter, r.from, r.to, t)
          : getVerses(r.chapter, r.verse, r.verse, t),
      ),
    ),
  ]);
  return {
    readings: readings.filter((r) => r !== null),
    notes: new Map(
      parts.map((r, i) => [formatRef(r), new Map(alone[i]?.map((v) => [v.key, v.footnotes]))]),
    ),
  };
}

/** A sura word by word, for the reader's Words mode. */
export const getWords = cache((n: number) => daily(() => quran.words(n), "quran-words", String(n)));

export { toAppendixSummaries, toChapterSummaries } from "../reader/href";

/**
 * The reader's day, for the verse of the day: in the zone Cloudflare names for the visitor
 * (`cf-timezone`, its visitor location headers), as notifications use the city's; UTC without
 * one. Reads the request, so only a page rendered per request asks.
 */
export const readerDay = async () => dayIn((await headers()).get("cf-timezone"));

/**
 * Places to begin on the sura index, read per request and deduped within it, so a fresh run of
 * the worker shows on the next load rather than after a cache window. A failed read is an empty
 * list: the page falls back to its built-in shelves rather than failing with them.
 */
export const getSuggestions = cache((day?: string) =>
  quran.suggestions(day).catch((error: unknown) => {
    console.warn(`suggestions unavailable, showing the built-in shelves: ${String(error)}`);
    return [];
  }),
);

/**
 * The questions the chat offers where nothing has been said yet: the daily run's, else the
 * standing set. The front page's Ask row, the home page and every chat sheet show the same ones.
 */
export const getChatOpenings = cache(async (day?: string) =>
  withFallback(await getSuggestions(day))
    .filter((s) => s.section === "questions" && s.kind === "question")
    .map((s) => s.title),
);

export const getAppendices = cache(() => daily(() => quran.appendices(), "quran-appendices"));

/** The introduction or an appendix, block by block; null when there is no such document. */
export const getDocument = cache((key: string) =>
  daily(() => quran.document(key), "quran-document", key),
);

/**
 * A picture a document shows, read from the database on each request: its route tells the browser
 * to keep it for good, but Cloudflare, in front of the web service, has no rule to cache it, so
 * every new visitor asks.
 * The pictures belong in a public Storage bucket, linked directly.
 */
export const getFigure = (id: string) => quran.figure(id);

/**
 * A page's stored account. A figure's or a theme's is read fresh: it is written once, and a topic
 * page that finds none asks the ai function from the browser, so a missing row is never cached
 * here. A sura's and a document's are written ahead, refreshed with the Quran's tag
 * (`prod:revalidate`), and a page without one shows none, so they are a day's cache like the text
 * they head, rather than a read on every opening of a sura.
 */
export const getFigureOverview = cache((kind: AccountKind, name: string) => {
  const read = () => quran.accountOverview(kind, name);
  const kept =
    kind === "sura" || kind === "document" ? daily(read, "quran-account", kind, name) : read();
  return kept.catch((error: unknown) => {
    console.warn(`overview unavailable for ${kind} ${name}: ${String(error)}`);
    return null;
  });
});

/**
 * A search, deduped within a request and kept no longer. Each is a few database calls of
 * milliseconds, and a cache keyed by the free text of an address would grow on the container's
 * disk without end, one entry per query a crawler or a script makes up.
 */
export const searchQuran = cache(
  (
    q: string,
    t: Translation = DEFAULT_TRANSLATION,
    chapter: number | undefined = undefined,
    limit = 100,
  ) => quran.search(q, t, { chapter, limit }),
);

/** Appended translations from a comma list, deduplicated, without the primary. */
export const alsoFrom = (
  value: string | string[] | undefined,
  primary: Translation,
): Translation[] => {
  const raw = Array.isArray(value) ? value.join(",") : (value ?? "");
  const seen = new Set<Translation>();
  for (const part of raw.split(",")) {
    const v = part.trim();
    if (isTranslation(v) && v !== primary) seen.add(v);
  }
  return [...seen];
};

/** The translation from a query string, or the default. */
export const translationFrom = (value: string | string[] | undefined): Translation =>
  isTranslation(value) ? value : DEFAULT_TRANSLATION;

/**
 * The recitations readers hear, in their order (the Arabic first). Under the Quran's tag, so a
 * recitation published on the dashboard is heard on the next read. A failed read is none: the
 * reader then offers nothing to play rather than failing the page.
 */
export const getReciters = cache(() =>
  daily(async () => {
    const db = createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch });
    const { data, error } = await db
      .from("quran_reciters")
      .select("id, name, short_name, language, in_progress")
      .eq("published", true)
      .order("position")
      .order("name");
    if (error) throw error;
    return data;
  }, "quran-reciters").catch((error: unknown) => {
    console.warn(`recitations unavailable: ${String(error)}`);
    return [];
  }),
);
