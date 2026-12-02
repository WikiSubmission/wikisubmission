"use client";

import { Contents } from "@ws/ui";
import { type MouseEvent, useEffect, useState } from "react";

/**
 * The contents of a document, following the reader: the section whose heading has passed under
 * the bars is the current one, the last when the page is scrolled to its foot. A plain click
 * scrolls to the heading and focuses it; a modified click is the browser's.
 */
export function DocumentContents({
  items,
}: {
  items: ReadonlyArray<{ id: string; title: string }>;
}) {
  const [selected, setSelected] = useState(items[0]?.id ?? "");

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = items[0]?.id ?? "";
      for (const item of items) {
        const section = document.getElementById(item.id);
        if (!section) continue;
        const margin = Number.parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
        if (section.getBoundingClientRect().top <= margin + 1) current = item.id;
      }
      const foot = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1;
      setSelected(foot ? (items.at(-1)?.id ?? current) : current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);

  const follow = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const section = document.getElementById(id);
    const heading = document.getElementById(`${id}-title`);
    if (!section || !heading) return;
    event.preventDefault();
    window.history.pushState(null, "", `#${id}`);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heading.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: reduce ? "instant" : "smooth", block: "start" });
  };

  return <Contents items={items} selected={selected} onFollow={follow} />;
}
