import type { SearchResult } from "@ws/quran";
import { DOCUMENTS } from "../reader/href";
import type { OwnSet } from "./types";

/**
 * The Quran's word search as a staged search filters it: each set named as its filter, with its
 * count. The same on the reader's results page and the site's.
 */
export function wordTally(result: SearchResult): OwnSet[] {
  return [
    {
      id: "verses",
      label: "Verses",
      count: result.verses.total,
    },
    {
      id: "subtitles",
      label: "Subtitles",
      count: result.subtitles.total,
    },
    {
      id: "footnotes",
      label: "Footnotes",
      count: result.footnotes.total,
    },
    {
      id: "documents",
      label: DOCUMENTS.documents,
      count: result.documents.total,
    },
  ];
}
