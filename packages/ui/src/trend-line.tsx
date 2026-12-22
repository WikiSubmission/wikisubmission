"use client";

import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import type { Bar } from "./bars.tsx";
import { cn, focusRing } from "./cn.ts";
import { Text } from "./text.tsx";
import { trendTicks } from "./trend-ticks.ts";
import { ValueAxis } from "./value-axis.tsx";

/** A quiet trend with its scale and dates, readable without relying on the line. */
export function TrendLine({
  label,
  bars,
  scale = "zero",
  compact = false,
  live = false,
  today = "Today",
}: {
  label: string;
  bars: Bar[];
  compact?: boolean;
  /** The final point is today, still accumulating. */
  live?: boolean;
  /** What the final point's day is called, where it may not be the reader's own today. */
  today?: string;
  scale?: "zero" | "range";
}) {
  const [pointed, setPointed] = useState<number | null>(null);
  const current = pointed === null ? undefined : bars[pointed];
  const point = (event: PointerEvent<HTMLDivElement>) => {
    if (!bars.length) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    setPointed(Math.round(fraction * (bars.length - 1)));
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!bars.length) return;
    const currentIndex = pointed ?? 0;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? currentIndex + 1
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? currentIndex - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? bars.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    setPointed(Math.max(0, Math.min(bars.length - 1, next)));
  };
  const highest = Math.max(0, ...bars.map((bar) => bar.value));
  const lowest =
    scale === "range" && bars.length ? Math.min(...bars.map((bar) => Math.max(0, bar.value))) : 0;
  const span = Math.max(1, highest - lowest);
  const x = (index: number) => (bars.length > 1 ? (index / (bars.length - 1)) * 100 : 50);
  const y = (bar: Bar) => 90 - ((Math.max(0, bar.value) - lowest) / span) * 80;
  const points = bars.map((bar, index) => `${x(index)},${y(bar)}`);
  const complete = live ? points.slice(0, -1) : points;
  const last = bars.at(-1);
  const lastLabel = live && last ? `${last.label} · ${today} so far` : last?.label;
  const end = live && last ? `${today} · ${last.label}` : last?.label;
  const axis = useRef<HTMLDivElement>(null);
  const sample = useRef<HTMLSpanElement>(null);
  const finalSample = useRef<HTMLSpanElement>(null);
  const [ticks, setTicks] = useState<number[]>(() => trendTicks(bars.length, 0, 0, 0));
  const longest = bars.reduce((text, b) => (b.label.length > text.length ? b.label : text), "");
  useEffect(() => {
    const line = axis.current,
      middle = sample.current,
      right = finalSample.current;
    if (!line || !middle || !right) return;
    const measure = () =>
      setTicks(trendTicks(bars.length, line.clientWidth, middle.offsetWidth, right.offsetWidth));
    const observer = new ResizeObserver(measure);
    for (const element of [line, middle, right]) observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [bars.length]);
  return (
    <figure aria-label={label} className="min-w-0">
      {!compact ? (
        <div className="flex justify-between gap-sm">
          <Text as="span" font="caption">
            {last ? `${last.label} · ${last.text}` : "No data"}
          </Text>
        </div>
      ) : null}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-sm">
        <ValueAxis low={lowest} high={highest} unit="count" inset={10} />
        {/* A graph is a single slider so the arrow keys can inspect each day. */}
        <div
          className={cn(
            "relative col-start-2 row-start-1 rounded-control",
            bars.length > 0 && focusRing,
          )}
          role="slider"
          tabIndex={bars.length ? 0 : -1}
          aria-disabled={!bars.length}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, bars.length - 1)}
          aria-valuenow={pointed ?? 0}
          aria-valuetext={
            current
              ? `${current === last ? lastLabel : current.label}: ${current.text}${current.detail ? `, ${current.detail}` : ""}`
              : bars.length
                ? `${bars.length === 1 ? lastLabel : bars[0]?.label}: ${bars[0]?.text}`
                : "No data"
          }
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch" && event.currentTarget !== document.activeElement)
              setPointed(null);
          }}
          onFocus={() => setPointed((previous) => previous ?? 0)}
          onBlur={() => setPointed(null)}
          onKeyDown={keys}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="block h-figure-card w-full overflow-visible"
            aria-hidden="true"
          >
            {ticks.map((i) => (
              <path
                key={i}
                d={`M ${x(i)} 5 V 96`}
                stroke="currentColor"
                vectorEffect="non-scaling-stroke"
                className={
                  live && i === bars.length - 1 ? "text-accent opacity-40" : "text-hairline-1"
                }
              />
            ))}
            {pointed !== null && current ? (
              <path
                d={`M ${x(pointed)} 5 V 96`}
                stroke="currentColor"
                vectorEffect="non-scaling-stroke"
                className="text-accent"
              />
            ) : null}
            {complete.length > 1 ? (
              <polyline
                points={complete.join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                className="trend-trace text-accent"
              />
            ) : null}
            {live && points.length > 1 ? (
              <polyline
                points={points.slice(-2).join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="3 5"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="trend-trace text-accent"
              />
            ) : null}
          </svg>
          {last && (live || (bars.length === 1 && pointed === null)) ? (
            <span
              aria-hidden
              className="pointer-events-none absolute size-xs -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent"
              style={{ left: `${x(bars.length - 1)}%`, top: `${y(last)}%` }}
            >
              {live ? (
                <span className="trend-live absolute inset-0 rounded-pill bg-accent" />
              ) : null}
            </span>
          ) : null}
          {current && pointed !== null ? (
            <>
              <span
                aria-hidden
                className="pointer-events-none absolute size-xs -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent"
                style={{
                  left: `${x(pointed)}%`,
                  top: `${y(current)}%`,
                }}
              />
              <div
                className="pointer-events-none absolute top-0 z-raised w-1/2 -translate-x-1/2"
                style={{
                  left: `${Math.max(25, Math.min(75, x(pointed)))}%`,
                }}
              >
                <div className="card-surface rounded-control px-sm py-xs">
                  <Text as="span" font="caption" className="block">
                    {current === last ? lastLabel : current.label}
                  </Text>
                  <Text as="span" font="label-sm" className="block tabular-nums">
                    {current.text}
                  </Text>
                  {current.detail ? (
                    <Text as="span" font="caption" className="block">
                      {current.detail}
                    </Text>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}
        </div>
        <div
          ref={axis}
          className="relative col-start-2 min-w-0 whitespace-nowrap text-caption tabular-nums"
          aria-hidden
        >
          <span ref={sample} className="invisible inline-block pe-md">
            {longest}
          </span>
          <span ref={finalSample} className="invisible absolute start-0 top-0 pe-xs">
            {end}
          </span>
          {ticks.map((i) => {
            const latest = i === bars.length - 1;
            return (
              <Text
                key={i}
                as="span"
                font="caption"
                color={live && latest ? "accent" : "tertiary"}
                className={cn(
                  "absolute top-0",
                  bars.length === 1
                    ? "-translate-x-1/2"
                    : latest
                      ? "-translate-x-full"
                      : i > 0 && "-translate-x-1/2",
                )}
                style={{ left: `${x(i)}%` }}
              >
                {latest ? end : bars[i]?.label}
              </Text>
            );
          })}
        </div>
      </div>
    </figure>
  );
}
