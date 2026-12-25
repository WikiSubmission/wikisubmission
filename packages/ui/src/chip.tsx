import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ComponentProps,
  ElementType,
  ReactNode,
  Ref,
} from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { ArrowOutGlyph, ChevronGlyph, CloseGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";
import { Rail } from "./rail.tsx";
import type { ControlSize } from "./size.ts";

/** A chip is regular (32) or small (26 in the caption, its target still 32); never large. */
export type ChipSize = Exclude<ControlSize, "large">;

/*
 * One chip at rest, whether it is a button or a link: the panel with its hairline in the second
 * ink, as a filter stands (ghost chips were retired), prominent glass once it holds the state.
 * Over the dock it is the floating glass instead.
 */
const CHIP_VARIANT = {
  bordered: "hover-tint border-hairline-1 bg-panel text-ink-2 hover:text-ink-1",
  glass: "bar-float border-transparent text-ink-1",
} as const;
export type ChipVariant = keyof typeof CHIP_VARIANT;
const SELECTED = "glass-prominent border-transparent";
/* The small capsule sits inside a full-height target, so the target stays 32 as the shape shrinks. */
const CAPSULE = {
  regular: "text-label-sm h-hit-sm px-control-x-sm",
  small: "text-caption min-h-hit-xs px-control-x-xs",
} as const satisfies Record<ChipSize, string>;

/* What a dismissable chip says, wrapped where a row is too narrow. A glyph and a quieter note among
   its words stand beside them, as in a chip without the x. */
const WORDS = "flex min-w-0 items-center gap-xs [overflow-wrap:anywhere]";

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  children: ReactNode;
  /** The chip that holds the current state. */
  selected?: boolean;
  /** A glyph before the label, in the label's ink: the book's Chapters, Appendices, Explore. */
  icon?: ReactNode;
  /** A count after the label, in the secondary ink: "Verses 248". */
  count?: ReactNode;
  /** Adds a small dismiss control inside the chip. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** `small` is a 26 capsule in the caption, for a dense bar. A dismissable chip is always regular. */
  size?: ChipSize;
}

/**
 * A compact filter: the panel with its hairline, prominent glass when selected. Counts stay
 * secondary. Its target remains 32 tall at either size; selecting a filter never scales the
 * control.
 */
export function Chip({
  children,
  selected,
  icon,
  count,
  onDismiss,
  dismissLabel = UI_COPY.remove,
  size = "regular",
  className,
  type = "button",
  ...rest
}: ChipProps) {
  const tone = selected ? SELECTED : CHIP_VARIANT.bordered;
  const glyph =
    icon !== undefined ? (
      <span aria-hidden className="inline-flex shrink-0">
        {icon}
      </span>
    ) : null;
  const figure =
    count !== undefined ? (
      <span className={cn("tabular-nums", !selected && "text-ink-3")}>{count}</span>
    ) : null;
  if (size === "small" && !onDismiss)
    return (
      <button
        type={type}
        className={cn(
          // As wide as its words, never past its row: words longer than the row wrap within it.
          "group inline-flex min-h-hit-sm max-w-full shrink-0 items-center rounded-pill disabled:pointer-events-none disabled:opacity-disabled",
          focusRing,
          className,
        )}
        aria-pressed={selected}
        {...rest}
      >
        <span
          className={cn(
            "choice inline-flex min-w-0 items-center gap-xs rounded-pill border text-start",
            CAPSULE.small,
            selected
              ? SELECTED
              : "group-hover-tint border-hairline-1 bg-panel text-ink-2 group-hover:text-ink-1",
          )}
        >
          <LiquidGlass chosen={selected} />
          {glyph}
          {children}
          {figure}
        </span>
      </button>
    );
  return (
    <span
      className={cn(
        "choice text-label-sm inline-flex shrink-0 items-center rounded-pill border",
        onDismiss ? "min-h-hit-sm max-w-full" : "h-hit-sm whitespace-nowrap",
        tone,
        className,
      )}
    >
      <LiquidGlass chosen={selected} />
      <button
        type={type}
        className={cn(
          "inline-flex items-center gap-xs rounded-pill ps-control-x-sm disabled:pointer-events-none disabled:opacity-disabled",
          // Stretched, not sized to a height a block may not give it, or its words sit at the top.
          onDismiss
            ? "min-w-0 self-stretch pe-0 text-start whitespace-normal"
            : "h-full pe-control-x-sm",
          focusRing,
        )}
        aria-pressed={selected}
        {...rest}
      >
        {glyph}
        {onDismiss ? <span className={WORDS}>{children}</span> : children}
        {figure}
      </button>
      {onDismiss ? (
        // The whole 32 square is the target; the glyph sits at its center, which is where the
        // 20 glyph with its margins used to fall, so the chip is the same width.
        <button
          type="button"
          aria-label={dismissLabel}
          onClick={onDismiss}
          className={cn(
            "press inline-flex size-hit-sm shrink-0 items-center justify-center rounded-pill",
            !selected && "text-ink-2 hover:text-ink-1",
            focusRing,
          )}
        >
          <CloseGlyph />
        </button>
      ) : null}
    </span>
  );
}

