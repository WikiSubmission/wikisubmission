"use client";

import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { cn } from "./cn.ts";
import { ValueAxis } from "./value-axis.tsx";

/** One bar: what it stands for, its value, and the words a reader gets when they ask. */
export interface Bar {
  key: string;
  value: number;
  /** The value as it is read: dollars, a count. Written by the caller, since a server page cannot hand a client a function. */
  text: string;
  /** What the bar is: a day, a run. */
  label: string;
  /** A second line under the value: what happened, what changed. */
  detail?: string | undefined;
  /** The accent for a value, the fill for none, the danger ink for one that is a fault. */
  tone?: "accent" | "quiet" | "danger";
}

export interface BarsProps {
  /** Names the chart for assistive technology. */
  label: string;
  bars: Bar[];
  /** Beneath the axis, at the trailing end: what the bars measure. */
  caption?: ReactNode;
  unit?: "count" | "cents";
}

/**
 * One series of bars, oldest first, read by pointing: the bar whose column the pointer is in, or
 * the one with the keyboard's focus, stands out and its readout floats at the plot's head, the
 * bar's name over its value and any detail; a press holds it, and nothing shows until someone
 * points. Numbered guides mark the scale. The axis beneath names each bar where
 * there are a dozen or fewer, else the first, the middle one and the last. Every bar has an equal
 * share of the plot's width, so its readout and its name stand where it does, and the readout
 * keeps inside the plot at either end. Bars are the accent; a bar with nothing is a stub in the fill; a
 * bar that is a fault is the danger ink. Each bar is a button a screen reader hears by name and
 * value. Text stays in the ink tiers; the tone carries only the state.
 */
/** How many bars are still each named on the axis. */
const EACH_NAMED = 12;

export function Bars({ label, bars, caption, unit = "count" }: BarsProps) {
  const id = useId();
  const [pointed, setPointed] = useState<number | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const shown = pointed ?? held;
  const peak = Math.ceil(Math.max(0, ...bars.map((b) => b.value)));

  const bar = shown !== null ? bars[shown] : undefined;
  const n = bars.length;
  const first = bars[0];
  const middle = bars[Math.floor((n - 1) / 2)];
  const lastBar = bars[n - 1];
  // Where the bar in hand stands across the plot, a share of its width: its readout is set
  // from the leading edge near the start and from the trailing edge near the end, so it never
  // runs off the plot, however few or many bars there are.
  const at = shown !== null ? (shown + 0.5) / n : 0.5;
  // A few bars are each named on the axis; many take the first, the middle and the last.
  const each = n <= EACH_NAMED;
  const keys = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const to =
      e.key === "ArrowRight"
        ? i + 1
        : e.key === "ArrowLeft"
          ? i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : null;
    if (to === null || to < 0 || to >= n) return;
    e.preventDefault();
    e.currentTarget.closest("ol")?.querySelectorAll("button")[to]?.focus();
  };
  return (
    <figure className="bars" aria-label={label} onMouseLeave={() => setPointed(null)}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-sm gap-y-sm pt-sm">
        <ValueAxis low={0} high={peak} unit={unit} />
        <div className="bars-plot col-start-2 row-start-1">
          <ol className="bars-row">
            {bars.map((b, i) => (
              <li key={b.key} className="bars-col" onMouseEnter={() => setPointed(i)}>
                <button
                  type="button"
                  aria-label={`${b.label}: ${b.text}${b.detail ? `, ${b.detail}` : ""}`}
                  aria-pressed={held === i}
                  aria-describedby={shown === i ? `${id}-tip` : undefined}
                  data-shown={shown === i}
                  className={cn(
                    "bars-bar rounded-t-control",
                    {
                      accent: "bg-accent",
                      quiet: "bg-fill",
                      danger: "bg-danger",
                    }[b.tone ?? (b.value > 0 ? "accent" : "quiet")],
                  )}
                  style={
                    { "--bar": `${(b.value / Math.max(1, peak)) * 100}%` } as React.CSSProperties
                  }
                  onFocus={() => setPointed(i)}
                  onBlur={() => setPointed(null)}
                  onClick={() => setHeld((h) => (h === i ? null : i))}
                  onKeyDown={(e) => keys(e, i)}
                />
              </li>
            ))}
          </ol>
          {bar && shown !== null ? (
            <div
              id={`${id}-tip`}
              role="status"
              className={cn(
                "bars-tip card-surface rounded-control",
                at < 0.25 && "bars-tip-start",
                at > 0.75 && "bars-tip-end",
              )}
              style={
                {
                  "--at": `${(at < 0.25 ? shown / n : at > 0.75 ? (shown + 1) / n : at) * 100}%`,
                } as React.CSSProperties
              }
            >
              <span className="text-caption text-ink-3">{bar.label}</span>
              <span className="text-label-sm text-ink-1 tabular-nums">{bar.text}</span>
              {bar.detail ? <span className="text-caption text-ink-2">{bar.detail}</span> : null}
            </div>
          ) : null}
        </div>
        <div className="bars-axis col-start-2 text-caption text-ink-3" data-each={each} aria-hidden>
          {each ? (
            bars.map((b) => (
              <span key={b.key} title={b.label}>
                {b.label}
              </span>
            ))
          ) : (
            <>
              <span>{first?.label ?? ""}</span>
              <span>{n > 2 ? middle?.label : ""}</span>
              <span>{n > 1 ? lastBar?.label : ""}</span>
            </>
          )}
        </div>
      </div>
      {caption ? (
        <figcaption className="bars-caption text-caption text-ink-3">{caption}</figcaption>
      ) : null}
    </figure>
  );
}
