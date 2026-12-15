"use client";

import * as Sentry from "@sentry/nextjs";
import { Button, ButtonLink } from "@ws/ui";
import { PageState } from "../components/page-state";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../content/errors";
import { usePageRetry } from "../lib/use-page-retry";

/**
 * When a page fails to render, show its reference if the server sent one. Try again asks the
 * server for the page again, since redrawing the same response would repeat the failure.
 */
export default function ErrorBoundary({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const tryAgain = usePageRetry(error, retry, Sentry.captureException);
  if (!tryAgain) return null;
  return (
    <PageState
      title={FAILED_TITLE}
      line={RETRY_LINE}
      actions={
        <>
          <Button onClick={tryAgain}>{TRY_AGAIN}</Button>
          <ButtonLink href="/" variant="glass">
            Front page
          </ButtonLink>
        </>
      }
      note={error.digest ? `Reference ${error.digest}` : undefined}
    />
  );
}
