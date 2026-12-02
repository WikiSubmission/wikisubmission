"use client";

import { ChevronGlyph, cn, focusRing, Text, VStack } from "@ws/ui";
import { type ReactNode, useState } from "react";

/**
 * The heading over one set in the reading column: its title, a quieter figure beside it (a count,
 * a verse reference) and a chevron that folds the set away. A set of passages folds under it.
 * The chevron is in the quiet ink: folding is an affordance, not a live state, so it does not
 * spend the accent.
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
                <Text as="span" font="label" color="tertiary" className="tabular-nums">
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
