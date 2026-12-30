"use client";

import { isTranslation } from "@ws/quran";
import {
  Artwork,
  GlyphButton,
  InfoGlyph,
  Menu,
  Option,
  OptionHeading,
  OptionList,
  Pill,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { ABOUT_RECITER } from "../../content/quran";
import { byLanguage, languageLabel, reciterPicture, shortName } from "../../lib/quran/recitations";
import { readerStateFrom, withSettings } from "../../lib/reader/href";
import { useAddressSearch } from "../../lib/reader/overlay";
import { quranQuery } from "../../lib/reader/params";
import { useRecitation } from "./recitation";
import { readRecorded } from "./reciter-sheet";

/**
 * Every recitation by language, hung from whatever control opens it: the full player's reciter
 * button and the mini player's glyph. Each language once, in the order it first comes, its voices
 * beneath in theirs, as the app's menu gathers them (`ReciterChoices`). A voice chosen takes up the
 * verse playing from its start (`useRecitation`), and in a language the reader does not show it
 * turns that language on in the reader's settings, as the app does: a Persian reciter brings the
 * Persian in beneath the verses, an Arabic one the Arabic. Only on the reader's own pages, whose
 * address holds its settings. Beside each voice an info glyph raises that reciter's own sheet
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
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const languages = readerStateFrom(quranQuery(new URLSearchParams(useAddressSearch())));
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

  const choose = (id: string, language: string) => {
    recitation.choose(id);
    if (!window.location.pathname.startsWith("/quran")) return;
    const { primary } = languages;
    const next =
      language === "arabic"
        ? languages.arabic
          ? null
          : { ...languages, arabic: true }
        : isTranslation(language) && language !== primary && !languages.also.includes(language)
          ? { ...languages, also: [...languages.also, language] }
          : null;
    if (next)
      router.replace(withSettings(`${window.location.pathname}${window.location.search}`, next), {
        scroll: false,
      });
  };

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
                // wash under the pointer is the row's, so it runs under both.
                <div key={r.id} className="hover-wash flex items-center pe-xs">
                  <Option
                    className="min-w-0 flex-1 hover:bg-transparent"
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
                    onClick={() => {
                      choose(r.id, r.language);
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
