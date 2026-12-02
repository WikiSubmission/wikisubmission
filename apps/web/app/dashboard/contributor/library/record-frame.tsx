"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { toolById } from "../../../../lib/dashboard/tools";
import { RecordSheet } from "../../_frame/record-sheet";
import type { WorksFilters } from "./filters";
import { PositionsBase } from "./positions/positions-base";
import { WorksBase } from "./works-base";

/**
 * Each tool's list stays beneath the sheet a row opens, as it was. The route's own slot renders
 * whichever page is open, so the list beneath a work is read again in the browser with the search
 * and page it had, and lowering the sheet returns to that address.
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
  const filters = Object.fromEntries(new URLSearchParams(shown?.query ?? "")) as WorksFilters;
  return (
    <RecordSheet
      tool={tool}
      {...(shown?.query ? { baseHref: `${tool.href}?${shown.query}` } : {})}
      base={
        base ? (
          children
        ) : tool.id === shelfTool.id ? (
          shelves
        ) : tool.id === positionsTool.id ? (
          // The board as it was left where they had narrowed it; the plain one otherwise.
          shown?.query ? (
            <PositionsBase filters={filters} />
          ) : (
            positions
          )
        ) : (
          <WorksBase filters={filters} />
        )
      }
    >
      {base ? null : children}
    </RecordSheet>
  );
}
