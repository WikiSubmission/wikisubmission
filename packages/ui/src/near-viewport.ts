"use client";

import { type RefObject, useEffect, useState } from "react";

/** Start preparing a drawing or shelf before it scrolls into view. Keep the original mount
 * time so an entrance that would have finished off screen doesn't play on a later scroll. */
export function useNearViewport(ref: RefObject<Element | null>) {
  const [born, setBorn] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const start = performance.now();
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        setBorn(start);
      },
      { rootMargin: "100% 0%" },
    );
    near.observe(element);
    return () => near.disconnect();
  }, [ref]);
  return born;
}
