"use client";

import * as Sentry from "@sentry/nextjs";
import { Button, ButtonLink } from "@ws/ui";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../../content/errors";
import { chaptersHref, plainState } from "../../lib/reader/href";
import { usePageRetry } from "../../lib/use-page-retry";
import { SheetState } from "./_shell/sheet-state";

/**
 * Keep the front page, bar and dock in place so the reader can try again or lower the sheet.
 */
export default function ReaderError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const tryAgain = usePageRetry(error, retry, Sentry.captureException);
  if (!tryAgain) return null;
  return (
    <SheetState
      title={FAILED_TITLE}
      line={RETRY_LINE}
      actions={
        <>
          <Button onClick={tryAgain}>{TRY_AGAIN}</Button>
          <ButtonLink href={chaptersHref(plainState)} variant="glass">
            All suras
          </ButtonLink>
        </>
      }
      note={error.digest ? `Reference ${error.digest}` : undefined}
    />
  );
}
