import { ChevronGlyph, cn, focusRing, Text } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * How many places an area holds, close after its name on the same line: the bare number in the
 * name's own face, a little under its size so the two heights nearly meet, in the light weight
 * and the third ink, centered on the name's height and its digits set close as words are. It
 * belongs to the title without competing with it. `font` is the name's. "places" is said to a screen reader, which would otherwise read a
 * bare number.
 */
export function AreaCount({ font, count }: { font: "title" | "heading"; count: number }) {
  return (
    <Text
      as="span"
      font={font}
      color="tertiary"
      weight="light"
      className="shrink-0"
      // Relative to whichever name it follows, which no one role can say.
      style={{ fontSize: "0.85em" }}
    >
      {count}
      <span className="sr-only">{count === 1 ? " place" : " places"}</span>
    </Text>
  );
}

/**
 * An area's title that folds its places away and opens them again, under the accent chevron at
 * its trailing end (down while open, across while folded), as the app's region headings do: on
 * the communities' page and on the home page alike. `controls` names what it folds. `count`, how
 * many places the area holds, follows the name closely in its line, a little under its size, light and soft (`AreaCount`).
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
        {/* The number is centered on the name's height, a row of two, never on its baseline. */}
        <span className="flex min-w-0 flex-1 items-center gap-xs">
          <span className="min-w-0">{children}</span>
          {count === undefined ? null : <AreaCount font="title" count={count} />}
        </span>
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
