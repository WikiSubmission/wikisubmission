"use client";

import "./globals.css";
import * as Sentry from "@sentry/nextjs";
import { Button, GlyphSprite } from "@ws/ui";
import { PageState } from "../components/page-state";
import { FAILED_TITLE, PAGE_RETRY_LINE, TRY_AGAIN } from "../content/errors";
import { usePageRetry } from "../lib/use-page-retry";

/**
 * When the root layout fails, this boundary supplies the document and the site styles itself.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const tryAgain = usePageRetry(error, Sentry.captureException);
  return (
    <html lang="en">
      <body>
        <GlyphSprite />
        <PageState
          title={FAILED_TITLE}
          line={PAGE_RETRY_LINE}
          actions={<Button onClick={tryAgain}>{TRY_AGAIN}</Button>}
          note={error.digest ? `Reference ${error.digest}` : undefined}
        />
      </body>
    </html>
  );
}
