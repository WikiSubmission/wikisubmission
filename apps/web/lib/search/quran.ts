import { EXAMPLES } from "../../content/search";
import { browserQuran } from "../quran/browser";
import {
  type AppendixSummary,
  type ChapterSummary,
  plainState,
  searchHref,
  toAppendixSummaries,
  toChapterSummaries,
} from "../reader/href";
import { suggestionsFor } from "../reader/suggestions";
import { defineTarget } from "./types";

interface QuranLists {
  chapters: ChapterSummary[];
  appendices: AppendixSummary[];
}

/**
 * The Quran as a search target: its suras, verses, introduction and appendices. It reads a query
 * as the reader's dock does (`suggestionsFor`), from outside any sura, in English.
 */
export const quranTarget = defineTarget<QuranLists>({
  // The Quran's search scope, so its suggestions are offered in Scripture as in Everything.
  id: "scripture",
  label: "Quran",
  placeholder: "Words, 2:255, a sura, or an appendix",
  examples: EXAMPLES,
  load: async () => {
    const quran = browserQuran();
    const [chapters, appendices] = await Promise.all([
      quran.chapters("english"),
      quran.appendices(),
    ]);
    return { chapters: toChapterSummaries(chapters), appendices: toAppendixSummaries(appendices) };
  },
  suggest: (query, { chapters, appendices }) => {
    const all = suggestionsFor(query, plainState, chapters, appendices);
    // With no search among them, the query named a place (a verse key, a sura number, an
    // appendix by number): those lead. Otherwise the site search offers its own search first.
    return all.some((s) => s.kind === "search")
      ? { exact: [], related: all.filter((s) => s.kind !== "search") }
      : { exact: all, related: [] };
  },
  resultsHref: (query) => searchHref(plainState, query),
});
