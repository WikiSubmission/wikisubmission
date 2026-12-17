"use client";

import * as Sentry from "@sentry/nextjs";
import { Button, ButtonLink } from "@ws/ui";
import { PageState } from "../components/page-state";
import { FAILED_TITLE, PAGE_RETRY_LINE, TRY_AGAIN } from "../content/errors";
import { usePageRetry } from "../lib/use-page-retry";

export default function ErrorBoundary({ error }: { error: Error & { digest?: string } }) {
  const tryAgain = usePageRetry(error, Sentry.captureException);
  return (
    <PageState
      title={FAILED_TITLE}
      line={PAGE_RETRY_LINE}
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
