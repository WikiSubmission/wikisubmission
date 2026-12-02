"use client";

import { PageSheetActions, PageSheetButton } from "@ws/reader";
import { PauseGlyph, PlayGlyph } from "@ws/ui";
import { shortName } from "../../lib/quran/recitations";
import { useRecitation } from "./recitation";

/**
 * Play in a sura's sheet toolbar, where a recitation is published: it recites the sura from the
 * verse in view, as the app's Listen does in its bar, and pauses it while it plays here. The sura's
 * page and the sura raised as a sheet both carry it. Nothing outside the reader, which has no player.
 */
export function SuraListen({ chapter, at }: { chapter: number; at: number }) {
  const recitation = useRecitation();
  if (!recitation?.reciter) return null;
  const here = recitation.current?.chapter === chapter;
  const playing = here && !recitation.paused;
  return (
    <PageSheetActions>
      <PageSheetButton
        aria-label={
          playing
            ? "Pause"
            : here
              ? "Resume"
              : `Recite from verse ${chapter}:${at}, ${shortName(recitation.reciter)}`
        }
        onClick={() =>
          here
            ? recitation.toggle()
            : recitation.play(chapter, at === 1 && chapter !== 1 && chapter !== 9 ? 0 : at)
        }
      >
        {playing ? <PauseGlyph /> : <PlayGlyph />}
      </PageSheetButton>
    </PageSheetActions>
  );
}
