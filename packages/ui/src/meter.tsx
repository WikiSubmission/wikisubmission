import { cn } from "./cn.ts";

/** Where a meter stands: on a tile, in the tile's own ink; on the page, the fill and the accent. */
const SURFACE = {
  tile: { track: "bg-accent-ink/20", bar: "bg-accent-ink" },
  page: { track: "bg-fill", bar: "bg-accent" },
} as const;

/**
 * A value against its whole as a capsule track. On a tile (the default), a balance against its
 * allowance: the track a fifth of the tile's ink, the remainder in the ink itself. On the page, how
 * far a span has run, as Practices' head runs from one prayer to the next: the track in the fill,
 * the part run in the accent, what is live. The count is read aloud from a hidden `meter`, in the
 * words `spoken` gives where they differ from a balance's.
 */
export function Meter({
  label,
  value,
  max,
  surface = "tile",
  spoken,
}: {
  label: string;
  value: number;
  max: number;
  surface?: keyof typeof SURFACE;
  spoken?: string;
}) {
  const remaining = Math.max(0, Math.min(value, max));
  const colors = SURFACE[surface];
  return (
    <div className={cn("relative h-xs overflow-hidden rounded-pill", colors.track)}>
      <meter
        aria-label={label}
        min={0}
        max={Math.max(1, max)}
        value={remaining}
        aria-valuetext={spoken ?? `${remaining} of ${max} remaining`}
        className="sr-only"
      />
      <div
        aria-hidden
        className={cn("h-full rounded-pill", colors.bar)}
        style={{ width: `${max > 0 ? (remaining / max) * 100 : 0}%` }}
      />
    </div>
  );
}
