"use client";

import { useEffect, useState } from "react";

/**
 * How far through a text the reader is, 0 to 1: how much of it has risen past the screen's foot,
 * so the end of the text at the foot reads as all of it. Read from the text's own place on the
 * screen, so it holds in a page and in the reader's sheet alike; any scroll moves it, caught as it
 * bubbles to the document. `find` names the text each time it is measured.
 */
export function useReadThrough(find: () => Element | null | undefined): number {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const text = find();
      if (!text) return;
      const { top, height } = text.getBoundingClientRect();
      const read = height > 0 ? (window.innerHeight - top) / height : 0;
      // A hundredth is finer than the ring can show.
      setProgress(Math.round(Math.min(1, Math.max(0, read)) * 100) / 100);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
    };
  }, [find]);
  return progress;
}
