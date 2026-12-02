"use client";

import { type KeyboardEvent, type PointerEvent, useState } from "react";
import type { Bar } from "./bars.tsx";
import { cn, focusRing } from "./cn.ts";
import { Text } from "./text.tsx";

/** A quiet trend with its scale and dates, readable without relying on the line. */
export function TrendLine({
  label,
  bars,
  details = false,
  scale = "zero",
}: {
  label: string;
  bars: Bar[];
  details?: boolean;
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
  const points = bars.map((bar, index) => {
    const x = bars.length > 1 ? (index / (bars.length - 1)) * 100 : 50;
    const y = 90 - ((Math.max(0, bar.value) - lowest) / span) * 80;
    return `${x},${y}`;
  });
  return (
    <figure aria-label={label} className="min-w-0">
      <div className="flex justify-between gap-sm">
        <Text as="span" font="caption">
          {label}
        </Text>
        <Text as="span" font="caption" className="tabular-nums">
          {bars.length ? (scale === "range" ? `${lowest} to ${highest}` : highest) : ""}
        </Text>
      </div>
      {/* A graph is a single slider so the arrow keys can inspect each day. */}
      <div
        className={cn("relative rounded-control", bars.length > 0 && focusRing)}
        role="slider"
        tabIndex={bars.length ? 0 : -1}
        aria-disabled={!bars.length}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, bars.length - 1)}
        aria-valuenow={pointed ?? 0}
        aria-valuetext={
          current
            ? `${current.label}: ${current.text}${current.detail ? `, ${current.detail}` : ""}`
            : bars.length
              ? `${bars[0]?.label}: ${bars[0]?.text}`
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
          className="h-figure-card w-full overflow-visible"
          aria-hidden="true"
        >
          <path
            d="M 0 90 H 100"
            fill="none"
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
            className="text-hairline-2"
          />
          {points.length > 1 ? (
            <polyline
              points={points.join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="text-accent"
            />
          ) : null}
        </svg>
        {bars.length === 1 && pointed === null ? (
          <span
            aria-hidden
            className="pointer-events-none absolute size-xs -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent"
            style={{
              left: "50%",
              top: `${90 - ((Math.max(0, bars[0]?.value ?? 0) - lowest) / span) * 80}%`,
            }}
          />
        ) : null}
        {current && pointed !== null ? (
          <>
            <span
              aria-hidden
              className="pointer-events-none absolute size-xs -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent"
              style={{
                left: `${bars.length > 1 ? (pointed / (bars.length - 1)) * 100 : 50}%`,
                top: `${90 - ((Math.max(0, current.value) - lowest) / span) * 80}%`,
              }}
            />
            <div
              className="pointer-events-none absolute top-0 -translate-x-1/2"
              style={{
                left: `${Math.max(25, Math.min(75, bars.length > 1 ? (pointed / (bars.length - 1)) * 100 : 50))}%`,
              }}
            >
              <div className="card-surface rounded-control px-sm py-xs">
                <Text as="span" font="caption" className="block">
                  {current.label}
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
      <div className="flex justify-between gap-sm">
        <Text as="span" font="caption">
          {bars[0]?.label}
        </Text>
        <Text as="span" font="caption">
          {bars.at(-1)?.label}
        </Text>
      </div>
      {details ? (
        <details className="mt-sm">
          <summary className={`${focusRing} cursor-pointer rounded-pill text-label-sm text-ink-2`}>
            View daily figures
          </summary>
          <ul className="mt-sm flex flex-col gap-xs">
            {bars.map((bar) => (
              <li key={bar.key} className="flex flex-wrap justify-between gap-sm">
                <Text as="span" font="caption">
                  {bar.label}
                </Text>
                <Text
                  as="span"
                  font="subhead"
                >{`${bar.text}${bar.detail ? `, ${bar.detail}` : ""}`}</Text>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </figure>
  );
}
