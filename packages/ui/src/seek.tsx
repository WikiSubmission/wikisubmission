"use client";

import { type CSSProperties, type PointerEvent, useState } from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { clock } from "./format.ts";

export interface SeekProps {
  /** Seconds played. */
  at: number;
  /** The length in seconds. */
  duration: number;
  onSeek: (seconds: number) => void;
  label: string;
  step?: number;
}

/**
 * The way to a place in a recording, laid over whatever draws it: a press, a drag and the arrow
 * keys all move it, and a screen reader hears the time. Under a pointer a line stands where a
 * press would land, with the time there, so the place is known before it is pressed. Its owner is
 * positioned, and draws the recording beneath.
 */
export function Seek({ at, duration, onSeek, label, step = 1 }: SeekProps) {
  const [share, setShare] = useState<number | null>(null);
  const point = (e: PointerEvent<HTMLInputElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setShare(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
  };
  const away = () => setShare(null);
  return (
    <>
      <input
        type="range"
        aria-label={label}
        min={0}
        max={duration || 1}
        step={step}
        value={Math.min(at, duration)}
        aria-valuetext={UI_COPY.timeOf(clock(at), clock(duration))}
        disabled={!duration}
        onChange={(e) => onSeek(Number(e.target.value))}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={away}
        onPointerCancel={away}
        // A finger lifted leaves nothing pointing.
        onPointerUp={(e) => e.pointerType !== "mouse" && away()}
        className={cn("seek absolute inset-0 size-full cursor-pointer opacity-0", focusRing)}
      />
      {share !== null && duration ? (
        <span
          aria-hidden
          className="seek-mark"
          style={{ "--share": `${share * 100}%` } as CSSProperties}
        >
          <span className="seek-time glass-float text-caption tabular-nums">
            {clock(share * duration)}
          </span>
        </span>
      ) : null}
    </>
  );
}