export interface ChipLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  children: ReactNode;
  /** The link to where the reader already is: prominent glass, as a selected Chip, and `aria-current`. */
  selected?: boolean;
  /** `small` is a 26 capsule in the caption, for a dense run such as sources. */
  size?: ChipSize;
  /** `bordered` on a page; `glass` is the floating glass, for a chip above the dock. */
  variant?: ChipVariant;
  /** Adds a small dismiss control inside the chip, its own target beside the link. */
  onDismiss?: () => void;
  dismissLabel?: string;
  ref?: Ref<HTMLAnchorElement> | undefined;
}

/**
 * A chip that goes somewhere: the same capsule as a Chip, colored on hover, never scaled. The
 * small size keeps its 26 capsule as the visible shape but the link itself stays 32 tall, so a
 * finger has the same target on a dense run as on any other control.
 */
export function ChipLink({
  children,
  selected,
  size = "regular",
  variant = "bordered",
  onDismiss,
  dismissLabel = UI_COPY.remove,
  className,
  ...rest
}: ChipLinkProps) {
  // Where the reader already is, said aloud as well as shown.
  const current = selected ? ("page" as const) : undefined;
  const capsule = cn(
    "choice inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-pill border",
    CAPSULE[size],
    selected ? SELECTED : CHIP_VARIANT[variant],
  );
  // A dismissable chip is always regular: the capsule holds the link and, after it, the dismiss
  // as its own 32 target, drawn as a Chip's is.
  if (onDismiss)
    return (
      <span
        className={cn(
          "choice text-label-sm inline-flex shrink-0 items-center rounded-pill border",
          "min-h-hit-sm max-w-full",
          selected ? SELECTED : CHIP_VARIANT[variant],
          className,
        )}
      >
        <LiquidGlass chosen={selected} />
        <LinkElement
          aria-current={current}
          className={cn(
            "inline-flex min-w-0 self-stretch items-center gap-xs rounded-pill ps-control-x-sm pe-0 text-start whitespace-normal",
            focusRing,
          )}
          {...rest}
        >
          <span className={WORDS}>{children}</span>
        </LinkElement>
        <button
          type="button"
          aria-label={dismissLabel}
          onClick={onDismiss}
          className={cn(
            "press inline-flex size-hit-sm shrink-0 items-center justify-center rounded-pill",
            !selected && variant === "bordered" && "text-ink-2 hover:text-ink-1",
            focusRing,
          )}
        >
          <CloseGlyph />
        </button>
      </span>
    );
  if (size === "small")
    return (
      <LinkElement
        aria-current={current}
        className={cn(
          "inline-flex h-hit-sm shrink-0 items-center rounded-pill",
          focusRing,
          className,
        )}
        {...rest}
      >
        <span className={capsule}>
          <LiquidGlass chosen={selected} />
          {children}
        </span>
      </LinkElement>
    );
  return (
    <LinkElement aria-current={current} className={cn(capsule, focusRing, className)} {...rest}>
      <LiquidGlass chosen={selected} />
      {children}
    </LinkElement>
  );
}

