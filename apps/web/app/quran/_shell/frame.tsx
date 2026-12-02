import type { ReactNode } from "react";
import {
  getAppendices,
  getChapters,
  toAppendixSummaries,
  toChapterSummaries,
} from "../../../lib/quran";
import type { Place, ReaderState } from "../../../lib/reader/href";
import { ReaderPlace } from "./reader-shell";

/**
 * A Quran page's wrapper: it tells the frame where the page is and hands the dock the sura and
 * appendix lists, in the primary language, to suggest from. The content renders in the sheet.
 * Pages pass their state, their place, and their content; nothing about the frame is repeated in
 * them. The fetches are request-deduped, so a page that also needs the lists pays once.
 */
export async function QuranFrame({
  state,
  place,
  children,
}: {
  state: ReaderState;
  place: Place;
  children?: ReactNode;
}) {
  const [chapters, appendices] = await Promise.all([getChapters(state.primary), getAppendices()]);
  return (
    <>
      <ReaderPlace
        place={place}
        state={state}
        chapters={toChapterSummaries(chapters)}
        appendices={toAppendixSummaries(appendices)}
      />
      {children}
    </>
  );
}
