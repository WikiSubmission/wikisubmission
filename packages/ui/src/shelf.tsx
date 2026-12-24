"use client";

import type { CSSProperties, ReactNode } from "react";
import { Children, useRef } from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { ChevronGlyph } from "./icons.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";
import { useNearViewport } from "./near-viewport.ts";
import { useScrollEdges } from "./scroll-edges.ts";

/* `regular` is the row's own density, so it adds no class. */
const SIZE = { extraLarge: "shelf-xl", large: "shelf-lg", regular: "", fit: "shelf-fit" } as const;

/**
 * One row of cards that scrolls sideways, freely, a swipe stopping where it stops. On a phone it runs to the screen's
 * edges with the next card peeking in, which says there is more. What runs past the column fades
 * out, so the column's own edge is what a heading or a button above lines up with. On a desk, where a mouse cannot
 * feel a sideways scroll, a round glyph button sits at each end that still has cards past it. The
 * size sets how many cards a width holds: `extraLarge` two wide cards whose title sits on one
 * line, `large` fewer and larger, `regular` more and smaller, so shelves of different kinds read
 * as different rows without a label. `fit` lets each card keep its own width, close together and
 * starting at the column's edge, for cards narrower than a share of the row (people's pictures).
 * `rows` lays the cards in that many rows that scroll as one, filled a row at a time in the order
 * given (the suras, 1 to 38 across the first row), the arrows at the middle of them all. With
 * `flow="column"` they fill a column at a time instead (1 to 4 down the first), for rows short
 * enough that a column reads as one glance and a swipe moves on through the order. A column
 * of list rows stands without a gap, each row padded to its height; `cards` keeps the shelf's gap
 * between a column's cards (the appendices).
 */
export function Shelf({
  label,
  size = "regular",
  rows = 1,
  flow = "row",
  cards = false,
  children,
  className,
}: {
  /** Names the row for assistive technology; nothing is drawn. */
  label: string;
  size?: keyof typeof SIZE;
  /** How many rows the cards stand in, scrolling together. */
  rows?: number;
  /** Whether several rows fill across a row at a time or down a column at a time. */
  flow?: "row" | "column";
  /** A column holds cards rather than list rows: they keep the shelf's gap between them. */
  cards?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const near = useNearViewport(row) !== null;
  const { before, after } = useScrollEdges(row, near);

  const page = (direction: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: reduce ? "auto" : "smooth" });
  };

  const arrow = (direction: 1 | -1, hidden: boolean) => (
    <button
      type="button"
      aria-label={direction === 1 ? UI_COPY.more : UI_COPY.back}
      tabIndex={-1}
      onClick={() => page(direction)}
      data-hidden={hidden}
      className={cn(
        "shelf-arrow bar-float size-hit-sm items-center justify-center rounded-pill text-ink-1",
        direction === 1 ? "shelf-arrow-end" : "shelf-arrow-start",
        focusRing,
      )}
    >
      <LiquidGlass />
      <ChevronGlyph className={direction === 1 ? undefined : "rotate-180"} />
    </button>
  );

  return (
    <section aria-label={label} className={cn("shelf relative", className)}>
      <div
        ref={row}
        data-before={before || undefined}
        data-after={after || undefined}
        className={cn(
          "shelf-row scroll-quiet",
          SIZE[size],
          rows > 1 && "shelf-rows",
          rows > 1 && flow === "column" && "shelf-rows-down",
          rows > 1 && cards && "shelf-rows-cards",
        )}
        style={
          rows > 1
            ? ({
                "--shelf-cols": Math.ceil(Children.count(children) / rows),
                "--shelf-row-count": rows,
              } as CSSProperties)
            : undefined
        }
      >
        {children}
      </div>
      {near && arrow(-1, !before)}
      {near && arrow(1, !after)}
    </section>
  );
}
