"use client";

import { SuraShelf } from "../../../components/book-shelves";
import type { ChapterSummary } from "../../../lib/reader/href";
import { useShownChapters } from "../../../lib/reader/shown-chapters";

/** The front page's shelf of suras, titled in the reader's language (`ShownChapters`). */
export function ShownSuraShelf({ chapters }: { chapters: readonly ChapterSummary[] }) {
  return <SuraShelf chapters={useShownChapters(chapters)} />;
}
