"use client";

import { useEffect, useRef, useState } from "react";
import { useLiquidGlass } from "./liquid-glass.tsx";

/**
 * The lens of a segmented control with links or buttons: the chosen fill lifts into clear
 * glass, bends and magnifies the segments it passes, and settles on the new choice. It can be
 * dragged as well as sent. It draws only while every segment fits the track, since a set that
 * scrolls would cut the lens at its edge. A set that scrolls keeps its chosen segment in view.
 */
export function SegmentedLens({ chosen }: { chosen: number }) {
  const mark = useRef<HTMLSpanElement>(null);
  const glass = useLiquidGlass();
  const [fits, setFits] = useState(false);

  // The track alone is moved, never the page: a page may open on a choice past its edge.
  useEffect(() => {
    const track = mark.current?.parentElement;
    const on = track?.querySelectorAll<HTMLElement>(":scope > [data-segment]")[chosen];
    if (!track || !on) return;
    const held = track.getBoundingClientRect();
    const at = on.getBoundingClientRect();
    if (at.left < held.left || at.right > held.right)
      track.scrollLeft += at.left - held.left - (held.width - at.width) / 2;
  }, [chosen]);

  useEffect(() => {
    const track = mark.current?.parentElement;
    if (!glass || !track) return;
    const measure = () => {
      // The segments' own widths: the lens's canvas, past the track's edge, would count as overflow.
      let wide = 0;
      for (const segment of track.querySelectorAll<HTMLElement>(":scope > [data-segment]"))
        wide += segment.offsetWidth;
      const style = getComputedStyle(track);
      const inside =
        track.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const all = wide > 0 && wide <= inside + 1;
      setFits(all);
      if (all) track.dataset.lens = "";
      else delete track.dataset.lens;
    };
    const watch = new ResizeObserver(measure);
    watch.observe(track);
    return () => {
      watch.disconnect();
      delete track.dataset.lens;
    };
  }, [glass]);

  return (
    <>
      <span ref={mark} hidden />
      {glass && fits ? <glass.GlassLens value={chosen} orientation="horizontal" /> : null}
    </>
  );
}
