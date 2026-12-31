"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { toolById } from "../../../../lib/dashboard/tools";
import { RecordSheet } from "../../_frame/record-sheet";
import type { PositionsFilters } from "./positions/filters";
import { PositionsBase } from "./positions/positions-base";

/**
 * Shelves and Positions stay beneath the sheet a row opens, as they were. The route's own slot
 * renders whichever page is open, so a board they had narrowed is read again in the browser, and
 * lowering the sheet returns to that address. A work opens as a page of its own.
 */
export function LibraryRecords({
  shelves,
  positions,
  children,
}: {
  shelves: ReactNode;
  positions: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const shelfTool = toolById("library-shelves");
  const positionsTool = toolById("library-positions");
  const tool = path.startsWith(shelfTool.href)
    ? shelfTool
    : path.startsWith(positionsTool.href)
      ? positionsTool
      : toolById("library-works");
  const base = path === tool.href;
  const [kept, setKept] = useState<{ tool: string; query: string } | null>(null);
  useEffect(() => {
    if (base) setKept({ tool: tool.id, query: params.toString() });
  }, [base, tool.id, params]);
  const shown = kept?.tool === tool.id ? kept : null;
  const filters = Object.fromEntries(new URLSearchParams(shown?.query ?? "")) as PositionsFilters;
  // A work is a page of its own, in the list's place.
  if (tool.id === "library-works") return children;
  return (
    <RecordSheet
      tool={tool}
      {...(shown?.query ? { baseHref: `${tool.href}?${shown.query}` } : {})}
      base={
        base ? (
          children
        ) : tool.id === shelfTool.id ? (
          shelves
        ) : // The board as it was left where they had narrowed it; the plain one otherwise.
        shown?.query ? (
          <PositionsBase filters={filters} />
        ) : (
          positions
        )
      }
    >
      {base ? null : children}
    </RecordSheet>
  );
}
