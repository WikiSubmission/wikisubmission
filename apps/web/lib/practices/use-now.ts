"use client";

import { useEffect, useState } from "react";

/**
 * The time now, null until the page is in the browser so the server and the first paint never
 * disagree, then kept current every second and on returning to the tab.
 */
export function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = setInterval(update, 1000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  return now;
}
