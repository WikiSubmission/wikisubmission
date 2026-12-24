"use client";

import { GlyphButton, PlusGlyph } from "@ws/ui";
import type { ComponentProps } from "react";

/**
 * A section's own Add: a plus in the accent on a round of glass, as the arrows of a row are, at the
 * trailing end of the section's heading. It adds to that section alone. Its words are its name
 * aloud and under the pointer. While a section is empty, its Add stands there in words instead.
 */
export function SectionAdd({
  label,
  ...rest
}: { label: string } & Pick<
  ComponentProps<"button">,
  "onClick" | "disabled" | "aria-haspopup" | "aria-expanded"
>) {
  return (
    <GlyphButton variant="glass" aria-label={label} title={label} {...rest}>
      <PlusGlyph color="accent" className="size-5" />
    </GlyphButton>
  );
}
