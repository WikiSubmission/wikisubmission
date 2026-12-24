"use client";

import { Button, CopyGlyph, useToast } from "@ws/ui";

/** The credit line, ready to paste beside a work that uses the file. */
export function CopyCredit({ words }: { words: string }) {
  const { toast, show } = useToast();
  return (
    <>
      <Button
        size="large"
        onClick={() =>
          void navigator.clipboard.writeText(words).then(
            () => show("Credit copied"),
            () => show("The credit could not be copied", "danger"),
          )
        }
      >
        <CopyGlyph aria-hidden />
        Copy credit
      </Button>
      {toast}
    </>
  );
}
