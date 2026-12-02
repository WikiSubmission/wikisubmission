"use client";

import { useEffect, useRef, useState } from "react";

/** Words a second at the least, so an answer that arrives steadily reads at a calm pace. */
const PACE = 40;
/** Whatever has arrived is shown within about this many seconds, so the text never lags far behind. */
const CATCH_UP = 0.6;

const WORD = /\S+\s*/g;

/**
 * Where the text stands `n` words on from `at`. While more is coming, a last word with nothing
 * after it may be only its first letters, so it waits: shown whole, it never grows in place or
 * jumps to the next line.
 */
function advance(text: string, at: number, n: number, more: boolean): number {
  WORD.lastIndex = at;
  let end = at;
  for (let i = 0; i < n; i++) {
    const m = WORD.exec(text);
    if (!m) return more ? end : text.length;
    const stop = m.index + m[0].length;
    if (more && stop === text.length && !/\s$/.test(m[0])) return end;
    end = stop;
  }
  return end;
}

const wordsIn = (text: string) => text.match(/\S+/g)?.length ?? 0;

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Text that arrives in bursts, shown a word at a time at a pace that follows it: steady when it
 * comes steadily, quicker when a burst leaves more waiting, never far behind. Text that was
 * already whole when it mounted (`live` false) is shown whole; text that grows on from what was
 * shown keeps its place, and text that changes under it starts again. With reduced motion it is
 * shown as it comes. Returns how much to show.
 */
export function useUnfurled(text: string, live: boolean): string {
  const [end, setEnd] = useState(() => (live ? 0 : text.length));
  const at = useRef(end);
  const before = useRef(text);
  const latest = useRef(text);
  latest.current = text;
  const coming = useRef(live);
  coming.current = live;
  // One loop runs while the text is behind, however many bursts arrive meanwhile.
  const frame = useRef(0);

  useEffect(() => {
    if (!text.startsWith(before.current.slice(0, at.current))) at.current = 0;
    at.current = Math.min(at.current, text.length);
    before.current = text;
    if (reducedMotion()) at.current = text.length;
    setEnd(at.current);
    // Already running, or nothing more it may show yet.
    if (frame.current || advance(text, at.current, 1, live) === at.current) return;
    let last = performance.now();
    let owed = 0;
    const step = (now: number) => {
      const t = latest.current;
      const behind = wordsIn(t.slice(at.current));
      owed += ((now - last) / 1000) * Math.max(PACE, behind / CATCH_UP);
      last = now;
      const n = Math.floor(owed);
      if (n > 0) {
        owed -= n;
        at.current = advance(t, at.current, n, coming.current);
        setEnd(at.current);
      }
      // Caught up with all it may show: the loop rests until more arrives or the answer ends.
      const waiting = advance(t, at.current, 1, coming.current) > at.current;
      frame.current = waiting ? requestAnimationFrame(step) : 0;
    };
    frame.current = requestAnimationFrame(step);
  }, [text, live]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return text.slice(0, Math.min(end, text.length));
}
