import type { TypeRole } from "@ws/tokens";
import type { ComponentProps, ElementType, ReactNode } from "react";
import { cn } from "./cn.ts";
import { type StackWidth, WIDTH } from "./stack.tsx";

/*
 * Class maps are literal so Tailwind can see them, and typed against the manifest so a role added
 * or removed there is a compile error here, never a silent no-op.
 */
export const FONT = {
  display: "text-display",
  hero: "text-hero",
  "page-title": "text-page-title",
  title: "text-title",
  heading: "text-heading",
  reading: "text-reading",
  verse: "text-verse",
  body: "text-body",
  lead: "text-lead",
  numeral: "text-numeral",
  label: "text-label",
  "label-sm": "text-label-sm",
  subhead: "text-subhead",
  statement: "text-statement",
  caption: "text-caption",
  badge: "text-badge",
  quote: "text-quote",
  arabic: "text-arabic",
} as const satisfies Record<TypeRole, string>;

export type Font = TypeRole;

/** Apple's label colors: primary, secondary, tertiary, then the accent and the states. */
export const COLOR = {
  primary: "text-ink-1",
  secondary: "text-ink-2",
  tertiary: "text-ink-3",
  accent: "text-accent",
  /** The ink on a colored tile, white in both appearances. */
  "on-tile": "text-accent-ink",
  danger: "text-danger",
  /** Between: a limit past half spent, as the app's usage gauge turns amber. */
  warning: "text-warning",
  success: "text-success",
} as const;

export type Color = keyof typeof COLOR;

/**
 * The color each font takes unless told otherwise: titles, the reading and `label-sm` in the primary
 * ink, copy and `label` in the secondary, captions in the tertiary. Pass `color` only to differ.
 */
const DEFAULT_COLOR = {
  display: "primary",
  hero: "primary",
  "page-title": "primary",
  title: "primary",
  heading: "primary",
  reading: "primary",
  verse: "primary",
  body: "secondary",
  lead: "secondary",
  numeral: "primary",
  label: "secondary",
  "label-sm": "primary",
  subhead: "secondary",
  statement: "tertiary",
  caption: "tertiary",
  badge: "tertiary",
  quote: "primary",
  arabic: "primary",
} as const satisfies Record<Font, Color>;

/*
 * A step inside a run of a font, as `.fontWeight` is: light for prose set apart as an overview,
 * book for the Quran's verses (between the light and the regular, which the system's variable face
 * draws as a true step, a face with fixed weights as its light), medium, or semibold for a
 * stressed word. The browser's own 700 against the reading face's 400 reads as a different voice.
 */
const WEIGHT = {
  light: "font-light",
  book: "font-[350]", // tokens-allow: the web's verses only, a step the app's regular has no need of
  regular: "font-normal",
  medium: "font-medium",
  semibold: "font-semibold",
} as const;

export type TextProps<T extends ElementType = "p"> = {
  as?: T;
  /** The type role: face, size, leading, weight and line breaking from the manifest. Body by default. */
  font?: Font;
  /** The ink. Each font has its own default; pass one only to differ. */
  color?: Color;
  weight?: keyof typeof WEIGHT;
  /** The measure a line of copy stops at, from the manifest's screen set. */
  width?: StackWidth;
  children?: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "color" | "children" | "className">;

/** The classes for a font in a color, for a primitive that renders its own element. */
export const textClasses = (font: Font, color: Color = DEFAULT_COLOR[font]) =>
  cn(FONT[font], COLOR[color]);

/**
 * Every piece of text in an app goes through Text, as in SwiftUI: `<Text font="title">`. Titles
 * that grow with the screen (hero, display) do so on their own. Raw `text-*` classes are for
 * packages/ui only.
 */
export function Text<T extends ElementType = "p">({
  as,
  font = "body",
  color,
  weight,
  width,
  className,
  ...rest
}: TextProps<T>) {
  const Tag = (as ?? "p") as ElementType;
  const arabic = font === "arabic";
  return (
    <Tag
      className={cn(
        textClasses(font, color),
        weight && WEIGHT[weight],
        width && WIDTH[width],
        className,
      )}
      {...(arabic ? { dir: "rtl", lang: "ar" } : {})}
      {...rest}
    />
  );
}

/**
 * Arabic inside a line of other text: a word or a phrase the reading quotes. It takes the Arabic
 * face at a touch above the surrounding size, since Arabic reads smaller at the same size, and
 * sets its own direction. For Arabic that stands alone, use the `arabic` font.
 */
export function ArabicInline({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span dir="rtl" lang="ar" className={cn("arabic-inline", className)}>
      {children}
    </span>
  );
}

/**
 * The line under a title at `hero` or `display` size, saying what the page or the section is: the
 * heading's size at the light weight in the second ink, so it reads as the title's second line and
 * not as body copy. Every such line is this one, a page's header and the front page's sections alike.
 */
export function Lede({
  color = "secondary",
  width = "sheet",
  className,
  children,
}: Pick<TextProps, "color" | "width" | "className" | "children">) {
  return (
    <Text
      font="heading"
      weight="light"
      color={color}
      width={width}
      className={cn("text-pretty", className)}
    >
      {children}
    </Text>
  );
}
