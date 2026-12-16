import type { ReactNode } from "react";
import { InfoGlyph } from "./icons";

/**
 * A quiet cutout for an empty list, with its next action beside the explanation, as wide as the
 * column it stands in, as a table's own empty row is, whatever the stack around it aligns to: in
 * one aligned to its leading edge it had shrunk to its words. `compact` is the
 * note within a row, as Apple sets one: the info glyph in the accent leading on the first line,
 * the words beside it read from the start, a short inset; for what a detail lacks (a place given
 * only as its area), not for an empty list.
 */
export function EmptyState({
  children,
  action,
  compact = false,
}: {
  children: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  if (compact)
    return (
      <div className="text-subhead flex w-full items-start gap-sm rounded-control bg-fill px-sm py-sm text-ink-2">
        {/* A line of the words' height (an empty character gives it its box), so the glyph
            centers on their first line. */}
        <span aria-hidden className="flex shrink-0 items-center">
          <InfoGlyph color="accent" />
          {"​"}
        </span>
        <div className="min-w-0 flex-1">{children}</div>
        {action}
      </div>
    );
  return (
    <div className="text-subhead empty-panel card-surface card-flat flex w-full flex-col items-center gap-sm rounded-card px-md py-section-sm text-center text-balance text-ink-3">
      <div>{children}</div>
      {action}
    </div>
  );
}
