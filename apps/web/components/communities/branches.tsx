import { Text } from "@ws/ui";
import type { ReactNode } from "react";

/** The branch into one row: straight across, or a rounded turn into the last, where the trunk ends. */
const tick = (last: boolean) =>
  last ? (
    <span className="absolute start-0 end-xs top-0 h-1/2 rounded-es-control border-s border-b border-ink-3" />
  ) : (
    <span className="absolute start-0 end-xs top-1/2 border-t border-ink-3" />
  );

/**
 * Details hung from the title above them by a connector, as a tree: a trunk that comes down from
 * under the title, a straight tick into each detail's glyph level with its first line, and a
 * rounded turn into the last, where the trunk ends. The details sit indented by the connector's
 * width, the tick stopping just short of the glyph. `compact` hangs rows of body text a short
 * step apart, as the prayer times are; `controls` hangs small buttons, the tick meeting each
 * button's middle, as Help with this listing has them.
 */
export function Branches({
  children,
  compact = false,
  controls = false,
}: {
  children: ReactNode | ReactNode[];
  /** Rows of body text a short step apart, as a list's are, rather than details a section apart. */
  compact?: boolean;
  /** Rows that are each a small button, or a line ending in one, a short step apart. */
  controls?: boolean;
}) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <div className="flex flex-col">
      {items.map((child, i) => {
        const last = i === items.length - 1;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: the details are fixed in number and order
          <div key={i} className="flex">
            {/* The trunk runs the whole height of every detail but the last. */}
            <span
              aria-hidden
              className={last ? "w-lg shrink-0" : "w-lg shrink-0 border-s border-ink-3"}
            >
              {/* A line of the heading's height, as the glyph's beside it, so the branch meets
                  the glyph on the detail's first line. */}
              {controls ? (
                <span className="relative block h-hit-xs">{tick(last)}</span>
              ) : (
                <Text as="span" font={compact ? "body" : "heading"} className="relative block">
                  {"\u200b"}
                  {tick(last)}
                </Text>
              )}
            </span>
            <div
              className={
                last
                  ? "min-w-0 flex-1"
                  : `min-w-0 flex-1 ${compact || controls ? "pb-xs" : "pb-lg"}`
              }
            >
              {child}
            </div>
          </div>
        );
      })}
    </div>
  );
}
