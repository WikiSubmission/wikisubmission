"use client";

import { useEffect } from "react";
import { recoverPage, reloadPage } from "./stale-build";

/** A router refresh retains the failed JavaScript. A manual retry always replaces the document. */
export function usePageRetry(error: Error, report?: (error: Error) => void) {
  useEffect(() => {
    console.error(error);
    report?.(error);
    recoverPage(error);
  }, [error, report]);
  return reloadPage;
}
