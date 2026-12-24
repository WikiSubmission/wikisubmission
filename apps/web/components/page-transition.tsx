"use client";

import { site } from "@ws/site";
import { usePathname } from "next/navigation";
import { type ReactNode, type RefObject, useEffect, useRef, useState, ViewTransition } from "react";

/** Whether a page has already been drawn in this tab. */
let drawn = false;

/** When the browser last went back or forward, whose arrival keeps the place it restores. */
let poppedAt = Number.NEGATIVE_INFINITY;
if (typeof window !== "undefined")
  window.addEventListener("popstate", () => {
    poppedAt = performance.now();
  });

/** How long after a back or forward a page arriving is that page. */
const POP_MS = 1000;
/** When to check again while a streamed page settles. */
const CHECKS_MS = [0, 150, 450] as const;

/**
 * A page arrived by a link opens at its top. Next scrolls there itself, but Safari can keep the
 * page it left's place, so a work opened from far down the Library's front opened
 * at its own foot. Only while the page still stands where the last one was left (`left`), so a
 * page that goes to a place of its own (a verse, a page of a work) keeps it, and only where its
 * top is above the screen; never after a back or a forward (the browser restores those), never to
 * an anchor, and never once the reader has scrolled.
 */
function useOpenAtTop(arrived: boolean, left: number, page: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!arrived || window.location.hash || performance.now() - poppedAt < POP_MS) return;
    let moved = false;
    const move = () => {
      moved = true;
    };
    const events = ["wheel", "touchstart", "keydown"] as const;
    for (const e of events) window.addEventListener(e, move, { passive: true });
    const check = () => {
      const top = page.current?.getBoundingClientRect().top;
      const stayed = Math.abs(window.scrollY - left) < 2;
      if (!moved && stayed && top !== undefined && top < 0)
        window.scrollTo({ top: 0, behavior: "instant" });
    };
    const timers = CHECKS_MS.map((ms) => window.setTimeout(check, ms));
    return () => {
      for (const t of timers) window.clearTimeout(t);
      for (const e of events) window.removeEventListener(e, move);
    };
  }, [arrived, left, page]);
}

/** Only a segment mounting or leaving fades. Edits and filters within the page stay live. */
export function PageTransition({ children }: { children: ReactNode }) {
  const path = usePathname();
  const dashboard = path === site.dashboard || path.startsWith(`${site.dashboard}/`);
  const page = useRef<HTMLDivElement>(null);
  const [arrived] = useState(() => drawn);
  const [left] = useState(() => (typeof window === "undefined" ? 0 : window.scrollY));
  useOpenAtTop(arrived && !dashboard, left, page);
  useEffect(() => {
    drawn = true;
  }, []);
  const content = (
    <div ref={page} className="flex flex-1 flex-col">
      {children}
    </div>
  );
  if (dashboard) return content;
  return (
    <ViewTransition default="none" exit="route">
      {content}
    </ViewTransition>
  );
}
