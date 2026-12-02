"use client";

import * as Sentry from "@sentry/nextjs";
import { Button, ButtonLink } from "@ws/ui";
import { useEffect } from "react";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../../content/errors";
import { chaptersHref, plainState } from "../../lib/reader/href";
import { SheetState } from "./_shell/sheet-state";

/**
 * When what is open in the sheet fails: a sura, a search, a document, the chat. It renders
 * inside the sheet, so the front page beneath, the bar and the dock stay where they were and the
 * reader can try the same thing again or lower the sheet. The root boundary is for the rest of
 * the site. Try again asks the server afresh (`retry`): the failure is most often a read it made,
 * and only re-rendering what it sent would show the same failure.
 */
export default function ReaderError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    // This boundary catches before the root one, which would otherwise report it.
    Sentry.captureException(error);
  }, [error]);
  return (
    <SheetState
      title={FAILED_TITLE}
      line={RETRY_LINE}
      actions={
        <>
          <Button onClick={retry}>{TRY_AGAIN}</Button>
          <ButtonLink href={chaptersHref(plainState)} variant="glass">
            All suras
          </ButtonLink>
        </>
      }
      note={error.digest ? `Reference ${error.digest}` : undefined}
    />
  );
}
