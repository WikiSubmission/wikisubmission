"use client";

import { DockAccessory, DockProgress, DockStepper } from "@ws/reader";
import { PickerButton, Sheet } from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { useHistory } from "../../../components/history/history";
import { useRecitation } from "../../../components/reader/recitation";
import { SuraListen } from "../../../components/reader/sura-listen";
import { useVerseInView } from "../../../components/reader/verse-in-view";
import { useVerseSelection } from "../../../components/reader/verse-selection";
import { LISTEN_PARAM } from "../../../lib/quran/recitations";
import type { ChapterSummary, ReaderState } from "../../../lib/reader/href";
import { ChapterList } from "../_explore/chapter-list";

/** How many suras read lately head the list, as the app keeps them. */
const RECENT = 8;

/**
 * The steps to the neighboring suras above the dock, as the documents keep theirs: the open sura
 * as one selection between them, led by a ring of how far through it the reader is, which opens the chapters in a sheet to swap it, those read lately first. The steps and
 * the rows are links, so the reader's frame keeps them in the sheet. Play stands in the sheet's
 * toolbar (`SuraListen`); while a recitation plays the frame's player (RecitationRow) takes the
 * row's place.
 */
export function SuraNav({
  state,
  chapter,
  verses,
  chapters,
  previousHref,
  nextHref,
}: {
  state: ReaderState;
  chapter: number;
  /** The sura's count of verses, for the progress. */
  verses: number;
  chapters: ChapterSummary[];
  previousHref?: string | undefined;
  nextHref?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const at = useVerseInView(chapter, verses) ?? 1;
  const list = useRef<HTMLDivElement>(null);
  const recitation = useRecitation();
  const selection = useVerseSelection();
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
  // The sheet opens on the open sura's row in the whole book, centered, rather than at the top of
  // the list or on its row under Recent. The sheet's own effect has opened its dialog by now, since
  // a child's effects run first.
  useEffect(() => {
    if (open)
      [...(list.current?.querySelectorAll("[aria-current=page]") ?? [])]
        .find((row) => !row.closest("[data-recent]"))
        ?.scrollIntoView({ block: "center" });
  }, [open]);
  // The suras read lately, the latest first, each once, to head the list, as the app's does.
  const recent = [
    ...new Set((visits ?? []).filter((v) => v.kind === "chapter").map((v) => Number(v.ref))),
  ]
    .slice(0, RECENT)
    .flatMap((n) => chapters.filter((c) => c.number === n));
  const listen = <SuraListen chapter={chapter} at={at} />;
  // While a recitation plays, the frame's player row holds this place (RecitationRow), and while
  // verses are chosen, what can be done with them (VerseSelection).
  if ((recitation?.reciter && recitation.current) || selection?.selecting) return listen;
  return (
    <>
      {listen}
      <DockAccessory>
        <DockStepper
          label="Suras"
          previousHref={previousHref}
          nextHref={nextHref}
          // A step with nowhere to go keeps the stepper's own name rather than naming Sura 0 or 115.
          {...(previousHref ? { previousLabel: `Sura ${chapter - 1}` } : {})}
          {...(nextHref ? { nextLabel: `Sura ${chapter + 1}` } : {})}
        >
          <PickerButton
            aria-haspopup="dialog"
            aria-label={`Sura ${chapter}, verse ${at} of ${verses}. Choose a sura`}
            onClick={() => setOpen(true)}
          >
            <DockProgress progress={at / verses} label={`Verse ${at} of ${verses}`} />
            Sura {chapter}
          </PickerButton>
        </DockStepper>
        <Sheet open={open} onClose={() => setOpen(false)} title="Suras">
          <div ref={list}>
            <ChapterList
              chapters={chapters}
              state={state}
              selected={chapter}
              recent={recent}
              onChoose={() => setOpen(false)}
            />
          </div>
        </Sheet>
      </DockAccessory>
    </>
  );
}
