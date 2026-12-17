import type { ScopeId } from "@ws/db/contract";
import type { SearchSuggestion } from "./types";

/**
 * Who answers the site's search. The navbar's search glyph, Cmd or Ctrl K, and `/` call
 * `openSearch`. A page can claim search for its own field, as the Quran dock does, so search
 * inside the reader happens where the reader already looks; otherwise the site search opens.
 */
/** The key that opens search with Cmd or Ctrl held. Prompts that show the shortcut read it here. */
export const SEARCH_KEY = "K";
export const SEARCH_OPENED = "ws:open-search";

/**
 * How search is asked for. `everywhere` is the navbar's glyph and the keyboard: the site search
 * opens on everything rather than on the section a Library page rests it on, though a results
 * page still opens on its own search.
 */
export interface OpenSearch {
  everywhere?: boolean;
}

let claimed: (() => void) | null = null;
let site: ((how: OpenSearch) => void) | null = null;

/** Claims search for as long as the caller is mounted. Returns the release. */
export function claimSearch(open: () => void) {
  claimed = open;
  return () => {
    if (claimed === open) claimed = null;
  };
}

/** The site search registers itself here once, as the answer when no page has claimed search. */
export function provideSiteSearch(open: (how: OpenSearch) => void) {
  site = open;
  return () => {
    if (site === open) site = null;
  };
}

/** Opens the claimed field, or the site search. */
export function openSearch(how: OpenSearch = {}) {
  window.dispatchEvent(new Event(SEARCH_OPENED));
  if (claimed) claimed();
  else site?.(how);
}

/**
 * A page's own search in the dock, in place of the site's (the communities, found by place): its
 * prompt, what it finds as the words are typed, and what it says when nothing matches. It has no
 * scope to choose and no results page; each option is where its match lives.
 */
export interface OwnSearch {
  /** What it searches, as the reader's history keeps its searches under it (`communities`). */
  scope: string;
  placeholder: string;
  suggest: (query: string) => SearchSuggestion[];
  empty: string;
}

/**
 * A results page's search, which the site search shows while it is closed (the query and where it
 * looked, as the reader's dock names its results) and opens with, ready to change. With `own`,
 * the page's own search, which the dock opens on from its prompt; the navbar and the keyboard
 * still open on everything.
 */
export interface Resting {
  query: string;
  scope: ScopeId;
  own?: OwnSearch;
}

let resting: Resting | null = null;
const restingListeners = new Set<() => void>();

/** Rests the site search on a page's search for as long as the caller is mounted. Returns the release. */
export function restSearch(r: Resting) {
  resting = r;
  for (const l of restingListeners) l();
  return () => {
    if (resting !== r) return;
    resting = null;
    for (const l of restingListeners) l();
  };
}

export const restingSearch = () => resting;

export function subscribeResting(l: () => void) {
  restingListeners.add(l);
  return () => {
    restingListeners.delete(l);
  };
}
