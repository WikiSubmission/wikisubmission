"use client";

import { Button, CopyGlyph } from "@ws/ui";
import { useState } from "react";

/**
 * Copies an address whole, a place's beside the ways to open it in maps or a page's beside the
 * way to see it; the words say Copied for a moment once it is on the clipboard. `label` names
 * what is copied where it is not a place's address ("Copy URL").
 */
export function CopyAddress({
  address,
  size = "regular",
  label = "Copy address",
}: {
  address: string;
  size?: "small" | "regular";
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="glass"
      size={size}
      onClick={() =>
        void navigator.clipboard
          .writeText(address)
          .then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
          // A browser that refuses the clipboard leaves the address on the page to select.
          .catch(() => {})
      }
    >
      <CopyGlyph aria-hidden />
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </Button>
  );
}
