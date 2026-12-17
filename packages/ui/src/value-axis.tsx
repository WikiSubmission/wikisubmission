import { valueTicks } from "./trend-ticks.ts";

const counts = new Intl.NumberFormat("en-US");
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** The first grid column reserves the widest label. Guides sit behind the plot. */
export function ValueAxis({
  low,
  high,
  unit,
  inset = 0,
}: {
  low: number;
  high: number;
  unit: "count" | "cents";
  inset?: number;
}) {
  const ticks = valueTicks(low, high).map((value) => ({
    label: unit === "cents" ? dollars.format(value / 100) : counts.format(value),
    top: `${100 - inset - ((value - low) / Math.max(1, high - low)) * (100 - 2 * inset)}%`,
  }));
  return (
    <>
      <div
        aria-hidden
        className="relative grid whitespace-nowrap text-caption text-ink-3 tabular-nums"
      >
        {ticks.map(({ label, top }) => (
          <span
            key={top}
            className="relative col-start-1 row-start-1 h-fit -translate-y-1/2 text-end"
            style={{ top }}
          >
            {label}
          </span>
        ))}
      </div>
      <div aria-hidden className="pointer-events-none relative col-start-2 row-start-1">
        {ticks.map(({ top }) => (
          <span
            key={top}
            className="absolute inset-x-0 border-t border-hairline-1"
            style={{ top }}
          />
        ))}
      </div>
    </>
  );
}
