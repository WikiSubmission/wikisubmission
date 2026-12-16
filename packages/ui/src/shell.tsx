import type { ComponentProps, ReactNode } from "react";
import { BACKDROP_HOST, Backdrop, type BackdropKind, type BackdropPlace } from "./backdrop.tsx";
import { cn } from "./cn.ts";
import { Reveal } from "./reveal.tsx";
import type { ControlSize } from "./size.ts";
import { WIDTH as STACK_WIDTH } from "./stack.tsx";
import { Text } from "./text.tsx";

/* The stack's widths that a page column takes, a page sheet's whole width, and the full column. */
const WIDTH = {
  reading: STACK_WIDTH.reading,
  narrow: STACK_WIDTH.narrow,
  wide: "max-w-wide",
  full: "max-w-max-width",
} as const;
export type ShellWidth = keyof typeof WIDTH;

/**
 * Every section aligns through Shell. Page margin 20, 40 from the narrow breakpoint; inside a page
 * sheet, the sheet's own inset of 16 at every width, in line with its bar. Never add a nearby
 * max-width.
 */
export function Shell({
  width = "full",
  className,
  ...rest
}: ComponentProps<"div"> & { width?: ShellWidth }) {
  return (
    <div className="shell-gutter w-full min-w-0 px-page-margin md:px-desk-margin">
      <div className={cn("mx-auto min-w-0", WIDTH[width], className)} {...rest} />
    </div>
  );
}

const PADDING = { lg: "py-section-lg", md: "py-section-md", sm: "py-section-sm" } as const;
/** The page ground, or the band (`panel-surface`, the manifest's `band` color), flat. */
const TREATMENT = { page: "", band: "panel-surface" } as const;
export type SectionTreatment = keyof typeof TREATMENT;

export interface SectionProps extends ComponentProps<"section"> {
  /** The section's own air above and below: `md` by default, `lg` for an opening, `sm` for a strip. */
  padding?: keyof typeof PADDING;
  treatment?: SectionTreatment;
  width?: ShellWidth;
  /** Fade and rise in the first time the section enters view. */
  reveal?: boolean;
  /** A backdrop behind the content, from the brand's set. */
  backdrop?: BackdropKind;
  /** With a backdrop: also lean the section toward the accent, settling into the page at the foot. */
  fade?: boolean;
  /**
   * With a backdrop: a `scene` fills a tall section; a `band` is a shallow strip that places the
   * figure past its trailing edge, as a Page header does. `section-head` puts a drawing at
   * the top of a longer section.
   */
  place?: BackdropPlace;
}

/** Two treatments: the page, and the band. Sections separate by alternating, never by a hairline. */
export function Section({
  padding = "md",
  treatment = "page",
  width = "full",
  reveal,
  backdrop,
  fade = false,
  place = "scene",
  className,
  children,
  ...rest
}: SectionProps) {
  return (
    <section
      className={cn(PADDING[padding], TREATMENT[treatment], backdrop && BACKDROP_HOST, className)}
      {...rest}
    >
      {backdrop ? <Backdrop kind={backdrop} place={place} fade={fade} /> : null}
      <Shell width={width}>{reveal ? <Reveal>{children}</Reveal> : children}</Shell>
    </section>
  );
}

export interface PageHeaderProps {
  title: ReactNode;
  /**
   * The title's second line: what the page is, in one sentence, directly beneath the title. The
   * second ink a weight step up (`lead`, or `label-sm` in a small header), so it reads as part of
   * the heading rather than as body copy.
   */
  lede?: ReactNode;
  /** Sits beside the title: the Arabic name, a mark, or the page's one control. */
  aside?: ReactNode;
  /** The header stands on a picture (Page's `picture`): its words in white, as a tile's are. */
  onPicture?: boolean;
  /** Centered, with the aside above the title, as a sura opens in the apps. */
  alignment?: "leading" | "center";
  /**
   * The default opens a page: the page title at hero size. `small` names a place the reader is
   * already in, at heading size on a shallow band, one line on a phone, where the content is
   * the point (a search for a long phrase).
   */
  size?: Extract<ControlSize, "small" | "regular">;
  className?: string;
}

