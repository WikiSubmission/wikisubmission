"use client";

import { CheckGlyph, CopyGlyph, GlyphButton } from "@ws/ui";
import { useState } from "react";

/**
 * Copies a row's value, a tag to type into a bank's app or an address to paste into mail, at the
 * row's trailing edge; says so by the check in the accent for a moment.
 */
export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <GlyphButton
      aria-label={label}
      className="size-hit-xs"
      onClick={() =>
        void navigator.clipboard
          .writeText(text)
          .then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
          // A browser that refuses the clipboard leaves the value on the row to read.
          .catch(() => {})
      }
    >
      {copied ? <CheckGlyph color="accent" /> : <CopyGlyph color="tertiary" />}
    </GlyphButton>
  );
}
