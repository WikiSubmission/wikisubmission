"use client";

import { type RefObject, useEffect } from "react";

/** How long the target is held in place while the page around it settles. */
const SETTLE_MS = 1200;

/**
 * Brings the linked verse, or the linked block of a document, into view once the page is ready to
 * be measured: after fonts have loaded, so the Arabic and the serif have their final heights and
 * the scroll lands on the target rather than the one after it. It scrolls whatever holds the verse, the sheet included.
 * Smooth over a short way; a verse more than two screens off lands at once, since a smooth run
 * down half of Sura 2 takes seconds. Reduce Motion always lands at once. An old `#2:255` link
 * needs none of this: the verse's id is its key, and the browser lands on it.
 *
 * The sheet may still be settling when the scroll runs: rising, showing its page, or growing its
 * bar a second row. So for a moment after, whenever the verse or the bar changes size, the verse
 * is brought back beneath the bar. The first scroll, wheel, touch, or key from the reader lets go.
 * `within` looks for the target inside one element, for a sheet whose ids the page beneath may share.
 */
export function ScrollTo({
  target,
  within,
}: {
  target: string;
  within?: RefObject<HTMLElement | null>;
}) {
  useEffect(() => {
    let cancelled = false;
    let release = () => {};
    const find = () =>
      within
        ? (within.current?.querySelector<HTMLElement>(`[id="${CSS.escape(target)}"]`) ?? null)
        : document.getElementById(target);
    const go = () => {
      if (cancelled) return;
      const el = find();
      if (!el) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const far = Math.abs(el.getBoundingClientRect().top) > window.innerHeight * 2;
      el.scrollIntoView({ behavior: reduce || far ? "auto" : "smooth", block: "start" });

      const scroller = el.closest<HTMLElement>("[data-sheet-body]");
      const bar = scroller?.closest(".page-sheet")?.querySelector<HTMLElement>(".page-sheet-bar");
      // A resize observer reports every element once as it starts watching; only changes count.
      const seen = new Set<Element>();
      const observer = new ResizeObserver((entries) => {
        const changed = entries.some((e) => seen.has(e.target) || !seen.add(e.target));
        if (changed) find()?.scrollIntoView({ behavior: "auto", block: "start" });
      });
      observer.observe(el);
      if (bar) observer.observe(bar);
      const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
      const timer = window.setTimeout(() => release(), SETTLE_MS);
      release = () => {
        observer.disconnect();
        window.clearTimeout(timer);
        for (const e of events) window.removeEventListener(e, release, true);
      };
      for (const e of events) window.addEventListener(e, release, { capture: true, passive: true });
    };
    const ready = "fonts" in document ? document.fonts.ready : Promise.resolve();
    ready.then(() => requestAnimationFrame(go));
    return () => {
      cancelled = true;
      release();
    };
  }, [target, within]);
  return null;
}