export interface ChipGroupProps {
  /** What the chips choose, read aloud as the group's name. */
  label: string;
  /** One line that scrolls sideways, for a set that may outgrow the row; otherwise the chips wrap. */
  scroll?: boolean;
  /** Show the group name above its choices. */
  visibleLabel?: boolean;
  className?: string;
  children: ReactNode;
}

/** A set of chips that choose one thing (a filter, a weight): a named group, wrapping or scrolling. */
export function ChipGroup({
  label,
  scroll,
  visibleLabel = false,
  className,
  children,
}: ChipGroupProps) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className={visibleLabel ? "text-caption mb-xs text-ink-3" : "sr-only"}>
        {label}
      </legend>
      {scroll ? (
        <Rail className="gap-xs">{children}</Rail>
      ) : (
        <div className="flex flex-wrap gap-xs">{children}</div>
      )}
    </fieldset>
  );
}

/*
 * A round 32 glyph: no fill of its own, the second ink turning to the first on hover, so a row of
 * them stays quiet on the surface it sits on; or the floating glass in the first ink, for a glyph
 * over a page or a sheet, as the dock's buttons and a shelf's arrows are.
 */
const GLYPH_VARIANT = {
  plain: "text-ink-2 hover:text-ink-1",
  glass: "bar-float text-ink-1",
} as const;
export type GlyphVariant = keyof typeof GLYPH_VARIANT;
const GLYPH =
  "inline-flex size-hit-sm shrink-0 items-center justify-center rounded-pill [&>svg]:shrink-0";

export interface GlyphLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  /** The link element, where it is not the provider's router link. */
  as?: ElementType;
  /** Required: a glyph carries no text of its own. */
  "aria-label": string;
  href: string;
  /** `plain` among a row of glyph buttons; `glass` floating over a page or a sheet. */
  variant?: GlyphVariant;
  children: ReactNode;
}

/** A glyph that goes somewhere: a 32 round target, colored on hover, never scaled. */
export function GlyphLink({ as, children, className, variant = "plain", ...rest }: GlyphLinkProps) {
  const Tag = (as ?? LinkElement) as ElementType;
  return (
    <Tag className={cn(GLYPH, GLYPH_VARIANT[variant], focusRing, className)} {...rest}>
      {variant === "glass" ? <LiquidGlass /> : null}
      {children}
    </Tag>
  );
}

export interface GlyphButtonProps extends ComponentProps<"button"> {
  /** Required: a glyph carries no text of its own. */
  "aria-label": string;
  /** `plain` among a row of glyph buttons; `glass` floating over a page or a sheet. */
  variant?: GlyphVariant;
  children: ReactNode;
}

/**
 * A glyph that does something, for a row of actions on an object (a verse's copy, share, ask): a
 * 32 round target with no fill of its own. The second ink at rest, the first on hover, never scaled.
 */
export function GlyphButton({
  children,
  className,
  type = "button",
  variant = "plain",
  ...rest
}: GlyphButtonProps) {
  return (
    <button
      type={type}
      className={cn(GLYPH, GLYPH_VARIANT[variant], focusRing, className)}
      {...rest}
    >
      {variant === "glass" ? <LiquidGlass /> : null}
      {children}
    </button>
  );
}

/**
 * The mark at the end of a card or a row that is itself one link: a chevron where it opens a page
 * here, or, `out`, the arrow for one elsewhere. A round of the floating glass as large as a copy
 * button, so the marks down a column are one size, and it swells and gives as a control does when
 * the pointer is anywhere on the link. Never pressed itself, and never on a shelf's many cards.
 */
export function OpenMark({ out = false, className }: { out?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn(GLYPH, GLYPH_VARIANT.glass, "size-hit-xs", className)}>
      <LiquidGlass within="a, .records-linked" />
      {out ? <ArrowOutGlyph /> : <ChevronGlyph />}
    </span>
  );
}
