"use client";

import { useEffect, useState } from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { RefreshGlyph } from "./icons.tsx";

/**
 * Read a readout again now, set inside the line that says when it was last read ("Updated 12:19
 * AM"): a glyph the size of that line's text, just after it. Its place is kept from the start, so
 * the line never moves; it fades in once the reading has stood a few seconds (a fresh reading needs
 * no refresh) and turns its arrows once each time it is pressed. The readout keeps itself current
 * too; this is for the reader who does not want to wait. Reduce Motion holds it still.
 */
export function RefreshButton({
  onRefresh,
  label = UI_COPY.refresh,
  after = 4000,
}: {
  onRefresh: () => void;
  label?: string;
  /** How long the reading stands before the button shows, in milliseconds. */
  after?: number;
}) {
  const [shown, setShown] = useState(false);
  const [turns, setTurns] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), after);
    return () => clearTimeout(timer);
  }, [after]);
  return (
    <button
      type="button"
      aria-label={label}
      aria-hidden={!shown}
      tabIndex={shown ? undefined : -1}
      data-shown={shown}
      className={cn("refresh-button rounded-pill hover:text-ink-1", focusRing)}
      onClick={() => {
        setTurns((n) => n + 1);
        onRefresh();
      }}
    >
      <RefreshGlyph key={turns} aria-hidden className={turns ? "refresh-turn" : undefined} />
    </button>
  );
}
