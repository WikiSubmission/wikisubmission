"use client";

import {
  Artwork,
  cn,
  GlyphButton,
  InfoGlyph,
  Menu,
  Option,
  OptionHeading,
  OptionList,
  Pill,
} from "@ws/ui";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { ABOUT_RECITER } from "../../content/quran";
import { byLanguage, languageLabel, reciterPicture, shortName } from "../../lib/quran/recitations";
import { useRecitation } from "./recitation";
import { readRecorded } from "./reciter-sheet";

/**
 * Every recitation by language, hung from whatever control opens it: the full player's reciter
 * button and the mini player's glyph. Each language once, in the order it first comes, its voices
 * beneath in theirs, as the app's menu gathers them (`ReciterChoices`). A voice chosen takes up the
 * verse playing from its start, and in a language the reader does not show it turns that language
 * on in the reader's settings (`choose` of `useRecitation`). The voice reciting is the live row
 * (an Option's `live`): the accent wash, as the track playing takes in a list of them, and its
 * check in the accent. Beside each voice an info glyph raises that reciter's own sheet
 * (`ReciterSheet`) and chooses nothing.
 */
export function ReciterMenu({
  side,
  children,
}: {
  /** Where the menu hangs: above a control at the foot of the screen. */
  side?: "above" | "below";
  /** The control, told whether the menu is open and how to open or close it. */
  children: (menu: { open: boolean; toggle: () => void }) => ReactNode;
}) {
  const recitation = useRecitation();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const reciter = recitation?.reciter;
  // What the voices in progress have recorded is read as the menu opens, so a sheet opens whole.
  const offered = recitation?.reciters;
  useEffect(() => {
    if (!open || !offered) return;
    for (const r of offered) if (r.in_progress) void readRecorded(r.id);
  }, [open, offered]);
  if (!recitation || !reciter) return null;
  // Once one has a picture they all stand beside one, so the names keep a line.
  const pictured = recitation.reciters.some((r) => r.picture_path);

  return (
    <>
      {/* A button takes no ref; the menu hangs from the span around it. */}
      <span ref={anchor} className="inline-flex min-w-0">
        {children({ open, toggle: () => setOpen((o) => !o) })}
      </span>
      <Menu
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        aria-label="Recitations"
        {...(side ? { side } : {})}
      >
        <OptionList role="group" aria-label="Recitations">
          {byLanguage(recitation.reciters).map(([language, voices]) => (
            <Fragment key={language}>
              <OptionHeading>{languageLabel(language)}</OptionHeading>
              {voices.map((r) => (
                // The row is two presses: the voice, and after it the way to what it holds. The
                // wash is the row's, so it runs under both, and the voice's own ground stays
                // clear: the accent's on the voice reciting, the pointer's on the rest.
                <div
                  key={r.id}
                  className={cn(
                    "flex items-center pe-xs",
                    r.id === reciter.id ? "bg-accent-wash" : "hover-wash",
                  )}
                >
                  <Option
                    className="min-w-0 flex-1 bg-transparent hover:bg-transparent"
                    {...(pictured
                      ? {
                          leading: (
                            <Artwork
                              src={reciterPicture(recitation.backend, r)}
                              seed={r.id}
                              size="small"
                            />
                          ),
                        }
                      : {})}
                    title={
                      r.in_progress ? (
                        // The name and a pill on one line, as the app's menu sets them, the pill at
                        // its regular size, as the app's stands beside a name: the small one left
                        // the name towering over it. A screen reader hears "Tina, in progress".
                        <span className="inline-flex flex-wrap items-center gap-xs">
                          {shortName(r)}
                          <span className="sr-only">, </span>
                          <Pill tone="outline">In progress</Pill>
                        </span>
                      ) : (
                        shortName(r)
                      )
                    }
                    subtitle={shortName(r) === r.name ? undefined : r.name}
                    selected={r.id === reciter.id}
                    live={r.id === reciter.id}
                    onClick={() => {
                      recitation.choose(r.id);
                      setOpen(false);
                    }}
                  />
                  <GlyphButton
                    aria-label={ABOUT_RECITER.label(shortName(r))}
                    onClick={() => {
                      setOpen(false);
                      recitation.about(r.id);
                    }}
                  >
                    <InfoGlyph />
                  </GlyphButton>
                </div>
              ))}
            </Fragment>
          ))}
        </OptionList>
      </Menu>
    </>
  );
}
