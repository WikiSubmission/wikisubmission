"use client";

import { EllipsisGlyph, GlyphButton, Menu, Option, OptionList, TrashGlyph } from "@ws/ui";
import { type ComponentProps, useRef, useState } from "react";

export interface MoreItem {
  title: string;
  /** Takes something away: the danger ink and a bin, last. */
  destructive?: boolean;
  onSelect: () => void;
}

/**
 * What is done to a thing seldom, or cannot be undone, behind an ellipsis, so it neither leads the
 * page nor stands as a button of its own: glass at the end of a section's heading, plain in a row.
 */
export function MoreMenu({
  label,
  variant,
  items,
}: {
  /** "More for these files". */
  label: string;
  variant?: ComponentProps<typeof GlyphButton>["variant"];
  items: readonly MoreItem[];
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <span ref={anchor} className="inline-flex shrink-0">
        <GlyphButton
          {...(variant ? { variant } : {})}
          aria-label={label}
          title="More"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <EllipsisGlyph />
        </GlyphButton>
      </span>
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label={label} trailing>
        <OptionList>
          {items.map(({ title, destructive, onSelect }) => (
            <Option
              key={title}
              title={title}
              {...(destructive ? { destructive, leading: <TrashGlyph aria-hidden /> } : {})}
              onClick={() => {
                setOpen(false);
                onSelect();
              }}
            />
          ))}
        </OptionList>
      </Menu>
    </>
  );
}
