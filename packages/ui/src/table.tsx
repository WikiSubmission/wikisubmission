"use client";

import {
  type ComponentProps,
  createContext,
  type ElementType,
  type MouseEvent,
  type ReactNode,
  useContext,
  useId,
  useState,
} from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { EmptyState } from "./empty-state.tsx";
import { ChevronGlyph, UpDownGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import {
  type ColumnKind,
  type ColumnSize,
  nameIndex,
  sizeOf,
  type TableColumn,
  widthOf,
} from "./table-columns.ts";

/** A sortable column's heading: a button for a client list, a link for a server page's own order. */
function SortHeading({
  column,
  sort,
}: {
  column: TableColumn;
  sort: NonNullable<TableColumn["sort"]>;
}) {
  const className = cn("inline-flex items-center gap-xs rounded-pill hover:text-ink-1", focusRing);
  const content = (
    <>
      {column.header}
      {sort.direction ? (
        <ChevronGlyph
          direction="down"
          aria-hidden
          className={cn("size-icon-sm", sort.direction === "ascending" && "rotate-180")}
        />
      ) : (
        <UpDownGlyph aria-hidden className="size-icon-sm" />
      )}
    </>
  );
  return sort.href !== undefined ? (
    <LinkElement href={sort.href} scroll={false} className={className}>
      {content}
    </LinkElement>
  ) : (
    <button type="button" onClick={sort.onSelect} className={className}>
      {content}
    </button>
  );
}

/*
 * Column sizes. A real table sizes its columns by their content, as a console's does: a `fit`
 * column is as wide as its widest cell down the whole table, a `grow` column takes the spare
 * room, and a `flex` column shares it.
 */
const SIZE = {
  /** Shares the spare room: the column that names the row. */
  grow: "records-grow",
  /** Shares less of it: a sentence, an email. */
  flex: "records-flex",
  /** As wide as its widest cell: a figure, a date, a badge, a control. */
  fit: "records-fit",
} as const satisfies Record<ColumnSize, string>;

/*
 * Every cell is one size, 14, as a console's table is: what the row is in the first ink at a medium
 * weight, values in the regular second ink, figures the same with tabular numerals so they line up
 * down a column. Sizing a cell by its kind of value made rows read as a patchwork, and a semibold
 * name made every row shout.
 */
const KIND = {
  /** What the row is. */
  primary: "text-subhead font-medium text-ink-1",
  /** A value in words. */
  text: "text-subhead text-ink-2",
  /** A figure, a time, a key: tabular, so a column of them aligns. */
  mono: "text-subhead text-ink-2 tabular-nums",
  /** A control or a badge, drawn as it is. */
  control: "text-subhead text-ink-2",
} as const satisfies Record<ColumnKind, string>;

interface TableContextValue {
  columns: TableColumn[];
  expandable: boolean;
}

const TableContext = createContext<TableContextValue>({ columns: [], expandable: false });

/** A press on the row itself: not on one of its controls, and not the end of a drag over its text. */
function onRowItself(e: MouseEvent<HTMLTableRowElement>) {
  if ((e.target as Element).closest("button, a, input, select, label, textarea")) return false;
  const selection = window.getSelection();
  return !(selection && !selection.isCollapsed && e.currentTarget.contains(selection.anchorNode));
}

/*
 * A press on a row that is not on a control of its own, handed to the row's link as the link would
 * take it. The link is stretched over the row by CSS, but Safari does not anchor it to the row, so
 * there the press lands on a cell instead. A press that ends a drag across a cell's text is a
 * selection, not a press; Cmd, Ctrl or Shift opens the link apart, as they would on the link.
 */
function follow(e: MouseEvent<HTMLTableRowElement>) {
  if (!onRowItself(e)) return;
  const link = e.currentTarget.querySelector<HTMLElement>(".records-link");
  if (link instanceof HTMLAnchorElement && (e.metaKey || e.ctrlKey || e.shiftKey)) {
    window.open(link.href, "_blank", "noopener");
    return;
  }
  link?.click();
}

export interface TableProps extends Omit<ComponentProps<"div">, "children"> {
  /** Names the table for assistive technology. */
  label: string;
  columns: TableColumn[];
  /** Rows open a detail beneath them: a trailing column holds the chevron. */
  expandable?: boolean;
  /** Controls for the rows, above the head: a search field, filter chips. */
  toolbar?: ReactNode;
  /** A line beneath the rows: how many are shown, where more are. Hidden with no rows. */
  footer?: ReactNode;
  /**
   * What an empty table says, in one sentence. With no rows the table draws no panel: the cutout
   * (`EmptyState`) stands in its place alone, as every empty list on the site does.
   */
  empty?: ReactNode;
  /** The action that fills the empty table, beneath its sentence (Add, Choose). */
  emptyAction?: ReactNode;
  /** Drop the head row, for a table whose rows name themselves (settings). */
  head?: boolean;
  children?: ReactNode;
}

/**
 * The one register for records: a real table, rows of cells under a head on the card panel, one
 * hairline between each, edge to edge. Columns are declared once; a row fills them by key. A row
 * may be a link, open a detail beneath it, or be the one open
 * now. On a phone the `wide` columns go and the rest keep their alignment. Density is a console's:
 * rows 36 on a desk and 44 on a phone, every cell 14, figures tabular, the head a small semibold
 * gray. A screen reader hears it as the table it is: each value under its column's name. Facts
 * about one thing, a name and its value, are `Facts`, not a table without a head.
 */
export function Table({
  label,
  columns,
  expandable = false,
  toolbar,
  footer,
  empty,
  emptyAction,
  head = true,
  className,
  children,
  ...rest
}: TableProps) {
  const rows = Array.isArray(children)
    ? children.flat().filter(Boolean)
    : children
      ? [children]
      : [];
  return (
    <TableContext.Provider value={{ columns, expandable }}>
      {/* The column's full width wherever it stands: in a stack that aligns its children to the
          leading edge, a table sized to its content ran past a sheet's edge or shrank to its
          words. */}
      <div className={cn("flex w-full min-w-0 flex-col gap-sm", className)} {...rest}>
        {toolbar ? (
          <div className="flex min-w-0 flex-col items-stretch gap-sm">{toolbar}</div>
        ) : null}
        {!rows.length && empty ? (
          <EmptyState action={emptyAction}>{empty}</EmptyState>
        ) : (
          <div className="records-panel scroll-quiet card-surface card-flat">
            <table aria-label={label} className="records">
              {head && rows.length ? (
                <thead>
                  <tr className="records-head">
                    {columns.map((c, i) => (
                      <th
                        key={c.key}
                        scope="col"
                        aria-sort={c.sort?.direction}
                        style={{ width: widthOf(columns, c) }}
                        className={cn(
                          "text-caption font-semibold text-ink-3",
                          SIZE[sizeOf(c, i === nameIndex(columns))],
                          c.alignment === "trailing" ? "text-end" : "text-start",
                          c.wide && "max-md:hidden",
                        )}
                      >
                        {c.sort ? <SortHeading column={c} sort={c.sort} /> : c.header}
                      </th>
                    ))}
                    {expandable ? (
                      <th scope="col" className="records-fit">
                        <span className="sr-only">{UI_COPY.details}</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
              ) : null}
              <tbody>{children}</tbody>
            </table>
          </div>
        )}
        {footer && rows.length ? (
          <div className="records-footer text-caption px-md text-ink-3">{footer}</div>
        ) : null}
      </div>
    </TableContext.Provider>
  );
}

export type TableRowProps<T extends ElementType = "a"> = {
  /** The cells, by column key. A column with no cell is left empty. */
  cells: Record<string, ReactNode>;
  /** The whole row goes somewhere: the record's own page. */
  href?: string;
  /** The link element, where it is not the provided router link. */
  as?: T;
  /** Opens beneath the row on a press; the table must be `expandable`. */
  detail?: ReactNode;
  /** The record open now, in a sheet over the table, or the one chosen: the fill. */
  selected?: boolean;
  /** The row is a choice: a press picks it, `selected` marks the pick. */
  onSelect?: () => void;
  disabled?: boolean;
  className?: string;
  /** The row element's own attributes: the drag handlers of a table whose rows are reordered. */
  rowProps?: ComponentProps<"tr">;
} & Omit<ComponentProps<T>, "as" | "className" | "children" | "href">;

/**
 * A record in a Table. A link row is one target and darkens a step on hover, its hairlines staying
 * put; its link is the row's name stretched over the row, so a control in another cell (a dismiss,
 * a switch) stays its own target above it. A choice row is the same with a button for its name.
 * An expandable row opens its detail from its chevron, or from a press anywhere on it that is not
 * on a control of its own, the chevron turning; any row may hold controls in its cells, and a
 * control never makes a row taller. Nothing moves or scales.
 */
export function TableRow<T extends ElementType = "a">({
  cells,
  href,
  as,
  detail,
  selected = false,
  onSelect,
  disabled = false,
  className,
  rowProps,
  ...rest
}: TableRowProps<T>) {
  const { columns, expandable } = useContext(TableContext);
  const names = nameIndex(columns);
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const Tag = (as ?? LinkElement) as ElementType;
  const stretched = Boolean(href || (onSelect && !disabled));
  /* A link row's link is its name, stretched over the whole row, so the row's own controls sit above it. */
  const named = (value: ReactNode) =>
    href ? (
      <Tag
        href={href}
        aria-current={selected ? "page" : undefined}
        className="records-link"
        {...rest}
      >
        {value}
      </Tag>
    ) : onSelect ? (
      <button
        type="button"
        aria-pressed={selected}
        disabled={disabled}
        onClick={onSelect}
        className="records-link text-start"
      >
        {value}
      </button>
    ) : (
      value
    );
  const toggle = expandable && detail ? () => setOpen((o) => !o) : undefined;
  /* A press anywhere on the row that is not on a control of its own opens an expandable row, or follows a link row. */
  const press = toggle
    ? (e: MouseEvent<HTMLTableRowElement>) => {
        if (onRowItself(e)) toggle();
      }
    : stretched
      ? follow
      : undefined;
  return (
    <>
      <tr
        data-row=""
        className={cn(
          "records-row",
          stretched && "records-linked",
          selected ? "bg-fill" : (href || detail || (onSelect && !disabled)) && "hover-wash",
          press && "cursor-pointer",
          disabled && "opacity-disabled",
          className,
        )}
        onClick={press}
        {...rowProps}
      >
        {columns.map((c, i) => (
          <td
            key={c.key}
            data-cell=""
            style={{ width: widthOf(columns, c) }}
            className={cn(
              KIND[c.kind ?? (i === names ? "primary" : "text")],
              SIZE[sizeOf(c, i === names)],
              c.alignment === "trailing" && "text-end",
              c.wide && "max-md:hidden",
              c.kind === "control" ? "records-control" : c.wrap ? "text-pretty" : "truncate",
            )}
          >
            <span
              className={cn(
                "flex min-w-0 items-center gap-sm",
                c.alignment === "trailing" && "justify-end",
              )}
            >
              <span
                className={cn(
                  "min-w-0",
                  c.kind === "control" ? "flex items-center" : c.wrap ? "text-pretty" : "truncate",
                )}
              >
                {i === names ? named(cells[c.key]) : cells[c.key]}
              </span>
            </span>
          </td>
        ))}
        {expandable ? (
          <td data-cell="" className="records-fit records-control text-end">
            {detail ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={detailId}
                aria-label={open ? UI_COPY.hideDetails : UI_COPY.showDetails}
                onClick={() => setOpen((o) => !o)}
                className={cn(
                  "-m-xs inline-flex size-hit-sm items-center justify-center rounded-pill text-ink-3 hover:text-ink-1",
                  focusRing,
                )}
              >
                <ChevronGlyph
                  direction="down"
                  className={cn(
                    "transition-transform duration-settle motion-reduce:transition-none",
                    open && "rotate-180",
                  )}
                />
              </button>
            ) : null}
          </td>
        ) : null}
      </tr>
      {detail && open ? (
        <tr className="records-detail" id={detailId}>
          <td colSpan={columns.length + 1}>{detail}</td>
        </tr>
      ) : null}
    </>
  );
}

export interface NamedCellProps {
  /** What the row is, on the first line. */
  name: ReactNode;
  /** The lines beneath it, each a caption (`Text font="caption"`, in its own color where one differs). */
  children?: ReactNode;
}

/**
 * A name with a line or two beneath it in a cell (a person and their email): one column, the lines set apart by the type's own leading and nothing more, so the
 * second line reads as the name's and never drifts from it. A stack with a gap of its own put
 * the space of a row between them.
 */
export function NamedCell({ name, children }: NamedCellProps) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate">{name}</span>
      {children}
    </span>
  );
}

