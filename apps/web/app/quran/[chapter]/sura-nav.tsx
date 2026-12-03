"use client";

import { SheetTitlePicker } from "@ws/reader";
import { useEffect, useRef } from "react";
import { useHistory } from "../../../components/history/history";
import { useRecitation } from "../../../components/reader/recitation";
import { SuraListen } from "../../../components/reader/sura-listen";
import { useVerseInView } from "../../../components/reader/verse-in-view";
import { LISTEN_PARAM } from "../../../lib/quran/recitations";
import type { ChapterSummary, ReaderState } from "../../../lib/reader/href";
import { ChapterList } from "../_explore/chapter-list";

/** How many suras read lately head the list, as the app keeps them. */
const RECENT = 8;

/**
 * The sura's name in the sheet's bar, as the app's reader titles it: "Sura 2" with a chevron, and
 * beneath it a ring of how far through the sura the reader is after its name and the verse
 * reached ("The Heifer · 40/286"). A press opens the suras in a menu beneath it, those read lately
 * first, on the open sura's row; the rows are links, so the reader's frame keeps them in the sheet.
 * Play stands in the sheet's toolbar (`SuraListen`).
 */
export function SuraNav({
  state,
  chapter,
  verses,
  chapters,
}: {
  state: ReaderState;
  chapter: number;
  /** The sura's count of verses, for the progress. */
  verses: number;
  chapters: ChapterSummary[];
}) {
  const at = useVerseInView(chapter, verses) ?? 1;
  const recitation = useRecitation();
  const visits = useHistory()?.visits;
  // A link that asks to listen (`?listen`, the home page's Listen) starts the sura's recitation
  // from its first verse as the page opens, then the mark leaves the address so a reload does not
  // start it again. A browser that will not play before a press leaves it paused in the player.
  const listened = useRef(false);
  useEffect(() => {
    if (listened.current || !recitation?.reciters.length) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(LISTEN_PARAM)) return;
    listened.current = true;
    recitation.play(chapter, 1);
    url.searchParams.delete(LISTEN_PARAM);
    window.history.replaceState(window.history.state, "", url);
  }, [recitation, chapter]);
  // The suras read lately, the latest first, each once, to head the list, as the app's does.
  const recent = [
    ...new Set((visits ?? []).filter((v) => v.kind === "chapter").map((v) => Number(v.ref))),
  ]
    .slice(0, RECENT)
    .flatMap((n) => chapters.filter((c) => c.number === n));
  const name = chapters.find((c) => c.number === chapter)?.title ?? "";
  return (
    <>
      <SuraListen chapter={chapter} at={at} />
      <SheetTitlePicker
        title={`Sura ${chapter}`}
        caption={`${name} · ${at}/${verses}`}
        progress={at / verses}
        progressLabel={`Verse ${at} of ${verses}`}
        label={`Sura ${chapter}, ${name}, verse ${at} of ${verses}. Choose a sura`}
        menuLabel="Suras"
      >
        {(close) => (
          <ChapterList
            chapters={chapters}
            state={state}
            selected={chapter}
            recent={recent}
            onChoose={close}
          />
        )}
      </SheetTitlePicker>
    </>
  );
}
