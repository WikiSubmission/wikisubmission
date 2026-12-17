"use client";

import { BookGlyph, ListGlyph, Segmented, SegmentedItem } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { type ReaderState, suraHref } from "../../lib/reader/href";
import { READER_MODES, type ReaderMode, saveMode } from "../../lib/reader/params";
import { holdPlace } from "./hold-place";

/**
 * The sura's modes as one segmented control, each with its glyph (a list for Verses, the open
 * book for Reading) and its name. On a phone the names stand alone, the glyphs left out so the
 * row fits beside the language and Show (the glyphs had stood alone there, the names hidden). A mode is an address, like
 * a language, and the switch is the system's own, its lens moving to the choice as it is pressed;
 * choosing one notes the verse in view, and the page in the new mode puts that verse
 * back where it was on screen. The choice is kept, so the next sura opened plain opens in it. In a
 * sheet, `onChoose` takes the place of the address: the sheet changes its own layout and leaves the
 * page beneath as it is.
 */
/** Each mode's glyph, as the app's menu draws them. */
const GLYPHS: Record<ReaderMode, typeof ListGlyph> = {
  verses: ListGlyph,
  reading: BookGlyph,
};

export function ModeSwitch({
  state,
  selected,
  chapter,
  verses,
  onChoose,
}: {
  state: ReaderState;
  /** The mode on screen: the address's, else the one kept, else the default. */
  selected: ReaderMode;
  chapter: number;
  verses: number;
  onChoose?: (mode: ReaderMode) => void;
}) {
  const router = useRouter();
  const [, turn] = useTransition();
  // The choice shows at once, and the page follows it.
  const [chosen, setChosen] = useOptimistic(selected);
  const at = (mode: ReaderMode) => suraHref({ ...state, mode }, chapter);
  return (
    <Segmented aria-label="Reading mode">
      {READER_MODES.map((m) => {
        const choose = () => {
          saveMode(m.id);
          holdPlace(chapter, verses);
          if (onChoose) onChoose(m.id);
          else
            turn(() => {
              setChosen(m.id);
              router.push(at(m.id), { scroll: false });
            });
        };
        const Glyph = GLYPHS[m.id];
        const label = (
          <span key={m.id} className="inline-flex items-center gap-xs">
            <Glyph aria-hidden className="max-md:hidden" />
            <span>{m.label}</span>
          </span>
        );
        return (
          <SegmentedItem
            key={m.id}
            as="button"
            selected={m.id === chosen}
            onPointerEnter={() => {
              if (!onChoose) router.prefetch(at(m.id));
            }}
            onClick={choose}
            aria-label={m.label}
          >
            {label}
          </SegmentedItem>
        );
      })}
    </Segmented>
  );
}
