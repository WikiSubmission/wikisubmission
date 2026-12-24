"use client";

import { EllipsisGlyph, GlyphButton, Menu, Option, OptionList, TrashGlyph } from "@ws/ui";
import { type ComponentProps, useRef, useState } from "react";

export interface MoreItem {
  title: string;
  /** What choosing it means, under its title. */
  subtitle?: string;
  /** Takes something away: the danger ink and a bin, last. */
  destructive?: boolean;
  onSelect: () => void;
}

/** What can be done to a thing, hung from the control that opens it. */
export function ActsMenu({
  label,
  items,
  ...menu
}: {
  label: string;
  items: readonly MoreItem[];
} & Pick<ComponentProps<typeof Menu>, "anchor" | "open" | "onClose" | "trailing">) {
  return (
    <Menu {...menu} aria-label={label}>
      <OptionList>
        {items.map(({ title, subtitle, destructive, onSelect }) => (
          <Option
            key={title}
            title={title}
            {...(subtitle ? { subtitle } : {})}
            {...(destructive ? { destructive, leading: <TrashGlyph aria-hidden /> } : {})}
            onClick={() => {
              menu.onClose();
              onSelect();
            }}
          />
        ))}
      </OptionList>
    </Menu>
  );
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
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <EllipsisGlyph />
        </GlyphButton>
      </span>
      <ActsMenu
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        label={label}
        items={items}
        trailing
      />
    </>
  );
}
