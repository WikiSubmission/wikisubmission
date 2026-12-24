"use client";

import { Button, PersonGlyph, useToast } from "@ws/ui";

/** Credit is asked for: a press copies the line to give, ready to paste beside a work. */
export function CreditPill({ words }: { words: string }) {
  const { toast, show } = useToast();
  return (
    <>
      <Button
        size="small"
        variant="glass"
        title="Copy the credit"
        aria-label="Credit required. Copy the credit"
        onClick={() =>
          void navigator.clipboard.writeText(words).then(
            () => show("Credit copied"),
            () => show("The credit could not be copied", "danger"),
          )
        }
      >
        <PersonGlyph aria-hidden className="size-icon-sm" />
        Credit required
      </Button>
      {toast}
    </>
  );
}
