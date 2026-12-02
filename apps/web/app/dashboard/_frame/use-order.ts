"use client";

import type { TableColumn } from "@ws/ui";
import { useState } from "react";

export type Direction = "ascending" | "descending";

/** The column a list is ranked by and which way. */
export interface Order<K extends string> {
  key: K;
  direction: Direction;
}

const opposite = (direction: Direction): Direction =>
  direction === "ascending" ? "descending" : "ascending";

/**
 * The order a client table's headings choose among, kept in memory, the one way every such table
 * does it: a press ranks the rows by that column from the direction the column leads with
 * (`leads`: a name ascending, a figure or a moment most first), the next press reverses it, and a
 * third gives the table its own order back (`own`, which is none unless a column is marked from
 * the start). `sort(key)` is the heading's `sort`.
 */
export function useOrder<K extends string>(
  leads: Record<K, Direction>,
  own: Order<NoInfer<K>> | null = null,
) {
  const [order, setOrder] = useState<Order<K> | null>(own);
  const sort = (key: K): NonNullable<TableColumn["sort"]> => ({
    ...(order?.key === key ? { direction: order.direction } : {}),
    onSelect: () =>
      setOrder(
        order?.key !== key
          ? { key, direction: leads[key] }
          : order.direction === leads[key]
            ? { key, direction: opposite(leads[key]) }
            : own,
      ),
  });
  return { order, sort };
}

/**
 * The rows in the chosen order, where `by` gives what each column ranks by (a figure, or words
 * compared as a reader would; `null` is nothing to rank by and goes last whichever way the column
 * runs). Rows that tie keep to `tie` if it is given, else the table's own order.
 */
export function ranked<T, K extends string>(
  rows: readonly T[],
  order: Order<K> | null,
  by: Record<K, (row: T) => number | string | null>,
  tie?: (a: T, b: T) => number,
): T[] {
  if (!order) return [...rows];
  const sign = order.direction === "ascending" ? 1 : -1;
  const value = by[order.key];
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const apart =
      typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y)) : x - y;
    return sign * apart || (tie ? tie(a, b) : 0);
  });
}
