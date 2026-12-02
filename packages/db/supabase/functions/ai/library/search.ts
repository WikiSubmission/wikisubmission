// Searching the library: the question is embedded and handed to search_ai_library, which blends
// meaning and words and gives each passage its Library work's preface. When the embedding cannot
// be had (no key, the API down), search goes on with words alone rather than failing.

import {
  type AiSource,
  EVERYTHING,
  type ScopeId,
  SEARCH_PRIORITY,
  type SearchHit,
  type SearchPlace,
} from "../../_shared/contract/index.ts";
import { warn } from "../../_shared/log.ts";
import { AiError } from "../errors.ts";
import { serviceDb } from "./db.ts";
import { asVector, embed } from "./embed.ts";
import { namesOf } from "./kinds.ts";

export interface LibraryPassage {
  id: string;
  /** The source's id ("recordings") and kind ("recording"). */
  source: string;
  kind: string;
  /** Whether readers may see the source. A private one only informs answers. */
  public: boolean;
  documentKey: string;
  title: string;
  url: string | null;
  locator: string;
  body: string;
  meta: Record<string, unknown>;
  documentMeta: Record<string, unknown>;
  score: number;
  /** The Library section the passage's work is shelved under, by slug; null without a work. */
  section?: string | null;
  /** The editors' note for the Library work the passage comes from, when they wrote one. */
  preface?: string;
}

export interface SearchOptions {
  /** Immutable Library work id, applied by the database to every retrieval. */
  work?: string;
  count?: number;
  /** Only these sources. */
  sources?: string[];
  /** Only the works shelved under these Library sections, by slug. */
  sections?: string[];
  /** Search sources an admin marked private. Only for passages that feed an answer. */
  includePrivate?: boolean;
  /**
   * The words the word half of the search must all find, when they are not the query's: a
   * subject's own name rather than a question built around it, whose every word would have to
   * appear in a passage too.
   */
  words?: string;
  /** The query as a vector, when the caller has it already; null for words alone. */
  vector?: string | null;
  signal?: AbortSignal;
}

interface Row {
  passage_id: string;
  source_id: string;
  source_kind: string;
  source_public: boolean;
  document_key: string;
  document_title: string;
  document_url: string | null;
  document_meta: Record<string, unknown> | null;
  locator: string;
  body: string;
  meta: Record<string, unknown> | null;
  score: number;
  section_slug: string | null;
  /** The editors' note for the passage's Library work, or null without one. */
  preface: string | null;
}

/**
 * The vectors of recent queries, so a query asked again (a reader paging back, the overview after
 * the results, a common word) costs no second embedding. Each is kept as the embedding on its
 * way, so two searches of one text at once (an answer's passages and its positions) share one
 * call. The oldest is let go past the bound; a failed embedding is not kept.
 */
const recent = new Map<string, Promise<string | null>>();
const RECENT = 1000;

/** For tests: no query remembered. */
export function forgetQueries() {
  recent.clear();
}

/**
 * A query's embedding, asked once for everyone who wants it. It is not tied to one caller's
 * signal, since another may be waiting on it; the embedding call's own deadline bounds it.
 */
function embedding(key: string, query: string): Promise<string | null> {
  const asked = embed([query])
    .then(([v]) => (v ? asVector(v) : null))
    .catch((error) => {
      warn("library search: words only", error);
      return null;
    })
    .then((vector) => {
      // Words alone is no answer to keep: the next search asks again.
      if (vector === null && recent.get(key) === asked) recent.delete(key);
      return vector;
    });
  recent.set(key, asked);
  if (recent.size > RECENT) recent.delete(recent.keys().next().value as string);
  return asked;
}

/** Waits for `work` unless the signal gives up first, which throws as an aborted fetch does. */
function unless<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return work;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

/** A query as a vector, or null when it cannot be had (no key, the API down): words alone then. */
export function vectorFor(query: string, signal?: AbortSignal): Promise<string | null> {
  const key = query.trim().toLowerCase();
  const kept = recent.get(key);
  if (kept) {
    // Asked again: it moves to the newest end.
    recent.delete(key);
    recent.set(key, kept);
  }
  // A search given up is not a search without its embedding: it throws.
  return unless(kept ?? embedding(key, query), signal);
}

