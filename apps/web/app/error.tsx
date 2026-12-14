"use client";

import * as Sentry from "@sentry/nextjs";
import { Button, ButtonLink } from "@ws/ui";
import { useEffect, useState } from "react";
import { PageState } from "../components/page-state";
import { FAILED_TITLE, RETRY_LINE, TRY_AGAIN } from "../content/errors";
import { isStaleBuild, reloadStaleBuild } from "../lib/stale-build";

/**
 * When a page fails to render. It says so plainly and offers the one thing worth trying, which
 * is the same request again: `retry` reads the page from the server again, where `reset` would
 * only redraw what already failed. The digest is the only handle support has on a production
 * failure, so it is shown. A file of the site's code that did not load, as after a deploy, loads
 * the page whole instead (`lib/stale-build.ts`), showing nothing meanwhile; the message stands only
 * if that has just been tried.
 */
export default function ErrorBoundary({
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
  if (reloading) return null;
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
