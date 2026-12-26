import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ComponentProps,
  ElementType,
  ReactNode,
} from "react";
import { cn, focusRing } from "./cn.ts";
import { ArrowGlyph, ChevronGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";
import type { ControlSize } from "./size.ts";
import { FONT, type Font, Text, type TextProps, textClasses } from "./text.tsx";

/*
 * One outer box: 32 tall (44 large, 26 small), padding 12 (20 large, 10 small), a capsule, medium
 * label, edged as liquid glass. Regular is the default; a hero action asks for large, an action
 * inside a table's row for small. The one that leads is tinted glass in the accent; the rest are
 * glass without it.
 */
const BASE = cn(
  "press glass-edge inline-flex shrink-0 items-center justify-center gap-xs whitespace-nowrap rounded-pill disabled:pointer-events-none disabled:opacity-disabled",
  focusRing,
);
const SIZE = {
  large: "h-hit px-control-x text-label-sm",
  regular: "h-hit-sm px-control-x-sm text-label-sm",
  small: "h-hit-xs px-control-x-xs text-label-sm",
} as const satisfies Record<ControlSize, string>;
const VARIANT = {
  /**
   * The standing secondary control: the panel with its hairline. Hover tints its own fill a step,
   * the tint laid over the panel (`hover-tint`), so it stays solid over a picture.
   */
  bordered: "hover-tint border border-hairline-1 bg-panel text-ink-1",
  /** The one action that leads: tinted glass, the accent frosted with a sheen. */
  primary: "button-primary glass-tinted",
  /** The floating glass, for a control over the page, a picture or a bar. */
  glass: "bar-float text-ink-1",
} as const;

/** A small bordered button, an action inside a table's row and many to a screen: the stylesheet's glass. */
const QUIET = "glass-rest hover-tint border border-transparent text-ink-1";

export type ButtonVariant = keyof typeof VARIANT;

export interface ButtonStyle {
  /** `bordered` unless it leads (`primary`) or floats (`glass`). */
  variant?: ButtonVariant | undefined;
  size?: ControlSize | undefined;
  /** The action is a loss (remove, delete): the label takes the danger ink. Never on `primary`. */
  destructive?: boolean | undefined;
  /** It says a state that is as it should be (Live): the success ink on its wash. */
  positive?: boolean | undefined;
}

function buttonClasses(
  { variant = "bordered", size = "regular", destructive = false, positive = false }: ButtonStyle,
  className?: string,
) {
  const quiet = variant === "bordered" && size === "small";
  return cn(
    BASE,
    SIZE[size],
    quiet ? QUIET : VARIANT[variant],
    destructive && "text-danger",
    positive && "bg-success-wash text-success",
    className,
  );
}

/* The glass a button is made of, painted in its own fill; a small bordered one keeps the stylesheet's. */
function ButtonGlass({ variant = "bordered", size = "regular" }: ButtonStyle) {
  if (size === "small" && variant === "bordered") return null;
  return <LiquidGlass />;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyle {}

/**
 * Bordered by default, the panel with its hairline, for every action that does not lead. Primary
 * is tinted glass, the accent frosted with a sheen, for the one action that does: one per view.
 * Glass is the floating glass in the first ink, for a control that floats over the page or a
 * picture. Positive says a state that is as it should be. Destructive keeps the variant and sets the label in the danger ink, only for a loss.
 */
export function Button({
  variant,
  size,
  destructive,
  positive,
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, destructive, positive }, className)}
      {...props}
    >
      <ButtonGlass variant={variant} size={size} />
      {children}
    </button>
  );
}

