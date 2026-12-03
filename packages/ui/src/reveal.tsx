"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "./cn.ts";

/**
 * Rises its content in the first time it scrolls into view (`.reveal`, in the tokens' CSS). The
 * content is in the markup and shows as it is until the page has hydrated, so where the script
 * never runs nothing stays hidden; once it has, a section below the screen waits hidden and takes
 * its entrance once, the moment any of it is in view. A one-shot entrance rather than one tied
 * to the scroll's position: a scroll flung past a section left a position-driven fade stopped
 * part of the way.
 */
export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Already in view, or above it (a reload part way down): shown, no entrance.
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.dataset.reveal = "waiting";
    const watch = new IntersectionObserver(
      (seen) => {
        if (!seen.some((s) => s.isIntersecting)) return;
        el.dataset.reveal = "shown";
        watch.disconnect();
      },
      { rootMargin: "0% 0% -8% 0%" },
    );
    watch.observe(el);
    return () => {
      watch.disconnect();
      delete el.dataset.reveal;
    };
  }, []);
  return (
    <div ref={box} className={cn("reveal", className)}>
      {children}
    </div>
  );
}