export async function searchLibrary(
  query: string,
  options: SearchOptions = {},
): Promise<LibraryPassage[]> {
  const vector =
    options.vector === undefined ? await vectorFor(query, options.signal) : options.vector;
  const search = serviceDb().rpc("search_ai_library", {
    p_query: options.words ?? query,
    ...(vector ? { p_query_embedding: vector } : {}),
    p_match_count: options.count ?? 8,
    ...(options.sources?.length ? { p_only_sources: options.sources } : {}),
    ...(options.sections?.length ? { p_only_sections: options.sections } : {}),
    p_include_private: options.includePrivate ?? false,
    ...(options.work ? { p_only_work: options.work } : {}),
  });
  const { data, error } = await (options.signal ? search.abortSignal(options.signal) : search);
  if (error) throw new AiError("upstream", `library search: ${error.message}`);
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.passage_id,
    source: r.source_id,
    kind: r.source_kind,
    public: r.source_public,
    documentKey: r.document_key,
    title: r.document_title,
    url: r.document_url,
    locator: r.locator,
    body: r.body,
    meta: r.meta ?? {},
    documentMeta: r.document_meta ?? {},
    score: r.score,
    section: r.section_slug ?? null,
    ...(r.preface ? { preface: r.preface } : {}),
  }));
}

/**
 * Where on a work's page a passage is: a moment of a recording, which its player seeks to; a
 * page of a PDF, which its viewer opens on; else the paragraph read on the page.
 */
export function placeIn(locator: string, position: number): string {
  const time = locator.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (time) {
    const [h, m, s] = time[3] ? [time[1], time[2], time[3]] : ["0", time[1], time[2]];
    return `?t=${Number(h) * 3600 + Number(m) * 60 + Number(s)}`;
  }
  // A passage says "Page 36"; a position's evidence says "page 36": the same page either way.
  const page = locator.match(/^page (\d+)$/i);
  if (page) return `?page=${page[1]}`;
  return `?part=${position}#part-${position}`;
}

/** An author as a source names them, short where the full name is long: the newsletter's publisher. */
const SHORT_AUTHOR: Record<string, string> = {
  "International Community of Submitters": "ICS",
};

/** A work's label: its title, then its author, short where it has a short form. */
const sourceLabel = (title: string, author: string) =>
  author ? `${title}, ${SHORT_AUTHOR[author] ?? author}` : title;

/** Where in a work, spelled one way: a position's evidence says "page 36", a passage "Page 36". */
const placeLabel = (locator: string) => locator.replace(/^page\b/i, "Page");

/** A passage as a source a client can link: a verse, an appendix, or an excerpt. */
export function passageSource(p: LibraryPassage): AiSource {
  const reference =
    typeof p.documentMeta.library_work === "string" ? { work: p.documentMeta.library_work } : {};
  if (p.kind === "quran") {
    const chapter = Number(p.meta.chapter);
    const verse = Number(p.meta.verse);
    // The index keeps a verse's footnote as a passage of its own, marked in its meta.
    const note = p.meta.footnote === true ? { note: true as const } : {};
    return { kind: "verse", label: `${chapter}:${verse}`, chapter, verse, ...note, ...reference };
  }
  if (p.kind === "appendix") {
    const number = Number(p.documentMeta.number);
    // The block the passage starts on, for a link that lands on it; older passages lack it.
    const block = Number.isInteger(p.meta.block) ? { block: p.meta.block as number } : {};
    return number === 0
      ? { kind: "introduction", label: "Introduction", ...block, ...reference }
      : { kind: "appendix", label: `Appendix ${number}`, number, ...block, ...reference };
  }
  // A reviewed position cites the work it is drawn from: an appendix as the appendix, else the
  // work at the first quote's place.
  if (p.kind === "positions" && typeof p.documentMeta.number === "number") {
    const number = p.documentMeta.number;
    return number === 0
      ? { kind: "introduction", label: "Introduction", ...reference }
      : { kind: "appendix", label: `Appendix ${number}`, number, ...reference };
  }
  const url = typeof p.meta.url === "string" ? p.meta.url : (p.url ?? undefined);
  const author = typeof p.documentMeta.author === "string" ? p.documentMeta.author : "";
  if (p.kind === "positions") {
    const format = String(p.documentMeta.format ?? "");
    return {
      kind: "excerpt",
      label: sourceLabel(p.title, author),
      detail: placeLabel(p.locator),
      from:
        format === "recording"
          ? "recording"
          : format === "book"
            ? "book"
            : format === "newsletter"
              ? "newsletter"
              : format === "article"
                ? "post"
                : "file",
      ...reference,
      url: `/library/work/${p.documentMeta.slug}${placeIn(p.locator, Number(p.meta.position ?? 0))}`,
    };
  }
  return {
    kind: "excerpt",
    label: sourceLabel(p.title, author),
    // A post has no place inside it to point at; the blog's name stands there instead.
    detail: p.kind === "post" ? String(p.documentMeta.blog ?? "") : placeLabel(p.locator),
    from: namesOf(p.kind).excerpt,
    ...(typeof p.documentMeta.library_work === "string"
      ? {
          work: p.documentMeta.library_work,
          url: `/library/work/${p.documentMeta.slug}${placeIn(p.locator, Number(p.meta.position ?? 0))}`,
        }
      : url && /^https?:/.test(url)
        ? { url }
        : {}),
  };
}

