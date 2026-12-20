"use client";

import { GlobeGlyph } from "@ws/ui";
import type { Place, ReaderState } from "../../lib/reader/href";
import { openSettings } from "../../lib/reader/settings";
import { languagesLabel } from "./settings-sheet";
import { useSheetMenu } from "./sheet-menu";
import { useSelectItem } from "./verse-selection";

/**
 * What a results sheet puts in its menu: Languages, naming what the verses read in, the settings a
 * sura keeps in its row of modes opened whole; and where anything was found, Select results, which
 * chooses verses, subtitles, footnotes, the appendices' passages and every other kind together.
 * Draws nothing itself.
 */
export function ResultsMenu({
  state,
  place,
  choices,
}: {
  state: ReaderState;
  place: Place;
  /** Anything was found, to choose from. */
  choices: boolean;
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
  // A set of passages named outright holds verses alone.
  useSelectItem(choices, place.kind === "passages" ? "Select verses" : "Select results");
  return null;
}
