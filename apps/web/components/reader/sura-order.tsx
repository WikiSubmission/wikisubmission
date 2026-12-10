"use client";

import { GlyphButton, Menu, Option, OptionList, SortGlyph } from "@ws/ui";
import { useRef, useState, useSyncExternalStore } from "react";

/** The order the front's suras stand in: the book's, or as they were revealed. */
export type SuraOrder = "standard" | "revelation";

/** Kept in this browser, as the app keeps it on the phone (`ws.quran.order`). */
const KEY = "ws.quran.order";
const listeners = new Set<() => void>();

const read = (): SuraOrder => {
  try {
    return localStorage.getItem(KEY) === "revelation" ? "revelation" : "standard";
  } catch {
    return "standard";
  }
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
};

function choose(order: SuraOrder) {
  try {
    localStorage.setItem(KEY, order);
  } catch {
    // A browser that keeps nothing still turns the shelf for this visit.
  }
  for (const l of listeners) l();
}

/** The order chosen; the server draws the book's, and the browser turns it once it has arrived. */
export const useSuraOrder = () => useSyncExternalStore(subscribe, read, () => "standard" as const);

/** The suras in `order`; in revelation order, any without one last, in the book's. */
export function ordered<T extends { number: number; revelationOrder?: number | null }>(
  chapters: readonly T[],
  order: SuraOrder,
): T[] {
  if (order === "standard") return [...chapters];
  const at = (c: T) => c.revelationOrder ?? Number.MAX_SAFE_INTEGER;
  return [...chapters].sort((a, b) => at(a) - at(b) || a.number - b.number);
}

const CHOICES: { order: SuraOrder; title: string }[] = [
  { order: "standard", title: "Standard Order" },
  { order: "revelation", title: "Revelation Order" },
];

/**
 * The suras' order as a menu at the very trailing end of the Chapters heading, after the list
 * glyph, as the app's (`SuraOrderMenu`): the book's order or as revealed.
 */
export function SuraOrderButton() {
  const order = useSuraOrder();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  return (
    <>
      <span ref={anchor} className="inline-flex shrink-0">
        <GlyphButton
          variant="glass"
          aria-label={`Order: ${order === "standard" ? "Standard" : "Revelation"}`}
          title="Order"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <SortGlyph aria-hidden />
        </GlyphButton>
      </span>
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} trailing aria-label="Order">
        <OptionList>
          {CHOICES.map((c) => (
            <Option
              key={c.order}
              title={c.title}
              selected={order === c.order}
              onClick={() => {
                choose(c.order);
                setOpen(false);
              }}
            />
          ))}
        </OptionList>
      </Menu>
    </>
  );
}