interface ReaderRow {
  source_id: string;
  source_kind: string;
  section_slug: string | null;
  document_key: string;
  document_title: string;
  document_url: string | null;
  document_meta: Record<string, unknown> | null;
  score: number;
  /** Whether one of its places holds the query word for word. */
  exact: boolean;
  /** Whether one of its places holds every word asked for. */
  whole?: boolean;
  places: Array<{
    id: string;
    locator: string;
    meta: Record<string, unknown> | null;
    text: string;
    /** Where the window starts in its passage, in characters. */
    at?: number;
  }> | null;
}

/**
 * A place's passage meta with the block it lands on: the block holding where its window starts,
 * from the passage's block starts, or the passage's first block when it has none.
 */
function landing(meta: Record<string, unknown>, at: number | undefined): Record<string, unknown> {
  const starts = Array.isArray(meta.blocks) ? (meta.blocks as Array<[number, number]>) : [];
  if (at === undefined || !starts.length) return meta;
  let block = meta.block;
  for (const [offset, b] of starts) if (offset <= at) block = b;
  return { ...meta, block };
}

/** A place's words without its marks and the ellipses at its cut edges, for telling repeats apart. */
const wordsOf = (text: string) =>
  text
    .replace(/[⟦⟧]/g, "")
    .replace(/^\.\.\.\s*|\s*\.\.\.$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** Every run of ten words in a text, the unit two windows must share to say the same thing. */
const RUN = 10;
function runsOf(words: string): Set<string> {
  const list = words.split(" ");
  const runs = new Set<string>();
  for (let i = 0; i + RUN <= list.length; i++) runs.add(list.slice(i, i + RUN).join(" "));
  // A window shorter than a run is its own one run.
  if (!runs.size && list.length) runs.add(list.join(" "));
  return runs;
}

/**
 * The places that say something new. Passages overlap by thirty words, and the window around what
 * matched often falls inside that overlap, so two neighbors can show the same words, at their
 * openings or partway through; a place sharing a run of ten words with one already kept is
 * dropped.
 */
function distinct(places: SearchPlace[]): SearchPlace[] {
  const kept: Array<{ place: SearchPlace; runs: Set<string> }> = [];
  for (const place of places) {
    const runs = runsOf(wordsOf(place.text));
    const repeats = kept.some((k) => [...runs].some((r) => k.runs.has(r)));
    if (!repeats) kept.push({ place, runs });
  }
  return kept.map((k) => k.place);
}

/** A verse's passage carries its footnote marks, which read as noise in a result. */
const unmarked = (kind: string, text: string) =>
  kind === "quran" ? text.replace(/±+/g, "") : text;

/** How much each further document of a source counts among those holding every word (`mixed`). */
export const SOURCE_TURN = 0.96;

/**
 * The documents that hold every word asked for, taking turns by source: each further one of a
 * source counts a little less (SOURCE_TURN), so a source with hundreds of documents on a subject
 * does not fill the list before another source's that say the same words. They are reordered only
 * among the places such documents already held, each taking the score of the place it lands in,
 * so a document matched by meaning alone keeps its place and its score, one holding the query word
 * for word stays above it, and a client sorting by score keeps the order. Searching Archives for
 * "false verses" had found 28 newsletters and 2 recordings, the first twelfth, while two more
 * recordings that say "false verses" four times each were not among the 30.
 */
export function mixed<T extends { source: string; score: number }>(
  ranked: Array<{ hit: T; turns: boolean }>,
): T[] {
  const places = ranked.flatMap((r, i) => (r.turns ? [i] : []));
  const seen = new Map<string, number>();
  const turned = places
    .map((i) => {
      const { hit } = ranked[i] as { hit: T };
      const before = seen.get(hit.source) ?? 0;
      seen.set(hit.source, before + 1);
      return { hit, weight: hit.score * SOURCE_TURN ** before };
    })
    .sort((a, b) => b.weight - a.weight);
  const out = ranked.map((r) => r.hit);
  places.forEach((i, j) => {
    const into = turned[j] as { hit: T };
    out[i] = { ...into.hit, score: (ranked[i] as { hit: T }).hit.score };
  });
  return out;
}

const ASKS =
  /^(who|what|why|how|when|where|which|whom|whose|is|are|was|were|do|does|did|can|could|should|would|will|explain|tell|define|describe|compare)\b/i;

/** Whether a query reads as a question, as the site and the app read it (`asksQuestion`). */
export const asksQuestion = (raw: string) => {
  const q = raw.trim();
  return q.endsWith("?") || (ASKS.test(q) && q.split(/\s+/).length >= 3);
};

/**
 * The reader's hits in order: relevance, with the appendices nudged (SEARCH_PRIORITY), best
 * first. A document holding a line the reader typed word for word is lifted past every one that
 * does not, and, when `wholeFirst`, one holding every word past every one matched by meaning
 * alone, so a client ranking by score keeps the order. Then the documents holding every word take
 * turns by source (`mixed`), those holding the line apart.
 */
export function rankedForReaders<
  H extends { source: string; score: number; exact: boolean; whole: boolean },
>(hits: H[], wholeFirst: boolean): Array<Omit<H, "exact" | "whole">> {
  const weighed = hits.map(({ exact, whole, ...h }) => ({
    hit: { ...h, score: h.score * (SEARCH_PRIORITY[h.source] ?? 1) },
    exact,
    whole,
  }));
  const top = (rows: typeof weighed) => Math.max(0, ...rows.map((w) => w.hit.score));
  const below = top(weighed.filter((w) => !w.exact && !(wholeFirst && w.whole)));
  const held = weighed.map((w) =>
    wholeFirst && w.whole && !w.exact ? { ...w, hit: { ...w.hit, score: w.hit.score + below } } : w,
  );
  const lift = top(held.filter((w) => !w.exact));
  return mixed(
    held
      .map(({ hit, exact, whole }) => ({
        hit: exact ? { ...hit, score: hit.score + lift } : hit,
        turns: whole && !exact,
      }))
      .sort((a, b) => b.hit.score - a.hit.score),
  );
}

/**
 * The reader's search: the library's public sources ranked by relevance (search_library), each
 * document once with its best places. Everything answers the best `each` of every source; a scope,
 * which is a Library section, answers the works shelved under it, best first, up to `count`. Without an embedding it ranks by words alone, and
 * says so (`byMeaning`).
 */
export async function searchForReaders(
  query: string,
  scope: ScopeId,
  { count, each, signal }: { count: number; each: number; signal?: AbortSignal },
): Promise<{ hits: SearchHit[]; byMeaning: boolean }> {
  // A scope is a Library section; Everything narrows to nothing.
  const sections = scope === EVERYTHING ? null : [scope];
  // Words find first the documents holding every one of them; a question is answered by meaning.
  const wholeFirst = !asksQuestion(query);
  const vector = await vectorFor(query, signal);
  const search = serviceDb().rpc("search_library", {
    p_query: query,
    ...(vector ? { p_query_embedding: vector } : {}),
    ...(sections ? { p_only_sections: sections } : {}),
    p_per_source: sections ? count : each,
    p_places: 3,
    p_whole_first: wholeFirst,
  });
  const { data, error } = await (signal ? search.abortSignal(signal) : search);
  if (error) throw new AiError("upstream", `reader search: ${error.message}`);
  const rows = (data ?? []) as ReaderRow[];
  const hits = rows.map((r) => {
    const documentMeta = r.document_meta ?? {};
    const credit =
      typeof documentMeta.author === "string"
        ? documentMeta.author
        : typeof documentMeta.blog === "string"
          ? documentMeta.blog
          : undefined;
    const places: SearchPlace[] = (r.places ?? []).map((p) => ({
      id: p.id,
      at: passageSource({
        id: p.id,
        source: r.source_id,
        kind: r.source_kind,
        public: true,
        documentKey: r.document_key,
        title: r.document_title,
        url: r.document_url,
        locator: p.locator,
        body: "",
        meta: landing(p.meta ?? {}, p.at),
        documentMeta,
        score: r.score,
      }),
      locator: p.locator,
      text: unmarked(r.source_kind, p.text),
    }));
    return {
      source: r.source_id,
      section: r.section_slug ?? null,
      title: r.document_title,
      ...(credit ? { credit } : {}),
      ...(r.document_url ? { url: r.document_url } : {}),
      score: r.score,
      places: distinct(places),
      exact: r.exact === true,
      whole: r.whole === true,
    };
  });
  // A scope keeps its best `count`: each source gave up to that many, so a source further down
  // is mixed in before the list is cut.
  const ranked = rankedForReaders(hits, wholeFirst);
  return { hits: sections ? ranked.slice(0, count) : ranked, byMeaning: vector !== null };
}
