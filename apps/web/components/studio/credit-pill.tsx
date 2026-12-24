"use client";

import { focusRing, PersonGlyph, Pill, useToast } from "@ws/ui";

/** Credit is asked for: a press copies the line to give, ready to paste beside a work. */
export function CreditPill({ words }: { words: string }) {
  const { toast, show } = useToast();
  return (
    <>
      <button
        type="button"
        title="Copy the credit"
        aria-label="Credit required. Copy the credit"
        className={`rounded-pill ${focusRing}`}
        onClick={() =>
          void navigator.clipboard.writeText(words).then(
            () => show("Credit copied"),
            () => show("The credit could not be copied", "danger"),
          )
        }
      >
        <Pill tone="outline" className="hover-tint">
          <PersonGlyph aria-hidden className="size-icon-sm" />
          Credit required
        </Pill>
      </button>
      {toast}
    </>
  );
}
