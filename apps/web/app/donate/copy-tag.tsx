"use client";

import { CheckGlyph, CopyGlyph, GlyphButton } from "@ws/ui";
import { useState } from "react";

/** Copies a tag to type into a bank's app; says so by the check in the accent for a moment. */
export function CopyTag({ tag, label }: { tag: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <GlyphButton
      aria-label={label}
      className="size-hit-xs"
      onClick={() =>
        void navigator.clipboard
          .writeText(tag)
          .then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
          // A browser that refuses the clipboard leaves the tag on the row to read.
          .catch(() => {})
      }
    >
      {copied ? <CheckGlyph color="accent" /> : <CopyGlyph color="tertiary" />}
    </GlyphButton>
  );
}
