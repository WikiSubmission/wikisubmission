"use client";

import { FOOTNOTE_MARK } from "@ws/quran";
import { Verse } from "@ws/reader";
import { verseBookmark } from "../lib/bookmarks";
import { keyOf } from "../lib/daily";
import { browserQuran } from "../lib/quran/browser";
import { plainState } from "../lib/reader/href";
import { verseCopy } from "../lib/reader/selection";
import { verseView } from "../lib/reader/verse-view";
import { useAsync } from "../lib/use-async";
import { BookmarkToggle } from "./bookmarks/bookmark-toggle";
import { CopyVerse } from "./reader-sheets/verse-parts";

/**
 * A verse a study leans on, as the reader draws a verse quoted out of its place: the verse's own
 * card (`Verse` on the card surface), its full key heading it with Copy and Bookmark, the
 * translation, the Arabic beneath and its footnotes, read in the browser by its key. Until the
 * verse arrives, and where it cannot be read, the card holds the words the study quotes, so the
 * read never stands empty and nothing jumps as the rest fills in. The day's cards set their
 * verses with it too.
 */
export function StudyVerse({
  verseKey,
  quoted = "",
}: {
  verseKey: string;
  /** The words a study quotes, held until the verse is read; a card's verse has none. */
  quoted?: string;
}) {
  const at = keyOf(verseKey);
  const read = useAsync(at ? `study-verse:${verseKey}:${plainState.primary}` : null, async () => {
    if (!at) return null;
    const [v] = await browserQuran().verses(
      { chapter: at.chapter, verse: at.verse },
      plainState.primary,
    );
    return v ?? null;
  });
  const v = read.state === "done" ? read.value : null;
  if (!v)
    return (
      <Verse
        surface="card"
        anchor={false}
        verseKey={verseKey}
        number={at?.verse ?? 0}
        text={quoted}
        showArabic={false}
      />
    );
  return (
    <Verse
      {...verseView(v)}
      surface="card"
      anchor={false}
      number={v.verse}
      footnoteMark={FOOTNOTE_MARK}
      showArabic={plainState.arabic}
      showTransliteration={plainState.translit}
      actions={
        <>
          <CopyVerse text={verseCopy(v, plainState)} verseKey={v.key} />
          <BookmarkToggle target={verseBookmark(v.chapter, v.verse)} name={`verse ${v.key}`} />
        </>
      }
    />
  );
}
