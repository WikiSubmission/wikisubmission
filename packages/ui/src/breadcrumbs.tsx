import type { ComponentProps, ElementType, ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { ChevronGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";

/** One step of the trail: its name, and where it goes when it is not the place itself. */
export interface Crumb {
  label: string;
  href?: string | undefined;
}

export interface BreadcrumbsProps extends Omit<ComponentProps<"nav">, "children"> {
  /** The trail, the widest place first and the place itself last. */
  items: Crumb[];
  /** The link element, where it is not the provider's router link. */
  as?: ElementType;
  /** At the trail's trailing end: a mark of the place's standing condition, such as a Pill. */
  trailing?: ReactNode;
  /** Beside the place's own name, the last step: a note on that page, such as what one may do there. */
  current?: ReactNode;
  /**
   * The place's own name as the page's title, in the title role beneath its parents, which show
   * from the narrow breakpoint: on a phone a bar above the panel already names the section.
   */
  heading?: boolean | "hero";
}

/**
 * Where the reader is, as the trail of places that holds it: the section, the tool, the record
 * open over it, each a step the reader may go back to, the last the page's own name. The steps
 * are the label face in a row with a chevron between them, the earlier ones in the second ink
 * and links, the last in the first ink and the page's heading. A step that is new to the trail
 * (a record just opened) enters as a page does, so the trail is seen to grow rather than change.
 * The dashboard's panels open on it in place of a heading band, since a trail says where a
 * place is and a band only what it is called. `trailing` stands at the row's far end, apart from
 * the steps: a mark of the place's standing condition, such as a Pill. `current` stands beside the
 * place's own name, for a note on that page alone. With `heading` the trail is a panel's head:
 * the parents in one small row, and the place's own name beneath them in the title role, the
 * marks beside it and `trailing` at the end of its line, so a tool opens on a heading that carries
 * its weight rather than on a line of small steps alone.
 */
export function Breadcrumbs({
  items,
  as,
  trailing,
  current,
  heading = false,
  className,
  ...rest
}: BreadcrumbsProps) {
  const Tag = (as ?? LinkElement) as ElementType;
  const last = items.length - 1;
  if (heading) {
    const parents = items.slice(0, last);
    const place = items[last];
    return (
      <nav
        aria-label={UI_COPY.breadcrumb}
        className={cn("breadcrumbs flex min-w-0 flex-col gap-xs", className)}
        {...rest}
      >
        {parents.length ? (
          <ol className="hidden min-w-0 flex-wrap items-center gap-x-xs gap-y-xs md:flex">
            {parents.map((crumb, i) => (
              <li
                key={`${crumb.href ?? "here"}:${crumb.label}`}
                className="breadcrumb flex min-w-0 items-center gap-xs"
              >
                {i > 0 ? (
                  <ChevronGlyph
                    aria-hidden
                    color="tertiary"
                    className="trail-mark size-icon-sm shrink-0"
                  />
                ) : null}
                {crumb.href ? (
                  <Tag
                    href={crumb.href}
                    className={cn(
                      "text-label-sm truncate rounded-control text-ink-2 hover:text-ink-1",
                      focusRing,
                    )}
                  >
                    {crumb.label}
                  </Tag>
                ) : (
                  <span className="text-label-sm truncate text-ink-2">{crumb.label}</span>
                )}
              </li>
            ))}
          </ol>
        ) : null}
        {/* The trailing action drops beneath the title where the two do not fit, so the title
            never breaks inside a word to make room. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-md gap-y-sm">
          <div
            key={place?.label}
            className="breadcrumb flex max-w-full flex-auto items-center gap-xs"
          >
            <h1
              aria-current="page"
              className={cn(
                "min-w-0 text-balance break-words text-ink-1",
                heading === "hero" ? "text-hero" : "text-title",
              )}
            >
              {place?.label}
            </h1>
            {current ? (
              // At the title's size, so the mark's step down to the small letters' middle is
              // measured in the title's letters: a title is in sentence case, mostly small letters.
              <span className="trail-mark text-title flex shrink-0">{current}</span>
            ) : null}
          </div>
          {trailing ? <div className="flex shrink-0 items-center">{trailing}</div> : null}
        </div>
      </nav>
    );
  }
  return (
    <nav
      aria-label={UI_COPY.breadcrumb}
      className={cn("breadcrumbs flex min-w-0 items-center gap-md", className)}
      {...rest}
    >
      <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-x-xs gap-y-xs">
        {items.map((crumb, i) => (
          <li
            key={`${crumb.href ?? "here"}:${crumb.label}`}
            className="breadcrumb flex min-w-0 items-center gap-xs"
          >
            {i > 0 ? (
              <ChevronGlyph
                aria-hidden
                color="tertiary"
                className="trail-mark size-icon-sm shrink-0"
              />
            ) : null}
            {i === last ? (
              <>
                <h1 aria-current="page" className="text-label-sm truncate text-ink-1">
                  {crumb.label}
                </h1>
                {current ? <span className="trail-mark flex shrink-0">{current}</span> : null}
              </>
            ) : crumb.href ? (
              <Tag
                href={crumb.href}
                className={cn(
                  "text-label-sm truncate rounded-control text-ink-2 hover:text-ink-1",
                  focusRing,
                )}
              >
                {crumb.label}
              </Tag>
            ) : (
              <span className="text-label-sm truncate text-ink-2">{crumb.label}</span>
            )}
          </li>
        ))}
      </ol>
      {trailing ? <div className="flex shrink-0 items-center">{trailing}</div> : null}
    </nav>
  );
}
