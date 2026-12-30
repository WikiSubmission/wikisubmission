"use client";

import { ChevronGlyph, cn, focusRing, Text, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";

/**
 * The heading over one set in the reading column: its title, a quieter figure beside it (a count,
 * a verse reference) and a chevron that folds the set away. A set of passages folds under it.
 * The chevron is in the quiet ink: folding is an affordance, not a live state, so it does not
 * spend the accent.
 *
 * The figure has a direction of its own (`dir="auto"`). The two are one run of text, and digits
 * that follow Arabic letters take their direction: after a sura's name in Persian, Urdu or Arabic
 * a key stood before the name, and a range, whose hyphen parts it into two numbers, read from the
 * right ("4-112:1" for 112:1-4).
 */
export function FoldingSection({
  title,
  meta,
  children,
}: {
  title: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <VStack as="section">
      <h2>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={cn("flex min-h-hit-sm w-full items-center justify-between gap-sm", focusRing)}
        >
          <Text as="span" font="label">
            {title}
            {meta !== undefined ? (
              <>
                {" "}
                <Text as="span" font="label" color="tertiary" className="tabular-nums" dir="auto">
                  {meta}
                </Text>
              </>
            ) : null}
          </Text>
          <ChevronGlyph
            color="tertiary"
            direction="down"
            className={cn(
              "transition-transform duration-settle motion-reduce:transition-none",
              !open && "-rotate-90",
            )}
          />
        </button>
      </h2>
      {open ? children : null}
    </VStack>
  );
}
