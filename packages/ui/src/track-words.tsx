"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "./cn.ts";

/**
 * A track row's words: the title over its subtitle, the badge beside the title where both fit
 * whole. Where the title needs the whole line, the badge leads the line beneath.
 */
export function TrackWords({
  title,
  subtitle,
  badge,
  live,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  live: boolean;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const [below, setBelow] = useState(false);

  useEffect(() => {
    const words = box.current;
    const text = name.current;
    if (!words || !text) return;
    const measure = () => {
      const by = mark.current;
      if (!by?.parentElement) return setBelow(false);
      const gap = parseFloat(getComputedStyle(by.parentElement).columnGap) || 0;
      setBelow(text.scrollWidth + gap + by.offsetWidth > words.clientWidth);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(words);
    watch.observe(text);
    return () => watch.disconnect();
  }, []);

  const pill = badge ? (
    <span ref={mark} className="flex shrink-0">
      {badge}
    </span>
  ) : null;
  return (
    <span ref={box} className="flex min-w-0 flex-1 flex-col">
      <span className="flex min-w-0 items-center gap-xs">
        <span ref={name} className={cn("text-label truncate", live ? "text-accent" : "text-ink-1")}>
          {title}
        </span>
        {below ? null : pill}
      </span>
      {subtitle || (below && pill) ? (
        <span className="flex min-w-0 items-center gap-xs">
          {below ? pill : null}
          <span className="text-caption truncate text-ink-3">{subtitle}</span>
        </span>
      ) : null}
    </span>
  );
}
