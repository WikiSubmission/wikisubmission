"use client";

import { BookGlyph, ListGlyph, Segmented, SegmentedItem } from "@ws/ui";
import { type ReaderState, suraHref } from "../../lib/reader/href";
import { READER_MODES, type ReaderMode, saveMode } from "../../lib/reader/params";
import { holdPlace } from "./hold-place";

/**
 * The sura's modes as one segmented control, each with its glyph (a list for Verses, the open
 * book for Reading) and its name. On a phone the names stand alone, the glyphs left out so the
 * row fits beside the language and Show (the glyphs had stood alone there, the names hidden). Each is a link, so a mode is an address like a
 * language; choosing one notes the verse in view, and the page in the new mode puts that verse
 * back where it was on screen. The choice is kept, so the next sura opened plain opens in it. In a
 * sheet, `onChoose` takes the place of the link: the sheet changes its own layout and leaves the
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
  return (
    <Segmented aria-label="Reading mode">
      {READER_MODES.map((m) => {
        const choose = () => {
          saveMode(m.id);
          holdPlace(chapter, verses);
          onChoose?.(m.id);
        };
        const Glyph = GLYPHS[m.id];
        const label = (
          <span key={m.id} className="inline-flex items-center gap-xs">
            <Glyph aria-hidden className="max-md:hidden" />
            <span>{m.label}</span>
          </span>
        );
        return onChoose ? (
          <SegmentedItem
            key={m.id}
            as="button"
            selected={m.id === selected}
            onClick={choose}
            aria-label={m.label}
          >
            {label}
          </SegmentedItem>
        ) : (
          <SegmentedItem
            key={m.id}
            href={suraHref({ ...state, mode: m.id }, chapter)}
            scroll={false}
            selected={m.id === selected}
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
