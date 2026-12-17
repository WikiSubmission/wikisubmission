"use client";

import { GlyphButton, Menu, Option, OptionList, SortGlyph } from "@ws/ui";
import { useRef, useState } from "react";
import { useKeptChoice } from "../../lib/use-kept-choice";

/** The order the front's suras stand in: the book's, or as they were revealed. */
export type SuraOrder = "standard" | "revelation";

const ORDERS = ["standard", "revelation"] as const;

/** The order chosen, kept in this browser as the app keeps it on the phone (`ws.quran.order`). */
const useOrdering = () => useKeptChoice<SuraOrder>("ws.quran.order", ORDERS);

/** The order chosen; the server draws the book's, and the browser turns it once it has arrived. */
export const useSuraOrder = () => useOrdering()[0];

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
  const [order, choose] = useOrdering();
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
