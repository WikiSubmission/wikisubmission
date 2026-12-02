"use client";

import * as Sentry from "@sentry/nextjs";
import { Button, ButtonLink } from "@ws/ui";
import { useEffect } from "react";
import { PageState } from "../components/page-state";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../content/errors";

/**
 * When a page fails to render. It says so plainly and offers the one thing worth trying, which
 * is the same request again: `retry` reads the page from the server again, where `reset` would
 * only redraw what already failed. The digest is the only handle support has on a production
 * failure, so it is shown.
 */
export default function ErrorBoundary({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
  }, [error]);
  return (
    <PageState
      title={FAILED_TITLE}
      line={RETRY_LINE}
      actions={
        <>
          <Button onClick={retry}>{TRY_AGAIN}</Button>
          <ButtonLink href="/" variant="glass">
            Front page
          </ButtonLink>
        </>
      }
      note={error.digest ? `Reference ${error.digest}` : undefined}
    />
  );
}
