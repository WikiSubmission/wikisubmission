import { APPENDIX_COUNT, hasVerse, parseAppendix, parseChapter } from "@ws/quran";
import { BASE } from "./href.ts";
import {
  DEFAULT_MODE,
  keptChange,
  keptLayout,
  type Overlay,
  type QuranQuery,
  quranQuery,
  settingsFrom,
  settingsParams,
  withQuery,
  writeParams,
} from "./params.ts";

/*
 * The Quran's pages are rendered once and served from Next's cache, so a crawler on them costs a
 * read of the cache rather than a render. A page that reads its query cannot be kept that way, so
 * the proxy (`proxy.ts`) sends every address on to one of three forms of its page, and the address
 * in the browser stays as it was:
 *
 * - the page itself, for a bare address or one whose query only the browser reads (the sheets over
 *   the page but a sura's verse sheet, which its metadata names; the chat's first message);
 * - a kept form, `/quran/2/~/<key>`, for an address in one of a small fixed set: one translation,
 *   and for a sura one layout the reader's mode writes (`mode=reading`, `mode=verses`, `words=1`);
 * - the live form, `/quran/2/~live`, for any other address the server reads (more translations,
 *   the display switches, a verse to land on, a verse sheet, a document's block). It renders per
 *   request from the address, as every reader page did before it was kept, and is never stored, so
 *   no address anyone makes up can add to what the cache holds.
 *
 * A sura's address that names no mode is sent on as though it named the mode the reader last
 * chose (`MODE_COOKIE`), where that is not the default: the same forms, so nothing more is kept,
 * and the response is that reader's alone, so no shared cache holds it under the bare address.
 *
 * The kept set is closed: 12 translations, times 4 layouts for a sura. Its worst case is
 * 114 x 48 + (38 appendices + the introduction + the front page) x 12 = 5,952 pages.
 */

/**
 * The segment the kept forms of a page hang from. Never an address of its own, and never a key
 * (keys are base64url), so the proxy answers a kept path asked for directly with `/quran/~/~`.
 */
export const KEPT = "~";

/** The segment of a page's live form, rendered per request from the address. */
export const LIVE = "~live";

/** A page the cache keeps whole, by what its path names. */
export type KeptRoute =
  | { kind: "index" }
  | { kind: "chapter"; chapter: number }
  | { kind: "introduction" }
  | { kind: "appendix"; appendix: number };

/** The kept page a path is, or null for any other path (the old site's addresses included). */
export function keptRoute(path: string): KeptRoute | null {
  if (path === BASE) return { kind: "index" };
  if (path === `${BASE}/introduction`) return { kind: "introduction" };
  const appendix = /^\/quran\/appendices\/(\d{1,3})$/.exec(path)?.[1];
  if (appendix !== undefined) {
    const n = parseAppendix(appendix);
    return n && n <= APPENDIX_COUNT ? { kind: "appendix", appendix: n } : null;
  }
  const chapter = /^\/quran\/(\d{1,3})$/.exec(path)?.[1];
  const n = chapter === undefined ? null : parseChapter(chapter);
  return n ? { kind: "chapter", chapter: n } : null;
}

/**
 * The segments under `/quran` a folder of its own holds; any other segment is the sura route's
 * alone. A folder with no page (`figures`, `book`) is the sura route's too, but a live form under
 * it would be the folder's, and it is one fixed path, kept once. A test holds this to `app/quran`.
 */
export const QURAN_FOLDERS = new Set([
  "appendices",
  "book",
  "bookmarks",
  "chapters",
  "daily",
  "figures",
  "history",
  "introduction",
  "search",
  "sitemap.xml",
]);

/**
 * Whether the sura or appendix route answers a path, as a page or as the 404 or redirect it gives
 * a segment it does not know (the old site's addresses among them).
 */
const routedByParam = (path: string) => {
  if (/^\/quran\/appendices\/[^/]+$/.test(path)) return true;
  const segment = /^\/quran\/([^/]+)$/.exec(path)?.[1];
  return segment !== undefined && !QURAN_FOLDERS.has(segment);
};

/** A kept page's own address, in the spelling the reader writes (`/quran/002` is `/quran/2`). */
const pathOf = (route: KeptRoute) =>
  route.kind === "index"
    ? BASE
    : route.kind === "introduction"
      ? `${BASE}/introduction`
      : route.kind === "appendix"
        ? `${BASE}/appendices/${route.appendix}`
        : `${BASE}/${route.chapter}`;

/** A segment as the router reads it, so `%7E` is `~` too; a malformed one as it stands. */
const decoded = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

/** Whether a path asks for a kept or live form directly, which only the proxy may name. */
export const namesKept = (path: string) =>
  path.startsWith(`${BASE}/`) &&
  path
    .split("/")
    .map(decoded)
    .some((s) => s.startsWith(KEPT));

