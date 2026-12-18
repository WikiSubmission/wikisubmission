"use client";

import {
  type FocusEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";

/** How long the pointer rests before a glance shows, as the system's tooltips wait. */
const REST_MS = 450;

/**
 * When a glance at an element shows, the rule a Tooltip and a card's glance share: after the
 * pointer rests on it, or at once when the keyboard brings focus to it. A press, the pointer
 * leaving, focus moving on or Escape puts it away, and a touch never shows it, since a touch
 * presses. The caller sets `anchor` and `on` on the element and draws a Popover while `open`.
 */
export function useGlance<T extends HTMLElement>(): {
  anchor: RefObject<T | null>;
  open: boolean;
  on: {
    onPointerEnter: (e: PointerEvent<T>) => void;
    onPointerLeave: () => void;
    onPointerDown: () => void;
    onFocus: (e: FocusEvent<T>) => void;
    onBlur: () => void;
  };
} {
  const anchor = useRef<T>(null);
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
  return {
    anchor,
    open,
    on: {
      onPointerEnter: (e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setOpen(true), REST_MS);
      },
      onPointerLeave: hide,
      onPointerDown: hide,
      onFocus: (e) => {
        if (e.target.matches(":focus-visible")) setOpen(true);
      },
      onBlur: hide,
    },
  };
}
