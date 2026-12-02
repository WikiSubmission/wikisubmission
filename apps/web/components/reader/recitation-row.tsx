"use client";

import { DockAccessory, DockMark, DockMiniPlayer } from "@ws/reader";
import { Artwork } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { languageLabel, languageMark, shortName } from "../../lib/quran/recitations";
import { useRecitation } from "./recitation";
import { RecitationSheet } from "./recitation-sheet";

/** A sura's own page: `/quran/2`, with its number. */
const SURA_PATH = /^\/quran\/(\d{1,3})$/;

/**
 * The recitation's mini player above the dock, as the app sets it and as music's stands
 * (`DockMiniPlayer`): the sura's painting, the verse playing, and the reciter with their
 * language's letters boxed; play or pause and the verse after (the verse before too, on a desk);
 * the x that stops it. A press on it opens the full player (`RecitationSheet`), which holds the
 * reciter and Repeat. It belongs to the frame, not a page, so it stays wherever the reader goes
 * while something plays: over a sura, and on the front page once the sheet is lowered. When
 * playing goes on into the next sura while the reader is on the sura that ended, the page goes on
 * with it.
 */
export function RecitationRow() {
  const recitation = useRecitation();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();
  const current = recitation?.current;

  // On into the next sura: the page follows when it was showing the sura that ended.
  const playedIn = useRef<number | null>(null);
  useEffect(() => {
    const chapter = current?.chapter ?? null;
    const was = playedIn.current;
    playedIn.current = chapter;
    if (chapter === null || was === null || chapter === was) return;
    const on = SURA_PATH.exec(path);
    if (!on || Number(on[1]) !== was) return;
    const query = new URLSearchParams(window.location.search);
    query.delete("verse");
    const q = query.toString();
    router.push(`/quran/${chapter}${q ? `?${q}` : ""}`, { scroll: false });
  }, [current?.chapter, path, router]);

  if (!recitation?.reciter || !current) return null;
  const reciter = recitation.reciter;
  return (
    <>
      <DockAccessory>
        <DockMiniPlayer
          artwork={
            <Artwork
              src={cover("sura", current.chapter)?.src}
              seed={`sura-${current.chapter}`}
              size="small"
            />
          }
          title={`Verse ${current.chapter}:${current.verse}`}
          subtitle={shortName(reciter)}
          mark={
            <DockMark label={languageLabel(reciter.language)}>
              {languageMark(reciter.language)}
            </DockMark>
          }
          paused={recitation.paused}
          progress={recitation.progress}
          onOpen={() => setOpen(true)}
          onToggle={recitation.toggle}
          onPrevious={() => recitation.step(-1)}
          onNext={() => recitation.step(1)}
          onStop={recitation.stop}
          stopLabel="Stop the recitation"
        />
      </DockAccessory>
      {/* Apart from the accessory, which hides while the dock is open. */}
      <RecitationSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
