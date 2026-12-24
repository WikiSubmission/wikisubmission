"use client";

import type { ChapterSummary } from "../../lib/reader/href";
import { useShownChapters } from "../../lib/reader/shown-chapters";
import { SuraShelf } from "../book-shelves";
import { ordered, useSuraOrder } from "./sura-order";

/**
 * A shelf of suras, on the Quran's front and the home page's book row: titled in the reader's
 * language where the Quran's frame knows it (`ShownChapters`), in the order chosen at the front's
 * Chapters heading (`SuraOrderButton`).
 */
export function ShownSuraShelf({
  chapters,
  rows = 4,
}: {
  rows?: 3 | 4;
  chapters: readonly (ChapterSummary & { revelationOrder?: number | null })[];
}) {
  return <SuraShelf rows={rows} chapters={ordered(useShownChapters(chapters), useSuraOrder())} />;
}
