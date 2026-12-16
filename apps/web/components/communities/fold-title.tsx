import { ChevronGlyph, cn, focusRing, Text } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * How many places an area holds, as a line beneath its title: "11 places" in `subhead` and the
 * second ink, so it informs without standing in the title's row.
 */
export function AreaCount({ count }: { count: number }) {
  return (
    <Text font="subhead" color="secondary" className="tabular-nums">
      {count === 1 ? "1 place" : `${count} places`}
    </Text>
  );
}

/**
 * An area's title that folds its places away and opens them again, under the accent chevron at
 * its trailing end (down while open, across while folded), as the app's region headings do: on
 * the communities' page and on the home page alike. `controls` names what it folds. `count`, how
 * many places the area holds, is a line beneath the title (`AreaCount`).
 */
export function FoldTitle({
  as = "h2",
  id,
  controls,
  open,
  onToggle,
  count,
  children,
}: {
  as?: "h2" | "h3";
  id: string;
  controls: string;
  open: boolean;
  onToggle: () => void;
  count?: number;
  children: ReactNode;
}) {
  return (
    <div>
      <Text as={as} id={id} font="title">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={controls}
          onClick={onToggle}
          className={cn(
            "flex w-full items-center justify-between gap-sm rounded-control text-start",
            focusRing,
          )}
        >
          <span className="min-w-0 flex-1">{children}</span>
          <ChevronGlyph
            direction={open ? "down" : "right"}
            color="accent"
            className="heading-chevron shrink-0"
            aria-hidden
          />
        </button>
      </Text>
      {count === undefined ? null : <AreaCount count={count} />}
    </div>
  );
}
