"use client";

import { useEffect, useState } from "react";
import { localDay, untilTomorrow } from "../../../../lib/daily/days";

/**
 * The reader's today, their own calendar's: null until the page is in the browser, then the day,
 * read again just past midnight and whenever the tab is shown again, since a hidden tab's timers
 * are held back. A tab left open overnight moves on to the new day.
 */
export function useToday(): string | null {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      setToday(localDay());
      clearTimeout(timer);
      // A second past midnight, so the clock has turned when it reads again.
      timer = setTimeout(check, untilTomorrow() + 1000);
    };
    const onShow = () => {
      if (document.visibilityState === "visible") check();
    };
    check();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, []);
  return today;
}
