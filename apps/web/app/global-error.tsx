"use client";

import "./globals.css";
import * as Sentry from "@sentry/nextjs";
import { Button, GlyphSprite } from "@ws/ui";
import { useEffect, useState } from "react";
import { PageState } from "../components/page-state";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../content/errors";
import { isStaleBuild, reloadStaleBuild } from "../lib/stale-build";

/**
 * When the root layout itself fails, so neither the navbar nor the page could render. It stands in
 * for the whole document, so it carries its own html and body and the site's styles, and offers
 * the one thing worth trying: `retry`, which asks the server for the page again. A file of the
 * site's code that did not load loads the page whole instead, as the page's own boundary does.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const [reloading, setReloading] = useState(() => isStaleBuild(error));
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
    setReloading(reloadStaleBuild(error));
  }, [error]);
  if (reloading) {
    return (
      <html lang="en">
        <body />
      </html>
    );
  }
  return (
    <html lang="en">
      <body>
        <GlyphSprite />
        <PageState
          title={FAILED_TITLE}
          line={RETRY_LINE}
          actions={<Button onClick={retry}>{TRY_AGAIN}</Button>}
          note={error.digest ? `Reference ${error.digest}` : undefined}
        />
      </body>
    </html>
  );
}
