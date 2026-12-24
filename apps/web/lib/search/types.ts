/**
 * What site search is made of. A target is one body of material that can be searched: the Quran
 * today, the Bible and the media library as they land. Each knows how to read a query as it is
 * typed and where its full results live; the site search asks every target and shows them
 * together, and a search in a scope (Everything by default) reaches every body of material at once.
 */

import type { PlaceId } from "./places";

/** One option offered as a query is typed. */
export interface SearchSuggestion {
  id: string;
  /** The name: the words, "The Heifer", "Verse 84:3", "The Myth of Intercession". */
  label: string;
  /** Where it is or what it does: "Everything", "In Media", "Sura 2", "Appendix 8". */
  meta: string;
  /**
   * Picks the glyph. A new target adds its kinds here; `ask` hands the words to SubmissionAI,
   * `word` searches the one word whole, in quotes.
   */
  kind:
    | "search"
    | "word"
    | "sura"
    | "verse"
    | "document"
    | "ask"
    | "community"
    | "group"
    | "place"
    | "artist"
    | "track"
    | "footage"
    | "picture";
  /** Which of the site's own places, for its glyph. */
  place?: PlaceId;
  href: string;
}

/** What a target makes of a query. */
export interface TargetSuggestions {
  /**
   * What the query names outright, such as a verse key or a sura number: offered before the
   * search itself, and what Enter chooses.
   */
  exact: SearchSuggestion[];
  /** What the words match by name: suras, documents. Offered after the search. */
  related: SearchSuggestion[];
}

export interface SearchTarget<Context = unknown> {
  /**
   * The search scope it belongs to (`scripture` for the Quran), where its suggestions are offered
   * besides Everything; an id no scope has (`site`) speaks in Everything alone.
   */
  id: string;
  /** Its name in the scope: "Quran". */
  label: string;
  /** What its search covers, for the field's placeholder when it is the only target. */
  placeholder: string;
  /** Queries worth trying, shown before anything is typed. */
  examples: readonly string[];
  /** Loads what suggesting needs (the sura list, the appendices), once per page. */
  load: () => Promise<Context>;
  suggest: (query: string, context: Context) => TargetSuggestions;
  /** Its full results for a query. */
  resultsHref: (query: string) => string;
}

/**
 * A target as the registry holds it: its context is its own business. Suggest receives whatever
 * the target's own load returned.
 */
export const defineTarget = <C>(target: SearchTarget<C>): SearchTarget => ({
  ...target,
  suggest: (query, context) => target.suggest(query, context as C),
});

/** One of a page's own sets of results, as its filter names it ("Verses") and counts it. */
export interface OwnSet {
  id: string;
  label: string;
  count: number;
}
