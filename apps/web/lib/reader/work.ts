import { noteReferences } from "@ws/quran";
import type { NoteLinks } from "@ws/reader";
import {
  appendixHref,
  BASE,
  introductionHref,
  type ReaderRoute,
  type ReaderState,
  readerHref,
  routeOf,
  verseHref,
} from "./href.ts";
import type { Overlay, Settings } from "./params.ts";

/**
 * A scripture as the reader reads it: where it lives, how its addresses read and are written,
 * which sheets it raises, what its parts are called, and the keys it leaves in the page and the
 * browser. The frame (the shell, the dock, the link rule, the sheets' names) asks the work rather
 * than the Quran, so a second scripture is a second descriptor and its own routes, not a copy of
 * the frame. The route and sheet shapes are the Quran's for now; a second work widens them where
 * it differs.
 */
export interface Work {
  /** The work's name, where the frame names it: the dock's label, a sheet with no page in it. */
  name: string;
  /** The front page. Every other route of the work is under it. */
  base: string;
  /** The route a path is; null outside the work or where it has no page. */
  routeOf: (path: string) => ReaderRoute | null;
  /** The address for a state, the inverse of `routeOf` for the path. */
  readerHref: (state: ReaderState) => string;
  /** A verse in its chapter, landing there. */
  verseHref: (state: Settings, chapter: number, verse: number) => string;
  /**
   * How a route of the work stands over its front page: `page` pushes it in under the navbar as
   * a page of its own, the navbar's second row its bar and its way back; `sheet` raises it as a
   * sheet over the front page. The sheets raised over a page (`overlays`) are sheets either way.
   */
  presentation: "page" | "sheet";
  /** The sheets the work raises; an address naming another kind opens none for it. */
  overlays: ReadonlySet<Overlay["kind"]>;
  /** What its parts are called, as the bars, the dock and the tray name them. */
  labels: {
    /** Before a chapter's number: "Sura 2". */
    chapter: string;
    /** Every chapter as a page: "Suras". */
    chapters: string;
    /** A count of chapters, one and many: "114 suras". */
    counted: readonly [string, string];
    /** Before a verse's key: "Verse 2:255". */
    verse: string;
  };
  /** A verse's element id in the page, as `@ws/reader` writes it. */
  anchor: (chapter: number, verse: number) => string;
  /** What its keys in the browser's storage start with. */
  storage: string;
  /**
   * Where a footnote's references lead, for `NoteLinksContext`. The reader's link rule raises
   * each as a sheet over what is open; a plain address stands behind each for a reader without
   * the frame.
   */
  noteLinks: (state: Settings) => NoteLinks;
}

/** The Quran. Every value here is a wire value: its paths, ids and keys are in shared links. */
export const quranWork: Work = {
  name: "Quran",
  base: BASE,
  routeOf,
  readerHref,
  verseHref,
  presentation: "page",
  overlays: new Set(["verse", "root", "sura", "document", "chat", "bookmarks", "history"]),
  labels: {
    chapter: "Sura",
    chapters: "Suras",
    counted: ["sura", "suras"],
    verse: "Verse",
  },
  // Its bare key, so an old `#2:255` link still lands.
  anchor: (chapter, verse) => `${chapter}:${verse}`,
  storage: "ws.quran",
  noteLinks: (state) => ({
    references: noteReferences,
    verse: (chapter, verse) => verseHref(state, chapter, verse),
    appendix: (n) => appendixHref(state, n),
    introduction: () => introductionHref(state),
  }),
};

/**
 * Every work the site reads, by the id a server component hands the frame: a descriptor holds
 * functions, which cannot cross from the server to the client, so the layout names its work.
 */
export const WORKS = { quran: quranWork } as const satisfies Record<string, Work>;
export type WorkId = keyof typeof WORKS;

/** Any address in a work, the routes it has and those it does not. */
export const inWork = (work: Work, path: string) =>
  path === work.base || path.startsWith(`${work.base}/`);
