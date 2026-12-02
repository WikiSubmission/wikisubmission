"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Popover } from "./popover.tsx";

/** How long the pointer rests before the name shows, as the system's tooltips wait. */
const REST_MS = 450;

/**
 * A control's name in a small capsule of the floating glass beneath it, as the system names a
 * toolbar's glyphs: after the pointer rests on it, or at once when the keyboard brings focus to
 * it. A press, the pointer leaving, or Escape puts it away, and a touch never shows it. The control
 * keeps its own `aria-label`, so the capsule is for the eye alone.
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
  const anchor = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the control inside is what is operated; this only listens */}
      <span
        ref={anchor}
        className={inline ? "inline" : "inline-flex"}
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setOpen(true), REST_MS);
        }}
        onPointerLeave={hide}
        onPointerDown={hide}
        onFocus={(e) => {
          if (e.target.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={hide}
      >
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
