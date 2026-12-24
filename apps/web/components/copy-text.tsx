"use client";

import { CheckGlyph, CopyGlyph, GlyphButton } from "@ws/ui";
import { useState } from "react";

/**
 * Copies a row's value, a tag to type into a bank's app or an address to paste into mail, at the
 * row's trailing edge; says so by the check in the accent for a moment. It floats in glass, which
 * gives under a press; `plain` is for one among a row's other bare glyphs.
 */
export function CopyText({
  text,
  label,
  variant = "glass",
}: {
  text: string;
  label: string;
  variant?: "plain" | "glass";
}) {
  const [copied, setCopied] = useState(false);
  return (
    <GlyphButton
      aria-label={label}
      variant={variant}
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
      {copied ? (
        <CheckGlyph color="accent" />
      ) : (
        <CopyGlyph color={variant === "glass" ? "primary" : "tertiary"} />
      )}
    </GlyphButton>
  );
}