export interface FactsProps extends Omit<ComponentProps<"div">, "children"> {
  /** Names the facts for assistive technology. */
  label: string;
  children?: ReactNode;
}

/**
 * Facts about one thing: an account, a source, a build. Each is a name in the third ink, in a
 * column as wide as the longest name, with its value beside it in the first ink, where the eye
 * already is, rather than across the panel at its far edge. The same panel, rows and hairlines as
 * a Table, with no head: the names are the head. A screen reader hears each value under its name.
 */
export function Facts({ label, className, children, ...rest }: FactsProps) {
  return (
    // The column's full width, as a Table's (above).
    <div
      className={cn("records-panel scroll-quiet card-surface card-flat w-full min-w-0", className)}
      {...rest}
    >
      <table aria-label={label} className="records records-facts">
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export type FactProps<T extends ElementType = "a"> = {
  /** What the fact is. */
  name: ReactNode;
  /** Its value: words, a figure, an ID, or a control that changes it. Long values wrap. */
  children?: ReactNode;
  /** The value is somewhere to go: the whole row links there. */
  href?: string;
  /** The link element, where it is not the provided router link. */
  as?: T;
  /**
   * A line beneath the name saying what it means, for a setting: the name takes the first ink
   * and the row's width, wrapping, and the value (its switch) fits at the trailing edge. `null` is
   * a setting whose name says enough: the same row, with no line beneath.
   */
  detail?: ReactNode;
  /**
   * The value is a row that scrolls sideways (a run of pills, a long ID or address, in a Rail):
   * its cell takes the width the name leaves and no more, so the row scrolls within it rather than widening the table.
   */
  scrolls?: boolean;
  /**
   * The value is prose, a paragraph or more: on a phone the name sits above it and the value takes
   * the row's whole width, where a name's share beside it left a narrow column of a few words.
   */
  long?: boolean;
  /**
   * A control after the value, outside a linked row's link: a glyph whose menu changes the
   * record, which stays its own target while the rest of the row follows the link.
   */
  accessory?: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className" | "children" | "href" | "name">;

/**
 * One fact in `Facts`. A value of words that runs to more lines keeps its name on its first line,
 * at the top, rather than midway down it. With `href` the row is one link, its value stretched over it. With
 * `detail` it is a setting: the name and its line take the width, the control fits beside them.
 */
export function Fact<T extends ElementType = "a">({
  name,
  children,
  href,
  as,
  detail,
  scrolls = false,
  long = false,
  accessory,
  className,
  ...rest
}: FactProps<T>) {
  const setting = detail !== undefined;
  // A value that is words alone: its name stands on its first line (`records-words`).
  const words = !setting && (typeof children === "string" || typeof children === "number");
  const Tag = (as ?? LinkElement) as ElementType;
  const value = (
    <span className="scroll-quiet flex min-w-0 items-center wrap-anywhere">
      {href ? (
        <Tag href={href} className="records-link" {...rest}>
          {children}
        </Tag>
      ) : (
        children
      )}
      {accessory}
    </span>
  );
  return (
    <tr
      data-row=""
      className={cn(
        "records-row records-fact",
        setting && "records-setting",
        words && "records-words",
        long && "records-long",
        href && "records-linked hover-wash cursor-pointer",
        className,
      )}
      onClick={href ? follow : undefined}
    >
      {setting ? (
        // A switch belongs at the end of this row. It must not size every other value.
        <td colSpan={2} data-cell="" className="text-subhead text-ink-1 tabular-nums">
          <div className="flex items-center gap-sm">
            <div className="min-w-0 flex-1 wrap-anywhere">
              <span className="flex items-center gap-sm">{name}</span>
              {detail !== null ? (
                <span className="text-caption block text-pretty text-ink-3">{detail}</span>
              ) : null}
            </div>
            {value}
          </div>
        </td>
      ) : (
        <>
          <th scope="row" className="text-subhead text-start font-normal records-fit text-ink-3">
            <span className="flex items-center gap-sm">{name}</span>
          </th>
          <td
            data-cell=""
            className={cn("text-subhead text-ink-1 tabular-nums", scrolls && "records-scrolls")}
          >
            {value}
          </td>
        </>
      )}
    </tr>
  );
}
