import { ChevronGlyph, cn, focusRing, Text } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * How many places an area holds, at its title's trailing end: the title's own face in the second
 * ink, with "places" said to a screen reader, which would otherwise read a bare number.
 */
export function AreaCount({ font, count }: { font: "title" | "heading"; count: number }) {
  return (
    <Text as="span" font={font} color="secondary" className="shrink-0 tabular-nums">
      {count}
      <span className="sr-only">{count === 1 ? " place" : " places"}</span>
    </Text>
  );
}

/**
 * An area's title that folds its places away and opens them again, under the accent chevron at
 * its trailing end (down while open, across while folded), as the app's region headings do: on
 * the communities' page and on the home page alike. `controls` names what it folds. `count`, how
 * many places the area holds, stands at the trailing end before the chevron, in the title's own
 * face and the second ink.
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
        {count === undefined ? null : <AreaCount font="title" count={count} />}
        <ChevronGlyph
          direction={open ? "down" : "right"}
          color="accent"
          className="heading-chevron shrink-0"
          aria-hidden
        />
      </button>
    </Text>
  );
}
