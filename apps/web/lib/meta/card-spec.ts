import { COMMUNITY_ID, isUuid } from "@ws/db";
import { SLUG } from "@ws/db/contract";
import { CHAPTER_COUNT, isTranslation, parseChapter, type Translation } from "@ws/quran";
import { VICINITY_ID } from "../communities/vicinities.ts";
import { isShelf, type Shelf } from "../studio/index.ts";
import { type CardPage, isCardPage } from "./card-pages.ts";

/*
 * What a link preview's picture shows, as a small closed vocabulary. `pageMeta` writes a spec as
 * the address of the card route (`/og?k=verse&c=2&v=255`) and the route reads it back. Anything
 * that does not parse is a 404, so the route draws only the cards the site links, never
 * arbitrary text. The parameter names are a compatibility surface: scrapers keep the addresses.
 */

export type CardSpec =
  | { kind: "default" }
  | { kind: "chapter"; n: number; t?: Translation }
  | { kind: "verse"; c: number; v: number; t?: Translation }
  | { kind: "document"; appendix: number | null }
  /** A track or an artist, by the address of its page. */
  | { kind: "track"; slug: string }
  | { kind: "artist"; slug: string }
  /** The apps, with the app's devices. */
  | { kind: "apps" }
  /** One of the site's own pages, from the closed table in `card-pages.ts`. */
  | { kind: "page"; p: CardPage }
  /** A topic, a theme or a figure; a Library work; a community: each by the address of its page. */
  | { kind: "topic"; slug: string }
  | { kind: "work"; slug: string }
  | { kind: "community"; id: string }
  /** A vicinity, by its id: its name over its own picture, else its first place's. */
  | { kind: "vicinity"; id: string }
  /**
   * One of Studio's shelves or its newest; one of its files; a collection of them. `at` marks what
   * the last two show now (`cardMark`), since a still often comes after the link was first posted.
   */
  | { kind: "studio-shelf"; shelf: Shelf | "recent" }
  | { kind: "studio-file"; id: string; at?: string }
  | { kind: "studio-collection"; id: string; at?: string };

/**
 * Changed when the card's design changes. Scrapers keep a card for good, so a new design needs
 * new addresses.
 */
const CARD_VERSION = "22";

/**
 * The translations a card can be drawn in: those whose script the card's face covers. Satori
 * cannot shape Arabic script and the card carries no Bengali or Tamil face, so a card for those
 * pages is drawn in English.
 */
export const CARD_TRANSLATIONS: ReadonlySet<Translation> = new Set([
  "turkish",
  "french",
  "german",
  "spanish",
  "bahasa",
  "swedish",
  "russian",
]);

/** The card's size: what Facebook, X, Slack and LinkedIn all draw without cropping. */
export const CARD_SIZE = { width: 1200, height: 630 } as const;
/** The card's type, as the route sends it and a page's head names it. */
export const CARD_TYPE = "image/jpeg";

const MAX_VERSE = 286;
const CARD_MARK = /^[0-9a-f]{8}$/;
/** A track's or an artist's address, as the database holds it. */
const MAX_APPENDIX = 99;

export function cardPath(spec: CardSpec): string {
  const q = new URLSearchParams({ k: spec.kind });
  if (spec.kind === "chapter") q.set("n", String(spec.n));
  if (spec.kind === "verse") {
    q.set("c", String(spec.c));
    q.set("v", String(spec.v));
  }
  if ((spec.kind === "chapter" || spec.kind === "verse") && spec.t && CARD_TRANSLATIONS.has(spec.t))
    q.set("t", spec.t);
  if (spec.kind === "document") q.set("a", spec.appendix === null ? "0" : String(spec.appendix));
  if (
    spec.kind === "track" ||
    spec.kind === "artist" ||
    spec.kind === "topic" ||
    spec.kind === "work"
  )
    q.set("s", spec.slug);
  if (
    spec.kind === "community" ||
    spec.kind === "vicinity" ||
    spec.kind === "studio-file" ||
    spec.kind === "studio-collection"
  )
    q.set("s", spec.id);
  if ((spec.kind === "studio-file" || spec.kind === "studio-collection") && spec.at)
    q.set("at", spec.at);
  if (spec.kind === "studio-shelf") q.set("s", spec.shelf);
  if (spec.kind === "page") q.set("p", spec.p);
  q.set("rev", CARD_VERSION);
  return `/og?${q}`;
}

const int = (text: string | null, max: number) =>
  text !== null && /^[1-9]\d{0,2}$/.test(text) && Number(text) <= max ? Number(text) : null;

/**
 * The spec an address names, or null for anything else. The shape is checked here; whether the
 * sura, verse or appendix exists is the route's to check against the data.
 */
export function parseCard(q: URLSearchParams): CardSpec | null {
  const t = q.get("t");
  if (t !== null && !(isTranslation(t) && CARD_TRANSLATIONS.has(t))) return null;
  const lang = t ? { t } : {};
  switch (q.get("k")) {
    case "default":
      return { kind: "default" };
    case "apps":
      return { kind: "apps" };
    case "chapter": {
      const n = parseChapter(q.get("n") ?? "");
      return n && int(q.get("n"), CHAPTER_COUNT) ? { kind: "chapter", n, ...lang } : null;
    }
    case "verse": {
      const c = parseChapter(q.get("c") ?? "");
      const v = int(q.get("v"), MAX_VERSE);
      return c && v && int(q.get("c"), CHAPTER_COUNT) ? { kind: "verse", c, v, ...lang } : null;
    }
    case "track":
    case "artist":
    case "topic":
    case "work": {
      const s = q.get("s");
      return s && SLUG.test(s)
        ? { kind: q.get("k") as "track" | "artist" | "topic" | "work", slug: s }
        : null;
    }
    case "community": {
      const s = q.get("s");
      return s && COMMUNITY_ID.test(s) ? { kind: "community", id: s } : null;
    }
    case "vicinity": {
      const s = q.get("s");
      return s && VICINITY_ID.test(s) ? { kind: "vicinity", id: s } : null;
    }
    case "studio-shelf": {
      const s = q.get("s");
      return s === "recent" || isShelf(s) ? { kind: "studio-shelf", shelf: s } : null;
    }
    case "studio-file":
    case "studio-collection": {
      const s = q.get("s");
      const at = q.get("at");
      if (!s || !isUuid(s) || (at !== null && !CARD_MARK.test(at))) return null;
      return {
        kind: q.get("k") as "studio-file" | "studio-collection",
        id: s,
        ...(at ? { at } : {}),
      };
    }
    case "page": {
      const p = q.get("p");
      return isCardPage(p) ? { kind: "page", p } : null;
    }
    case "document": {
      const a = q.get("a");
      if (a === "0") return { kind: "document", appendix: null };
      const n = int(a, MAX_APPENDIX);
      return n ? { kind: "document", appendix: n } : null;
    }
    default:
      return null;
  }
}
