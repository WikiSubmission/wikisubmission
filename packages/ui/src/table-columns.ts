import type { ReactNode } from "react";

/*
 * A table's columns as data: which one names the row, how each takes the width, and the share it
 * asks for. Apart from the table so a test can run it without React.
 */

/** `grow` shares the spare room, `flex` shares less of it, `fit` is as wide as its widest cell. */
export type ColumnSize = "grow" | "flex" | "fit";
/** What a column holds: what the row is, a value in words, a figure, or a control. */
export type ColumnKind = "primary" | "text" | "mono" | "control";

export interface TableColumn {
  key: string;
  header: ReactNode;
  /**
   * A sortable column; direction is present when it is the current order. A client list sorts
   * with `onSelect`; a server page, which reads its own search params, gives the `href` of the
   * order a press leads to.
   */
  sort?: { direction?: "ascending" | "descending" } & (
    | { onSelect: () => void; href?: never }
    | { href: string; onSelect?: never }
  );
  size?: ColumnSize;
  kind?: ColumnKind;
  /** Figures and controls sit at the trailing edge; words lead. */
  alignment?: "leading" | "trailing";
  /** Hidden on a phone, where only the columns that tell rows apart keep their room. */
  wide?: boolean;
  /** Let a sentence wrap onto more lines rather than cutting it short. */
  wrap?: boolean;
  /** The column that names the row, where it is not the first: its cell carries the row's link. */
  name?: boolean;
}

/**
 * The column that names the row: the one marked, else the first in words, so a drag grip or a number
 * leading the row fits what it holds rather than taking the name's room. A table of figures alone is
 * named by its first.
 */
export function nameIndex(columns: TableColumn[]) {
  const marked = columns.findIndex((c) => c.name);
  if (marked >= 0) return marked;
  const words = columns.findIndex((c) => c.kind !== "control" && c.kind !== "mono");
  if (words >= 0) return words;
  return Math.max(
    0,
    columns.findIndex((c) => c.kind !== "control"),
  );
}

/** A column's size unless it names one: the one that names the row takes the room, words share it, the rest fit. */
export const sizeOf = (c: TableColumn, names: boolean): ColumnSize =>
  c.size ?? (names ? "grow" : c.kind === "mono" || c.kind === "control" ? "fit" : "flex");

/**
 * The share of the width a column asks for: a fitted column none (it is as wide as its content),
 * each flex column a quarter, and the naming column what is left, never under 40, so a cell cuts
 * its text short rather than push the columns apart. Past two flex columns the shares overrun the
 * table and the browser scales them down.
 */
const FLEX_SHARE = 25;
export function widthOf(columns: TableColumn[], c: TableColumn): string | undefined {
  const name = columns[nameIndex(columns)];
  const size = sizeOf(c, c === name);
  if (size === "fit") return undefined;
  const flexes = columns.filter((x) => sizeOf(x, x === name) === "flex").length;
  return size === "flex" ? `${FLEX_SHARE}%` : `${Math.max(40, 100 - FLEX_SHARE * flexes)}%`;
}
