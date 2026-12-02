"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** How often the page reads again while a job is queued or running. */
const EVERY_MS = 4000;

/**
 * Reads the page again every few seconds while any job is live, so a queued job is seen to start
 * and finish without a reload, and stops once none is. A hidden tab is not read.
 */
export function Poll({ live }: { live: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [live, router]);
  return null;
}
