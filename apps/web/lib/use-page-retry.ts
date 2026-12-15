"use client";

import { useEffect, useState } from "react";
import { isStaleBuild, reloadStaleBuild } from "./stale-build";

/**
 * The nearest boundary catches the error, so each one needs the same recovery. Hide the message
 * while the tab reloads. If the automatic reload is blocked, Try again can still load the whole
 * page on request. Asking the server for the segment alone would keep the old code in the tab.
 */
export function usePageRetry(error: Error, retry: () => void, report?: (error: Error) => void) {
  const stale = isStaleBuild(error);
  const [reloading, setReloading] = useState(stale);
  useEffect(() => {
    console.error(error);
    report?.(error);
    setReloading(reloadStaleBuild(error));
  }, [error, report]);
  if (reloading) return null;
  return stale ? () => window.location.reload() : retry;
}
