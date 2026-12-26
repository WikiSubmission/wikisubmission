import type { ComponentProps, ElementType, ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { CheckGlyph, PlusGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import { Text, type TextProps } from "./text.tsx";

/** A card's padding: `md` for compact content, `lg` (the sheet margin) for longer copy, `none` for a caller that owns its insets. */
const CARD_PADDING = { none: "", md: "p-md", lg: "p-sheet-margin" } as const;

/**
 * The only container: frosted glass (`card-surface`), edged by light, corners 20. One that holds
 * still under the pointer, unless what it holds opens something: then it takes `swell`.
 */
export function Card({
  padding = "md",
  className,
  children,
  ...rest
}: ComponentProps<"div"> & { padding?: keyof typeof CARD_PADDING }) {
  return (
    <div className={cn("card-surface rounded-card", CARD_PADDING[padding], className)} {...rest}>
      {children}
    </div>
  );
}

/**
 * A card that opens something and holds links or buttons of its own at its foot (`foot` on CardLink
 * and TileLink). A link cannot hold a link, so the card is laid out in two rows: the card's own link
 * covers both, its words in the first, and the foot stands over it in the second. The card is what
 * swells, so the foot moves with it. The link's words are one element.
 */
export function FootedLink({
  as: Tag,
  link,
  foot,
  behind,
  className,
  children,
}: {
  as: ElementType;
  /** What the card's link takes: where it goes, its ref, its handlers. */
  link: object;
  foot: ReactNode;
  /** What is drawn behind the words, a tile's geometry. */
  behind?: ReactNode;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div
      // Its two rows last: a caller arranges its words the same with a foot or without one.
      className={cn(
        "group swell relative isolate rounded-card",
        className,
        "grid grid-rows-[1fr_auto]",
      )}
    >
      {behind}
      <Tag
        className={cn(
          "relative col-start-1 row-span-2 row-start-1 grid min-w-0 grid-rows-subgrid rounded-card p-md",
          focusRing,
        )}
        {...link}
      >
        {children}
      </Tag>
      {/* Only what the foot holds takes the pointer: around it the card opens. */}
      <div className="pointer-events-none relative col-start-1 row-start-2 min-w-0 px-md pt-xs pb-md [&_:is(a,button)]:pointer-events-auto">
        {foot}
      </div>
    </div>
  );
}

export type CardLinkProps<T extends ElementType = "a"> = {
  /** The link element, where it is not the provider's router link, or a button. */
  as?: T;
  /** The page the reader is on: the stronger hairline at rest, and `aria-current`. */
  selected?: boolean;
  /** Links or buttons of the card's own at its foot, outside its link (`FootedLink`). */
  foot?: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className">;

/**
 * A card that is one link: the card surface, padded, with the focus ring. Hover steps its frost
 * (`.card-link`) and swells it a little, as drawn glass does, and a press swells it further
 * (`.swell`, which every card that opens something wears); its title is a `CardTitle`.
 */
export function CardLink<T extends ElementType = "a">({
  as,
  selected,
  foot,
  className,
  children,
  ...rest
}: CardLinkProps<T>) {
  const Tag = (as ?? LinkElement) as ElementType;
  if (foot)
    return (
      <FootedLink
        as={Tag}
        link={{ "aria-current": selected ? "page" : undefined, ...rest }}
        foot={foot}
        className={cn("card-surface card-link", selected && "border-hairline-2", className)}
      >
        {children}
      </FootedLink>
    );
  return (
    <Tag
      aria-current={selected ? "page" : undefined}
      className={cn(
        "group card-surface card-link swell rounded-card p-md",
        selected && "border-hairline-2",
        focusRing,
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * The title of a card that is one link (CardLink, TileLink, or any `group`): the primary ink,
 * a step quieter while the card is hovered. A label by default. White words on a picture
 * (`on-tile`) keep their ink: quieted there they read as gray, as if the card were disabled.
 */
export function CardTitle<T extends ElementType = "span">({
  as,
  font = "label",
  color = "primary",
  className,
  ...rest
}: TextProps<T>) {
  return (
    <Text
      as={(as ?? "span") as ElementType}
      font={font}
      color={color}
      className={cn(
        // The quieting is a color where it can be: an opacity moved the words to a layer of
        // their own while the pointer was over the card, which shifted them a hair.
        color === "primary" ? "card-title" : color !== "on-tile" && "group-hover:opacity-85",
        className,
      )}
      {...rest}
    />
  );
}

const LIST_VARIANT = {
  /** The enclosed register: a card's glass, corners 20. */
  panel: "overflow-hidden rounded-card card-surface card-flat",
  /** Rows on the page itself, parted by hairlines alone: verses in a reading column. */
  plain: "",
} as const;

export type ListProps<T extends ElementType = "div"> = {
  /** The list element: a div, or `ul` when the rows are list items. */
  as?: T;
  variant?: keyof typeof LIST_VARIANT;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className">;

/** Rows inside a panel with corners 20. Rows separate by hairline-1 and nothing else. */
export function List<T extends ElementType = "div">({
  as,
  variant = "panel",
  className,
  ...rest
}: ListProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag
      className={cn("flex flex-col divide-y divide-hairline-1", LIST_VARIANT[variant], className)}
      {...rest}
    />
  );
}

const THUMB_SHAPE = {
  /** A row's square, 44. */
  square: "size-hit",
  /** A painting in its own upright shape, 52 wide, for a card with a few lines beside it. */
  cover: "w-hit-lg aspect-cover",
} as const;

/**
 * A small picture inside its rim (`.artwork-edge`) at the control radius, on the plain fill until
 * the picture has loaded: a sura's painting in a row, an appendix's on its card. It fills its
 * shape (an image, or a tile). `number` stands over its lower trailing corner on a shade, which
 * comes in with the picture, never before it. The row or card names it, so the picture says
 * nothing to a screen reader.
 */
export function Thumb({
  number,
  shape = "square",
  className,
  children,
}: {
  number?: number | undefined;
  shape?: keyof typeof THUMB_SHAPE;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "artwork-edge relative shrink-0 overflow-hidden rounded-control bg-fill",
        THUMB_SHAPE[shape],
        className,
      )}
    >
      <span aria-hidden className="absolute inset-0">
        {children}
      </span>
      {number !== undefined ? (
        <span className="artwork-number absolute inset-0 flex items-end justify-end px-xs text-label leading-none font-bold tabular-nums text-accent-ink">
          {number}
        </span>
      ) : null}
    </span>
  );
}

export interface RowProps {
  /** A leading number in a column at least `lg` wide, as the apps set it, in `subhead` with tabular figures and the third ink. */
  leading?: ReactNode;
  /**
   * A small picture after the number, a `Thumb`: a sura's painting, cropped to its middle, so a
   * list keeps the posters' look at a row's height. It fills its square (an image, or a tile).
   */
  artwork?: ReactNode;
  /** The index on a shelf painting. Only the picture is decorative. */
  artworkNumber?: number | undefined;
  /** The title in `label` and the first ink. */
  title: ReactNode;
  /** A caption beneath the title. */
  meta?: ReactNode | undefined;
  /** A trailing figure in `subhead`, tabular. */
  trailing?: ReactNode | undefined;
  /** Dotted leader from the meta to the readout, as in a table of contents. */
  leader?: boolean;
  /** The row that is playing or open: accent wash, accent numeral, accent trailing label. */
  live?: boolean;
  /** Reserve a 20 slot for a checkmark and show it when selected. */
  selected?: boolean;
  /** What the unselected slot shows: nothing, or a plus when the row can be added. */
  mark?: "check" | "add";
  /** Let the title and meta wrap onto more lines, with the leading number aligned to its first line. */
  wrap?: boolean;
  href?: string | undefined;
  onClick?: (() => void) | undefined;
  className?: string | undefined;
}

/**
 * The index register, for a reader's lists (a table of contents, results): 44 minimum, padding
 * 16, gap 10, the title in the interface face with its meta beneath it. Hover is the wash and
 * nothing else. Records that explain or are managed are a Table, not a Row.
 */
export function Row({
  leading,
  artwork,
  artworkNumber,
  title,
  meta,
  trailing,
  leader,
  live,
  selected,
  mark = "check",
  wrap = false,
  href,
  onClick,
  className,
}: RowProps) {
  const leadingEl =
    leading !== undefined ? (
      <span
        className={cn(
          "text-subhead min-w-lg shrink-0 tabular-nums",
          live ? "text-accent" : "text-ink-3",
        )}
      >
        {leading}
      </span>
    ) : null;
  const artworkEl = artwork !== undefined ? <Thumb number={artworkNumber}>{artwork}</Thumb> : null;
  const selectedEl =
    selected !== undefined ? (
      <span
        className={cn(
          "flex size-icon-md shrink-0 items-center justify-center",
          selected ? "text-ink-1" : mark === "add" ? "text-ink-3" : "text-transparent",
        )}
        aria-hidden
      >
        {selected || mark === "check" ? <CheckGlyph /> : <PlusGlyph />}
      </span>
    ) : null;
  const line = (
    <>
      <span className={cn("flex min-w-0 flex-col", leader ? "shrink" : "flex-1")}>
        <span className={cn("text-label text-ink-1", !wrap && "truncate")}>{title}</span>
        {meta ? (
          <span className={cn("text-caption text-ink-3", !wrap && "truncate")}>{meta}</span>
        ) : null}
      </span>
      {leader ? <span className="leader" aria-hidden /> : null}
      {trailing !== undefined ? (
        <span
          className={cn(
            "shrink-0 tabular-nums",
            live ? "text-subhead text-accent" : "text-subhead text-ink-3",
          )}
        >
          {trailing}
        </span>
      ) : null}
    </>
  );
  const inner = (
    <>
      {leadingEl}
      {artworkEl}
      {line}
      {selectedEl}
    </>
  );
  const cls = cn(
    "flex min-h-hit w-full gap-sm px-md text-start",
    // A wrapped title aligns its number to its first line; beside a picture, all center on it.
    wrap && artwork === undefined ? "items-start py-sm" : "items-center py-xs",
    live ? "bg-accent-wash" : "hover-wash",
    focusRing,
    className,
  );
  if (href)
    return (
      <LinkElement
        href={href}
        onClick={onClick}
        className={cls}
        aria-current={live ? "page" : selected ? "true" : undefined}
      >
        {inner}
      </LinkElement>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls} aria-pressed={selected}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

const PILL_TONE = {
  quiet: "bg-fill text-ink-2",
  /* A hairline and no fill: a fact standing first among quiet tags, apart from them (where a group is based). */
  outline: "border border-hairline-2 text-ink-2",
  accent: "bg-tinted text-accent-ink",
  live: "bg-accent-wash text-accent",
  /* The accent on its wash with no live dot: a mark that holds of a row (Nearby), not a state. */
  wash: "bg-accent-wash text-accent",
  /* The danger ink on its own wash, as the system tints a badge. Marks the exception, never the norm. */
  danger: "bg-danger-wash text-danger",
  /* The success ink on its wash: a standing condition that is as it should be (the real backend), never a mark on a page where things worked. */
  success: "bg-success-wash text-success",
} as const;

const DOT = "size-xs rounded-full bg-accent"; // tokens-allow: a 6 pixel dot is a circle, not a capsule control

const PILL_SIZE = {
  /** 24 tall, padding 10, in label-sm. Beside body text. */
  regular: "text-label-sm h-icon-lg px-sm rounded-pill",
  /** 16 tall, padding 6, in caption. Beside caption text, so it sits at the line height. */
  small: "text-caption h-icon-sm px-xs rounded-pill",
} as const;

/**
 * A state badge, a capsule, sentence case, on one line: a capsule is one line tall, so a label
 * that wrapped spilled out of it over its neighbors. With `fullText` the pill may narrow to its
 * column, its words ending in an ellipsis, and the whole label shows on hover and to a reader.
 */
export function Pill({
  tone = "quiet",
  size = "regular",
  className,
  children,
  fullText,
  ...rest
}: ComponentProps<"span"> & {
  tone?: keyof typeof PILL_TONE;
  size?: keyof typeof PILL_SIZE;
  fullText?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-xs whitespace-nowrap",
        // Above a link row's stretched link, which would otherwise take the hover from its title.
        fullText && "relative z-raised min-w-0 max-w-full overflow-hidden",
        PILL_SIZE[size],
        PILL_TONE[tone],
        className,
      )}
      {...rest}
      {...(fullText ? { title: fullText, role: "img", "aria-label": fullText } : {})}
    >
      {tone === "live" ? <span className={DOT} aria-hidden /> : null}
      {fullText && typeof children === "string" ? (
        <span className="min-w-0 truncate">{children}</span>
      ) : (
        children
      )}
    </span>
  );
}
