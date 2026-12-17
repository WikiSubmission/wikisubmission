import type { DesignTokens } from "@ws/tokens";
import type { ComponentProps, ElementType, ReactNode } from "react";
import { cn } from "./cn.ts";

/*
 * The widths a group of content may cap itself at, from the manifest's screen set. Shell owns the
 * page's column; these are for a stack inside it that should stop short of the column, such as a
 * lede or a form. Naming them here is what keeps `max-w-*` out of the apps.
 */
export const WIDTH = {
  wide: "max-w-wide",
  reading: "max-w-reading",
  narrow: "max-w-narrow",
  sheet: "max-w-sheet",
  status: "max-w-status",
} as const satisfies Partial<Record<keyof DesignTokens["screen"], string>>;
export type StackWidth = keyof typeof WIDTH;

/*
 * The spacing scale, as SwiftUI's `spacing:` takes a number: xs 6, sm 10, md 16, lg 28, xl 40.
 * Literal so Tailwind sees the classes; typed so the manifest owns the names.
 */
const GAP = {
  xs: "gap-xs",
  sm: "gap-sm",
  md: "gap-md",
  lg: "gap-lg",
  xl: "gap-xl",
} as const satisfies Partial<Record<keyof DesignTokens["space"], string>>;
const PADDING = {
  xs: "p-xs",
  sm: "p-sm",
  md: "p-md",
  lg: "p-lg",
  xl: "p-xl",
} as const satisfies Record<Spacing, string>;
export type Spacing = keyof typeof GAP;

type Common<T extends ElementType> = {
  as?: T;
  /** The space between children. */
  spacing?: Spacing;
  /** The space inside the edge. */
  padding?: Spacing;
  children?: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "children" | "className">;

const LEADING = {
  leading: "items-start",
  center: "items-center",
  trailing: "items-end",
} as const;

export type VStackProps<T extends ElementType = "div"> = Common<T> & {
  /** Where children sit across the column. Unset, they stretch to its width. */
  alignment?: keyof typeof LEADING;
  /** The widest the group grows, from the manifest's screen set. Shell keeps the page's column. */
  width?: StackWidth;
};

/** Children in a column, `spacing` apart: SwiftUI's VStack. The way an app spaces siblings. */
export function VStack<T extends ElementType = "div">({
  as,
  spacing = "sm",
  padding,
  alignment,
  width,
  className,
  ...rest
}: VStackProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag
      className={cn(
        "flex flex-col",
        GAP[spacing],
        padding && PADDING[padding],
        alignment && LEADING[alignment],
        width && WIDTH[width],
        className,
      )}
      {...rest}
    />
  );
}

const VERTICAL = {
  top: "items-start",
  center: "items-center",
  bottom: "items-end",
  baseline: "items-baseline",
  stretch: "items-stretch",
} as const;

export type HStackProps<T extends ElementType = "div"> = Common<T> & {
  /** Where children sit along the row's height. Centered by default, as in SwiftUI. */
  alignment?: keyof typeof VERTICAL;
  /** Let children flow onto more lines when the row runs out. */
  wrap?: boolean;
};

/** Children in a row, `spacing` apart and centered on each other: SwiftUI's HStack. */
export function HStack<T extends ElementType = "div">({
  as,
  spacing = "sm",
  padding,
  alignment = "center",
  wrap,
  className,
  ...rest
}: HStackProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag
      className={cn(
        "flex flex-row",
        GAP[spacing],
        padding && PADDING[padding],
        VERTICAL[alignment],
        wrap && "flex-wrap",
        className,
      )}
      {...rest}
    />
  );
}

/** Takes the free space in a stack, pushing what follows to the far end: SwiftUI's Spacer. */
export function Spacer() {
  return <span aria-hidden className="flex-1" />;
}

const COLS = {
  1: "md:grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
} as const;
const LG_COLS = {
  1: "lg:grid-cols-1",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
} as const;
// A sheet can be much narrower than the window that contains it.
const CONTAINER_COLS = {
  1: "@sheet:grid-cols-1",
  2: "@sheet:grid-cols-2",
  3: "@sheet:grid-cols-3",
  4: "@sheet:grid-cols-4",
} as const;
const WIDE_CONTAINER_COLS = {
  1: "@wide:grid-cols-1",
  2: "@wide:grid-cols-2",
  3: "@wide:grid-cols-3",
  4: "@wide:grid-cols-4",
  5: "@wide:grid-cols-5",
  6: "@wide:grid-cols-6",
} as const;
const BASE_COLS = { 1: "grid-cols-1", 2: "grid-cols-2" } as const;

export type GridProps<T extends ElementType = "div"> = Common<T> & {
  /** Columns from the narrow breakpoint. */
  cols: keyof typeof COLS;
  /** Respond to the nearest @container at the sheet and wide widths. */
  contained?: boolean;
  /** Columns below the narrow breakpoint: one unless the items are small enough for two. */
  base?: keyof typeof BASE_COLS;
  /** Columns from the wide breakpoint, when the desk has room for more. */
  lg?: keyof typeof LG_COLS;
  alignment?: keyof typeof VERTICAL;
};

/** A grid that stacks on a phone, opens to `cols` from the narrow breakpoint, and to `lg` on a wide desk. */
export function Grid<T extends ElementType = "div">({
  as,
  cols,
  contained = false,
  base,
  lg,
  spacing = "sm",
  padding,
  alignment,
  className,
  ...rest
}: GridProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag
      className={cn(
        "grid",
        base && BASE_COLS[base],
        contained ? CONTAINER_COLS[cols] : COLS[cols],
        lg && (contained ? WIDE_CONTAINER_COLS[lg] : LG_COLS[lg]),
        GAP[spacing],
        padding && PADDING[padding],
        alignment && VERTICAL[alignment],
        className,
      )}
      {...rest}
    />
  );
}
