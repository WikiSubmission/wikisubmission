"use client";

import { TRANSLATIONS } from "@ws/quran";
import { Button, GlobeGlyph } from "@ws/ui";
import { plainState } from "../../lib/reader/href";
import { openSettings } from "../../lib/reader/settings";
import { useShownState } from "../../lib/reader/shown-chapters";

/**
 * The languages the Quran is read in, first in the Quran front's row and in the Final Testament's
 * on the home page, as the app's Quran tab and Explore set them: the
 * globe and each language by its two letters, the one read first ("EN · FA"), raising the
 * reader's languages (`SettingsSheet`). The plain words ("English and 2 more") outgrew a phone's
 * row; the label says them whole to a screen reader.
 */
export function LanguagesButton() {
  const state = useShownState() ?? plainState;
  const shown = [state.primary, ...state.also];
  const marks = shown.map((id) => TRANSLATIONS[id].lang.toUpperCase()).join(" · ");
  const names = shown.map((id) => TRANSLATIONS[id].label).join(", ");
  return (
    <Button
      variant="glass"
      className="shrink-0"
      aria-haspopup="dialog"
      aria-label={`Languages: ${names}`}
      onClick={() => openSettings("settings")}
    >
      <GlobeGlyph aria-hidden />
      {marks}
    </Button>
  );
}