/**
 * What the server reads of an address for a kept page, one order for every spelling of it: the
 * settings, then for a sura the verse it lands on and the verse sheet its metadata names, and for
 * a document the block it lands on. Empty for an address the page itself answers.
 */
export function pageQuery(route: KeptRoute, query: QuranQuery): URLSearchParams {
  const q = settingsParams(settingsFrom(query));
  if (route.kind === "chapter") {
    const { chapter } = route;
    const verse =
      query.verse !== undefined && hasVerse(chapter, query.verse) ? query.verse : undefined;
    const top = query.open?.at(-1);
    const sheet: Overlay | undefined =
      top?.kind === "verse" && top.chapter === chapter ? top : undefined;
    writeParams({ ...(verse ? { verse } : {}), ...(sheet ? { open: [sheet] } : {}) }, q);
  }
  if ((route.kind === "introduction" || route.kind === "appendix") && query.block !== undefined)
    writeParams({ block: query.block }, q);
  return q;
}

/**
 * Whether a page query is in the kept set: a translation at most, and for a sura one layout the
 * mode writes beside it. Anything else is the live form's.
 */
export function inKeptSet(route: KeptRoute, q: URLSearchParams): boolean {
  const rest = [...q].filter(([k]) => k !== "t");
  if (rest.length === 0) return true;
  if (route.kind !== "chapter" || rest.length !== 1) return false;
  const [k, v] = rest[0] ?? [];
  return (k === "mode" && (v === "reading" || v === "verses")) || (k === "words" && v === "1");
}

/** A query as a path segment: base64url, so no character in it means anything to a path. */
const toKey = (q: URLSearchParams) =>
  btoa(q.toString()).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromKey = (key: string): string | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(key)) return null;
  try {
    return atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
};

/**
 * The query a kept form's key holds, read as the page would read its address; null for a key no
 * address in the kept set makes, so a made-up key is a 404 rather than one more page kept.
 */
export function keptQuery(route: KeptRoute, key: string): QuranQuery | null {
  const text = fromKey(key);
  if (text === null) return null;
  const query = quranQuery(new URLSearchParams(text));
  const q = pageQuery(route, query);
  return q.size && inKeptSet(route, q) && toKey(q) === key ? query : null;
}

/** What the proxy does with a request for a Quran page. */
export type KeptAction =
  /**
   * The page in the form its query asks for, at this internal path, the query kept. `own` is the
   * query with the reader's kept mode written in, which the live form reads: the answer is then
   * that reader's, not the address's.
   */
  | { kind: "rewrite"; path: string; own?: string }
  /** A sura's address landing on a verse it lacks: the same address without it. */
  | { kind: "redirect"; href: string }
  /** A kept or live form asked for by its own path. */
  | { kind: "missing" };

/**
 * The rewrite a request for a kept page needs, or null when the address is the page as it stands
 * (a bare address, or one whose query only the browser reads) or no kept page at all. `keptMode`
 * is the reader's `MODE_COOKIE`, as the request carries it.
 */
export function keptAction(url: URL, keptMode?: string): KeptAction | null {
  if (namesKept(url.pathname)) return { kind: "missing" };
  const route = keptRoute(url.pathname);
  // The sura and appendix routes keep whatever they render, a 404 or a redirect included, under
  // the path's own segment: a segment that is no page, or a page spelled otherwise (`/quran/002`),
  // is answered by the live form beside it, so a made-up path adds no page either.
  const live = { kind: "rewrite", path: `${url.pathname}/${LIVE}` } as const;
  if (!route) return routedByParam(url.pathname) ? live : null;
  const query = quranQuery(url.searchParams);
  // A verse the sura lacks is no place to land: the address loses it and keeps the rest, so the
  // sura opens at its top under an address that says so.
  if (
    route.kind === "chapter" &&
    query.verse !== undefined &&
    !hasVerse(route.chapter, query.verse)
  ) {
    const rest = new URLSearchParams(url.searchParams);
    rest.delete("verse");
    return { kind: "redirect", href: withQuery(pathOf(route), rest).replace(/%3A/gi, ":") };
  }
  // A sura whose address names no mode opens in the one the reader last chose.
  const settings = settingsFrom(query);
  const own =
    route.kind === "chapter" && query.mode === undefined
      ? keptChange(keptLayout(keptMode), { ...settings, mode: DEFAULT_MODE })
      : null;
  const q = pageQuery(route, own ? { ...query, ...own } : query);
  if (!q.size) return url.pathname === pathOf(route) ? null : live;
  return {
    kind: "rewrite",
    path: inKeptSet(route, q) ? `${pathOf(route)}/${KEPT}/${toKey(q)}` : `${pathOf(route)}/${LIVE}`,
    ...(own ? { own: `?${writeParams(own, new URLSearchParams(url.searchParams))}` } : {}),
  };
}
