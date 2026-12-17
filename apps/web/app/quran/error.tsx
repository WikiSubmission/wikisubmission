"use client";

import * as Sentry from "@sentry/nextjs";
import { Button, ButtonLink } from "@ws/ui";
import { FAILED_TITLE, PAGE_RETRY_LINE, TRY_AGAIN } from "../../content/errors";
import { chaptersHref, plainState } from "../../lib/reader/href";
import { usePageRetry } from "../../lib/use-page-retry";
import { SheetState } from "./_shell/sheet-state";

/**
 * Keep the front page, bar and dock in place so the reader can try again or lower the sheet.
 */
export default function ReaderError({ error }: { error: Error & { digest?: string } }) {
  const tryAgain = usePageRetry(error, Sentry.captureException);
  return (
    <SheetState
      title={FAILED_TITLE}
      line={PAGE_RETRY_LINE}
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
