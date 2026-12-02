"use client";

import { GlobeGlyph } from "@ws/ui";
import type { Place, ReaderState } from "../../lib/reader/href";
import { openSettings } from "../../lib/reader/settings";
import { languagesLabel } from "./settings-sheet";
import { useSheetMenu } from "./sheet-menu";
import { useSelectItem } from "./verse-selection";

/**
 * What a results sheet puts in its menu: Languages, naming what the verses read in, the settings a
 * sura keeps in its row of modes opened whole; and where verses were found, Select verses. Draws
 * nothing itself.
 */
export function ResultsMenu({
  state,
  place,
  verses,
}: {
  state: ReaderState;
  place: Place;
  /** Verses were found, to choose from. */
  verses: boolean;
}) {
  useSheetMenu("languages", [
    {
      id: "languages",
      title: "Languages",
      subtitle: languagesLabel(state, place),
      glyph: <GlobeGlyph aria-hidden />,
      onSelect: () => openSettings("settings"),
    },
  ]);
  useSelectItem(verses);
  return null;
}
