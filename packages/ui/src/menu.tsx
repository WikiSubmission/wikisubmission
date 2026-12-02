"use client";

import { type ReactNode, type RefObject, useEffect, useId, useRef } from "react";
import { Popover, type PopoverProps } from "./popover.tsx";

export interface MenuProps {
  /** The control that opened it; the menu hangs from its leading edge, beneath it when there is room. */
  anchor: RefObject<HTMLElement | null> | HTMLElement | null;
  open: boolean;
  /** Escape, a press outside, focus leaving, or a choice made: the caller closes it. */
  onClose: () => void;
  /** Names the set: "Order". */
  "aria-label": string;
  side?: PopoverProps["side"];
  /** Hung from the control's trailing edge, for a control at the end of a row. */
  trailing?: boolean;
  /** As wide as the control, flush with it: the account menu above the account bar. */
  fit?: boolean;
  /** As wide as a status line, for settings whose names and values need room beside switches. */
  wide?: boolean;
  children: ReactNode;
}

/**
 * A few choices in a small card beside the control that opened it, as the system's menus float
 * from a button: the card surface at the card corner, the choices an OptionList inside it. It takes
 * the focus as it opens and hands it back as it closes; the arrow keys move it through the choices
 * and round, Home and End to the first and the last. Escape, a press outside, or Tab leaving it
 * closes it, and Escape closes nothing beneath it. Never a sheet: a sheet is for a set worth a page, this is for two to six.
 */
/** What the arrow keys step through: the choices that can take the focus. */
const CHOICES = 'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

/** Where an arrow key already means something: a field's caret, a radio group's choice. */
const KEEPS_ARROWS = 'input, textarea, select, [contenteditable="true"], [role="radiogroup"]';

/** The choice an arrow key, Home or End moves to from `at` (-1 when none has the focus). */
function step(key: string, at: number, count: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowDown") return at < 0 ? 0 : (at + 1) % count;
  if (key === "ArrowUp") return at < 0 ? count - 1 : (at - 1 + count) % count;
  return null;
}

export function Menu({
  anchor,
  open,
  onClose,
  side = "below",
  trailing = false,
  fit = false,
  wide = false,
  children,
  ...rest
}: MenuProps) {
  const id = useId();
  const opener = useRef<Element | null>(null);
  // Held in a ref so a caller's inline arrow does not re-run the effect, which would move the focus.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const card = document.getElementById(id);
    const from = () => (anchor && "current" in anchor ? anchor.current : anchor);
    const inside = (target: EventTarget | null) =>
      target instanceof Node && Boolean(card?.contains(target) || from()?.contains(target));
    card?.querySelector<HTMLElement>("button, a, [tabindex]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // The menu's own: a dock or a sheet beneath it stays open.
        e.preventDefault();
        e.stopPropagation();
        close.current();
        return;
      }
      const target = e.target;
      if (!card || !(target instanceof Element) || !card.contains(target)) return;
      if (target.closest(KEEPS_ARROWS)) return;
      const choices = Array.from(card.querySelectorAll<HTMLElement>(CHOICES));
      const next = step(e.key, choices.indexOf(target as HTMLElement), choices.length);
      if (next === null || !choices.length) return;
      e.preventDefault();
      choices[next]?.focus();
    };
    const onPress = (e: PointerEvent) => {
      if (!inside(e.target)) close.current();
    };
    // Tab past the last choice, or anything else that takes the focus away, closes it. Focus that
    // falls back to something holding the menu is a press inside it: Safari focuses no button a
    // press lands on, so it gives the focus to the nearest focusable ancestor (a sheet), and closing
    // then would drop the press before its click. A press outside closes it on its own (onPress).
    const onFocus = (e: FocusEvent) => {
      const target = e.target;
      if (inside(target) || (target instanceof Node && card && target.contains(card))) return;
      close.current();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPress, true);
    document.addEventListener("focusin", onFocus, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPress, true);
      document.removeEventListener("focusin", onFocus, true);
      // The focus goes back to the opener only from the menu itself, or from nowhere once the card
      // is gone; focus Tab already took somewhere else stays there.
      const now = document.activeElement;
      const back = opener.current;
      if (now && now !== document.body && !card?.contains(now)) return;
      if (back instanceof HTMLElement && document.contains(back)) back.focus();
    };
  }, [open, anchor, id]);

  return (
    <Popover
      anchor={anchor}
      open={open}
      side={side}
      alignment={trailing ? "trailing" : "leading"}
      interactive
      fit={fit}
      id={id}
      role="dialog"
      className={wide ? "menu menu-wide" : "menu"}
      {...rest}
    >
      {children}
    </Popover>
  );
}