export type ButtonLinkProps<T extends ElementType = "a"> = ButtonStyle & {
  /** The link element: the app's router link by default for an address inside the site, else an anchor. */
  as?: T;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className">;

/** A Button's shape and variants as a link, for an action that goes somewhere. */
export function ButtonLink<T extends ElementType = "a">({
  as,
  variant,
  size,
  destructive,
  positive,
  className,
  children,
  ...props
}: ButtonLinkProps<T>) {
  const Tag = (as ?? LinkElement) as ElementType;
  return (
    <Tag className={buttonClasses({ variant, size, destructive, positive }, className)} {...props}>
      <ButtonGlass variant={variant} size={size} />
      {children}
    </Tag>
  );
}

/*
 * The one inline link's look, for the link a primitive renders and for a run of text that sets its
 * own anchors (the reader's notes), so both change together. A glyph after the words (an arrow
 * out) stays on their line: the base styles make an svg a block.
 */
const textLinkClasses =
  "rounded-control text-accent underline decoration-hairline-2 underline-offset-2 hover:text-accent-pressed [&>svg]:inline-block [&>svg]:align-middle";

/**
 * TextLink's twin for an action inside a line of copy ("Clear chat" after the chat's reminder):
 * the same accent and underline in the size of the text around it, a button rather than a link.
 */
export function TextButton({
  font,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { font?: Font }) {
  return (
    <button
      type={type}
      className={cn(font && FONT[font], textLinkClasses, focusRing, className)}
      {...props}
    />
  );
}

/** The one inline link: accent, underlined, everywhere it appears in copy. Color is the whole hover. */
export function TextLink({
  font,
  className,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { font?: Font }) {
  return (
    <LinkElement
      className={cn(font && FONT[font], textLinkClasses, focusRing, className)}
      {...props}
    />
  );
}

export type NavLinkProps<T extends ElementType = "a"> = TextProps<T> & {
  /**
   * Where the reader already is: the same color at rest and under the pointer, and
   * `aria-current="page"`. Pass `aria-current` to say otherwise (`"true"` for a group that holds
   * the page).
   */
  selected?: boolean;
  /** Use primary when weight distinguishes the current link in a row of plain names. */
  selectedColor?: "accent" | "primary";
};

/**
 * The one navigation link, and the one plain control in a bar: the second ink at rest, the
 * first on hover, never underlined; one in the accent deepens to the pressed accent on hover, as
 * a text link does, rather than turning to the first ink. The navbar's menu, the footer's site map, a bar's picker and glyph
 * buttons all take it, through `as` when they are a button. It is inline, so the text alone is
 * the target and the empty run of a row is not. `selected` keeps its color on hover.
 */
export function NavLink<T extends ElementType = "a">({
  as,
  font = "subhead",
  color = "secondary",
  selected = false,
  selectedColor = "accent",
  className,
  ...rest
}: NavLinkProps<T>) {
  return (
    <Text
      as={(as ?? LinkElement) as ElementType}
      font={font}
      color={selected ? selectedColor : color}
      {...(selected ? { "aria-current": "page" } : {})}
      className={cn(
        "inline-flex items-center rounded-control",
        // Hover deepens a link's own color: a quiet one to the first ink, an accent one to the
        // pressed accent, as `TextLink` does; one turned from the accent to white read as a flicker.
        // One already in the first ink (a heading that leads to its page) has none deeper, so it
        // eases to the second, or the pointer over it changed nothing.
        !selected &&
          (color === "accent"
            ? "hover:text-accent-pressed"
            : color === "primary"
              ? "hover:text-ink-2"
              : "hover:text-ink-1"),
        focusRing,
        className,
      )}
      {...rest}
    />
  );
}

export type MoreLinkProps<T extends ElementType = "a"> = Omit<
  ButtonLinkProps<T>,
  "variant" | "size" | "destructive"
> & {
  /** The glyph before the label: an arrow unless the set has a shape of its own, as a grid of cards does. */
  glyph?: ReactNode;
};

/**
 * The way from a row or a short list to the whole set it samples ("Browse all"), set beneath it:
 * a glass button with a glyph before its label, as every button sets one: an arrow, or the set's
 * own shape. One per row at most. It takes the app's router link, or a button, through `as`.
 */
export function MoreLink<T extends ElementType = "a">({
  as,
  className,
  children,
  glyph,
  ...rest
}: MoreLinkProps<T>) {
  const Tag = (as ?? LinkElement) as ElementType;
  return (
    <Tag className={buttonClasses({ variant: "glass" }, cn("self-start", className))} {...rest}>
      <LiquidGlass />
      {glyph ?? <ArrowGlyph />}
      {children}
    </Tag>
  );
}

export interface PickerButtonProps extends ComponentProps<"button"> {
  /** Whether what it opens is open, which turns the chevron over. */
  open?: boolean;
}

/**
 * A bar's picker: the current choice in a bold label with a down chevron after it, a step
 * quieter on hover. It opens a sheet or a menu of the choices (a sura, a document, a section).
 */
export function PickerButton({
  open,
  className,
  children,
  type = "button",
  ...props
}: PickerButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        textClasses("label-sm"),
        "inline-flex h-hit-sm items-center gap-xs whitespace-nowrap rounded-pill hover:text-ink-2",
        focusRing,
        className,
      )}
      {...props}
    >
      {children}
      <ChevronGlyph
        direction="down"
        className={cn(
          "shrink-0 transition-transform duration-settle motion-reduce:transition-none",
          open && "rotate-180",
        )}
      />
    </button>
  );
}
