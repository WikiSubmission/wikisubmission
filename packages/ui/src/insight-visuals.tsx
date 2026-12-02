import type { Bar } from "./bars.tsx";
import { Text } from "./text.tsx";

/** A set of counts for different kinds of missing information. */
export function MeasureTiles({ label, bars }: { label: string; bars: Bar[] }) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-xs">
      {bars.map((bar) => (
        <li key={bar.key} className="min-w-0 rounded-control bg-fill p-sm">
          <Text as="span" font="heading" className="block tabular-nums">
            {bar.value}
          </Text>
          <Text as="span" font="caption" className="block">
            {bar.label}
          </Text>
          {bar.detail ? (
            <Text as="span" font="caption" className="sr-only">
              {bar.detail}
            </Text>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** A compact, non-interactive preview of measures for a linked card. */
export function MeasurePreview({
  label,
  bars,
  maximum,
}: {
  label: string;
  bars: Bar[];
  maximum?: number;
}) {
  const max = maximum ?? Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <ul aria-label={label} className="flex flex-col gap-sm">
      {bars.slice(0, 4).map((bar) => (
        <li key={bar.key}>
          <div className="flex justify-between gap-sm">
            <Text as="span" font="label-sm" className="truncate">
              {bar.label}
            </Text>
            <Text as="span" font="caption" className="shrink-0 tabular-nums">
              {bar.text}
            </Text>
          </div>
          <div className="mt-xs h-xs overflow-hidden rounded-pill bg-fill" aria-hidden>
            <div
              className="h-full rounded-pill bg-accent"
              style={{ width: `${Math.min(100, Math.max(0, (bar.value / max) * 100))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
