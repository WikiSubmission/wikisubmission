"use client";

import { TRANSLATIONS } from "@ws/quran";
import { Button, GlobeGlyph } from "@ws/ui";
import { plainState } from "../../../lib/reader/href";
import { openSettings } from "../../../lib/reader/settings";
import { useShownState } from "../../../lib/reader/shown-chapters";

/**
 * The languages the Quran is read in, first in the front's row as the app's front sets them: the globe and
 * the language by its name, with the other translations counted ("English and 2 more"), raising
 * the reader's languages (`SettingsSheet`).
 */
export function LanguagesButton() {
  const state = useShownState() ?? plainState;
  const primary = TRANSLATIONS[state.primary].label;
  const others = state.also.length;
  const label = others ? `${primary} and ${others} more` : primary;
  return (
    <Button
      variant="glass"
      className="shrink-0"
      aria-haspopup="dialog"
      aria-label={`Languages: ${label}`}
      onClick={() => openSettings("settings")}
    >
      <GlobeGlyph aria-hidden />
      {label}
    </Button>
  );
}
