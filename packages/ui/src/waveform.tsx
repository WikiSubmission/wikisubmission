"use client";

import type { CSSProperties } from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { clock } from "./format.ts";

/** Four bars that rise and fall: something is being made. Its owner says what, in words. */
export function Beat({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("beat", className)}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} style={{ "--i": i } as CSSProperties} />
      ))}
    </span>
  );
}

/* A recording nothing is known of yet stands as an even line. */
const EVEN = Array.from({ length: 120 }, () => 12);

export interface WaveformProps {
  /** How loud it is from start to end, 0 to 100 in even steps; an even line where it is not known. */
  peaks: readonly number[];
  /** Its length in seconds. */
  duration: number;
  /** Seconds played. */
  at?: number;
  onSeek?: ((seconds: number) => void) | undefined;
  /** One of several not chosen: pressing it chooses it, and it stands back until then. */
  onChoose?: (() => void) | undefined;
  /** Names what pressing it does: "Position in Open Road", or "Choose this take". */
  label: string;
  /** `large` for the one being worked on; `small` in a list of others. */
  size?: "small" | "large";
  /** The parts it is made of, in order. Each may be pointed at, by its name beneath. */
  parts?: ReadonlyArray<{ name: string; seconds: number }>;
  /** Which part is pointed at. */
  part?: number | null;
  onPart?: ((index: number) => void) | undefined;
  /** Still being recorded: the line breathes and nothing can be pressed. */
  making?: boolean;
  className?: string;
}

/**
 * A recording drawn as it sounds, and the way to a place in it: the part played in the first ink,
 * the rest faint. A person listens to a recording to judge it, so this is the scrubber where a
 * recording is the work itself; a player's is `Scrubber`. With `parts`, their names stand beneath
 * at the width each takes, and the one pointed at is washed in the accent, so what is said next is
 * said about it.
 */
export function Waveform({
  peaks,
  duration,
  at = 0,
  onSeek,
  onChoose,
  label,
  size = "large",
  parts = [],
  part = null,
  onPart,
  making = false,
  className,
}: WaveformProps) {
  const heard = peaks.length ? peaks : EVEN;
  const d = heard
    .map((p, i) => `M${i + 0.5} ${50 - Math.max(3, p) * 0.48}V${50 + Math.max(3, p) * 0.48}`)
    .join("");
  const bars = (cls: string) => (
    <svg aria-hidden viewBox={`0 0 ${heard.length} 100`} preserveAspectRatio="none" className={cls}>
      <path d={d} />
    </svg>
  );
  const total = parts.reduce((sum, p) => sum + p.seconds, 0) || 1;
  const before = parts.slice(0, part ?? 0).reduce((sum, p) => sum + p.seconds, 0);
  const pointed = part === null ? undefined : parts[part];
  const played = duration ? Math.min(100, (at / duration) * 100) : 0;
  return (
    <div className={cn("min-w-0", className)}>
      <div
        className={cn("waveform", size === "large" ? "h-figure-pick" : "h-row")}
        data-making={making || undefined}
        data-back={onChoose ? true : undefined}
        style={{ "--at": `${played}%` } as CSSProperties}
      >
        {pointed ? (
          <span
            className="waveform-part"
            style={{
              insetInlineStart: `${(before / total) * 100}%`,
              width: `${(pointed.seconds / total) * 100}%`,
            }}
          />
        ) : null}
        {bars("waveform-rest")}
        {bars("waveform-played")}
        {onChoose ? (
          <button
            type="button"
            aria-label={label}
            onClick={onChoose}
            className={cn("absolute inset-0 size-full rounded-control", focusRing)}
          />
        ) : onSeek && !making ? (
          <input
            type="range"
            aria-label={label}
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(at, duration)}
            aria-valuetext={UI_COPY.timeOf(clock(at), clock(duration))}
            onChange={(e) => onSeek(Number(e.target.value))}
            className={cn("absolute inset-0 size-full cursor-pointer opacity-0", focusRing)}
          />
        ) : null}
      </div>
      {parts.length > 1 ? (
        <fieldset className="scroll-quiet mt-xs flex min-w-0 overflow-x-auto">
          <legend className="sr-only">{UI_COPY.parts}</legend>
          {parts.map((p, i) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: a part is its place; names repeat.
              key={i}
              type="button"
              disabled={!onPart}
              aria-pressed={part === i}
              onClick={() => onPart?.(i)}
              style={{ "--share": p.seconds } as CSSProperties}
              className={cn(
                "waveform-name text-caption h-hit-sm rounded-control px-xs text-start font-medium text-ink-3 hover:text-ink-1 aria-pressed:text-ink-1",
                focusRing,
              )}
            >
              {p.name}
            </button>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
