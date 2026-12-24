"use client";

import { type RefObject, useEffect, useState } from "react";

interface ScrollEdges {
  /** More lies before the row's start. */
  before: boolean;
  /** More lies past the row's end. */
  after: boolean;
}

/**
 * Which ends of a sideways row have more past them, kept as it scrolls, as it resizes, and as its
 * children come, go or change size. A row's own width rarely changes when it gains a chip, so the
 * children are watched too, including the ones that arrive after it mounts.
 */
export function useScrollEdges(ref: RefObject<HTMLElement | null>, active = true): ScrollEdges {
  const [edges, setEdges] = useState<ScrollEdges>({ before: false, after: false });
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const measure = () => {
      const before = el.scrollLeft > 1;
      const after = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges((e) => (e.before === before && e.after === after ? e : { before, after }));
    };
    // ResizeObserver delivers the first measurement after layout, including for a cached page.
    el.addEventListener("scroll", measure, { passive: true });
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    for (const child of el.children) sizes.observe(child);
    const children = new MutationObserver((changes) => {
      for (const change of changes)
        for (const node of change.addedNodes) if (node instanceof Element) sizes.observe(node);
      measure();
    });
    children.observe(el, { childList: true });
    return () => {
      el.removeEventListener("scroll", measure);
      sizes.disconnect();
      children.disconnect();
    };
  }, [ref, active]);
  return edges;
}