/** The page's opening on the band: the page title with its aside beside it, then the lede. */
export function PageHeader({
  title,
  lede,
  aside,
  alignment = "leading",
  size = "regular",
  onPicture = false,
  className,
}: PageHeaderProps) {
  const centered = alignment === "center";
  const small = size === "small";
  return (
    <header
      className={cn(
        "flex flex-col",
        small ? "gap-xs" : "gap-sm",
        centered && "items-center text-center",
        className,
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center",
          small ? "gap-sm" : "gap-md",
          centered && "flex-col-reverse items-center gap-sm",
        )}
      >
        <Text
          as="h1"
          font={small ? "heading" : "hero"}
          {...(onPicture ? { color: "on-tile" as const } : {})}
          className="min-w-0"
        >
          {title}
        </Text>
        {aside ? <div className="flex shrink-0 items-baseline gap-sm">{aside}</div> : null}
      </div>
      {lede ? (
        <Text
          font={small ? "label-sm" : "lead"}
          color={onPicture ? "on-tile" : "secondary"}
          width="reading"
        >
          {lede}
        </Text>
      ) : null}
    </header>
  );
}

/**
 * The one page frame. The header opens the page on the page ground, as every top-level area
 * opens, with a backdrop behind it where the area warrants one, fading down into the page as the
 * Quran's title band does rather than ending on an edge; content follows on the page.
 * A document's header alone stands on the band (`band`), which ends on an edge.
 * Pages never set their own vertical padding or band. The main is `content`, where
 * the layout's skip link lands; a route that draws its own main gives it the same id. Beneath a
 * header the content follows straight on, the header's own foot parting them (a
 * further `lg` had stood between them);
 * without one, a full section of air stands between the navbar and the content. A frame with a
 * bar and a column of its own (the dashboard) draws its own main instead.
 */
export function Page({
  width = "full",
  header,
  backdrop,
  picture,
  band = false,
  className,
  children,
  ...rest
}: ComponentProps<"main"> & {
  width?: ShellWidth;
  header?: ReactNode;
  /**
   * The header stands on the band (`panel-surface`), flat, with its backdrop drawn on it and no
   * fade, so a page of prose has a title plate apart from its text. A document's alone.
   */
  band?: boolean;
  /** Behind the header, from the brand's set. */
  backdrop?: BackdropKind | undefined;
  /**
   * A picture behind the header in place of a backdrop, darkened at its head and foot as a tile's
   * is so the words read; the header takes `onPicture`, and floating glass in it (a back button)
   * turns clear, with white ink (`on-media`). A link pasted in, never a build.
   */
  picture?: string | undefined;
}) {
  return (
    <main id="content" className={cn("flex-1", className)} {...rest}>
      {header ? (
        <div
          className={cn(
            "py-section-sm md:pt-section-md",
            (backdrop || picture) && BACKDROP_HOST,
            band && "panel-surface md:pb-section-md",
            // A picture is media: floating glass over it turns clear, with white ink.
            picture && "on-media py-section-md md:py-section-lg",
          )}
        >
          {picture ? (
            <div aria-hidden className="backdrop">
              <img
                src={picture}
                alt=""
                loading="eager"
                decoding="async"
                className="geometry-image"
              />
              <span className="geometry-scrim geometry-scrim-deep" />
            </div>
          ) : backdrop ? (
            <Backdrop kind={backdrop} place="band" fade={!band} />
          ) : null}
          <Shell width={width}>{header}</Shell>
        </div>
      ) : null}
      <div
        className={
          // A picture or a band ends in a hard edge, so the content starts a section below it.
          (picture || band) && header ? "py-section-md" : header ? "pb-section-md" : "py-section-md"
        }
      >
        <Shell width={width}>{children}</Shell>
      </div>
    </main>
  );
}
