"use client";

import type { ReactNode } from "react";
import { useGlance } from "./glance.ts";
import { Popover } from "./popover.tsx";

/**
 * A control's name in a small capsule of the floating glass beneath it, as the system names a
 * toolbar's glyphs: after the pointer rests on it, or at once when the keyboard brings focus to
 * it. A press, the pointer leaving, or Escape puts it away, and a touch never shows it
 * (`useGlance`). The control keeps its own `aria-label`, so the capsule is for the eye alone.
 */
export function Tooltip({
  label,
  inline = false,
  children,
}: {
  label: string;
  /** Inline in a line of text (a footnote's number), keeping the line's baseline. */
  inline?: boolean;
  children: ReactNode;
}) {
  const { anchor, open, on } = useGlance<HTMLSpanElement>();
  return (
    <>
      {/* The control inside is what is operated; the span only listens. */}
      <span ref={anchor} className={inline ? "inline" : "inline-flex"} {...on}>
        {children}
      </span>
      <Popover anchor={anchor} open={open} side="below" className="glance rounded-pill">
        <span aria-hidden className="text-caption block px-sm py-xs text-ink-1">
          {label}
        </span>
      </Popover>
    </>
  );
}
