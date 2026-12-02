"use client";

import { cn, focusRing } from "@ws/ui";
import { openSearch } from "../../lib/search/open";

/**
 * The query at the head of the results, which is also the way to change it: a press opens the
 * site search on this query and its scope, the caret in the field, as the dock at the foot does.
 * Hover is the neutral wash; nothing moves.
 */
export function QueryTitle({ query }: { query: string }) {
  return (
    <button
      type="button"
      onClick={() => openSearch()}
      aria-label={`${query}. Search again`}
      aria-keyshortcuts="Meta+K Control+K /"
      className={cn("hover-wash -mx-xs rounded-control px-xs text-start", focusRing)}
    >
      {query}
    </button>
  );
}
