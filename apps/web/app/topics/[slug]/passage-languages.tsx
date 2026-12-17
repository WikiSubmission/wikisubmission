"use client";

import { Button, GlobeGlyph } from "@ws/ui";
import { languagesLabel } from "../../../components/reader/settings-sheet";
import type { ReaderState } from "../../../lib/reader/href";
import { openSettings } from "../../../lib/reader/settings";

/** The languages a topic's verses read in, named on the button that opens the reader's settings. */
export function PassageLanguages({ state }: { state: ReaderState }) {
  const named = languagesLabel(state, { kind: "chat" });
  return (
    <Button
      variant="glass"
      size="small"
      aria-haspopup="dialog"
      aria-label={`Languages: ${named}`}
      onClick={() => openSettings("settings")}
    >
      <GlobeGlyph aria-hidden />
      {named}
    </Button>
  );
}
