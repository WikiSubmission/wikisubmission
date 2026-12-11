"use client";

import { DockAccessory, DockMark, DockMiniControl, DockMiniPlayer } from "@ws/reader";
import { Artwork, Button, ReciterGlyph } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { backToRecited } from "../../content/quran";
import { languageLabel, languageMark, shortName } from "../../lib/quran/recitations";
import { useRecitation, useRecitationProgress } from "./recitation";
import { RecitationSheet } from "./recitation-sheet";
import { ReciterMenu } from "./reciter-menu";

/** A sura's own page: `/quran/2`, with its number. */
const SURA_PATH = /^\/quran\/(\d{1,3})$/;

/**
 * The recitation's mini player above the dock, as the app sets it and as music's stands
 * (`DockMiniPlayer`): the sura's painting, the verse playing, and the reciter with their
 * language's letters boxed; the reciter menu, play or pause and the verse after (the verse before
 * too, on a desk); the x that stops it. A press on it opens the full player (`RecitationSheet`),
 * which holds the reciter too, and Repeat. It belongs to the frame, not a page, so it stays wherever the reader goes
 * while something plays: over a sura, and on the front page once the sheet is lowered. When
 * playing goes on into the next sura while the reader is on the sura that ended, the page goes on
 * with it. Once the reader scrolls away from the verse playing, a quiet glass button floats above
 * the player to go back to it, and to follow it again; where the verse is not on the page, it
 * opens the sura at the verse.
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
  const key = `${current.chapter}:${current.verse}`;
  const back = () => {
    if (recitation.rejoin()) return;
    const query = new URLSearchParams(window.location.search);
    for (const k of ["open", "ask"]) query.delete(k);
    query.set("verse", String(current.verse));
    router.push(`/quran/${current.chapter}?${query}`);
  };
  return (
    <>
      <DockAccessory>
        {/* The frame's, as the player is, so it stays over a raised sheet; it floats above the
            player rather than taking a row of its own, so nothing beneath it moves. */}
        <div data-dock-player="" className="relative w-full">
          {recitation.following ? null : (
            <Button
              variant="glass"
              size="small"
              onClick={back}
              className="enter absolute inset-x-0 bottom-full mx-auto mb-sm w-fit"
            >
              {backToRecited(key)}
            </Button>
          )}
          <Gliding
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
            choice={
              <ReciterMenu side="above">
                {({ open: choosing, toggle }) => (
                  <DockMiniControl
                    label="Reciter"
                    aria-haspopup="menu"
                    aria-expanded={choosing}
                    onClick={toggle}
                  >
                    <ReciterGlyph />
                  </DockMiniControl>
                )}
              </ReciterMenu>
            }
            paused={recitation.paused}
            onOpen={() => setOpen(true)}
            onToggle={recitation.toggle}
            onPrevious={() => recitation.step(-1)}
            onNext={() => recitation.step(1)}
            onStop={recitation.stop}
            stopLabel="Stop the recitation"
          />
        </div>
      </DockAccessory>
      {/* Apart from the accessory, which hides while the dock is open. */}
      <RecitationSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The mini player, its hairline redrawn every frame on its own, so nothing around it is. */
function Gliding(props: Omit<ComponentProps<typeof DockMiniPlayer>, "progress">) {
  const progress = useRecitationProgress();
  return <DockMiniPlayer {...props} progress={progress} />;
}
