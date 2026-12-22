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
  /** The place's own name as the page's title, in the title role beneath the steps that lead to it. */
  heading?: boolean | "hero";
}

/**
 * Where the reader is, as the trail of places that holds it: the section, the tool, the record
 * open over it, each a step the reader may go back to, the last the page's own name. The steps
 * are the label face in a row with a chevron between them, the earlier ones in the second ink
 * and links, the last in the first ink and the page's heading. A step that is new to the trail
 * (a record just opened) enters as a page does, so the trail is seen to grow rather than change.
 * The dashboard's panels open on it in place of a heading band, since a trail says where a
 * place is and a band only what it is called. `trailing` stands at the row's far end, level with
 * the steps: a mark of the place's standing condition, such as a Pill, or of what one may do
 * there. With `heading` the trail is a panel's head: the parents and `trailing` in one small row,
 * and the place's own name beneath them in the title role, so a tool opens on a heading that
 * carries its weight rather than on a line of small steps alone.
 */
export function Breadcrumbs({
  items,
  as,
  trailing,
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
        {parents.length || trailing ? (
          <div className="flex min-w-0 items-center gap-md">
            <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-x-xs gap-y-xs">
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
            {trailing ? <div className="flex shrink-0 items-center">{trailing}</div> : null}
          </div>
        ) : null}
        <h1
          key={place?.label}
          aria-current="page"
          className={cn(
            "breadcrumb text-balance break-words text-ink-1",
            heading === "hero" ? "text-hero" : "text-title",
          )}
        >
          {place?.label}
        </h1>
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
              <h1 aria-current="page" className="text-label-sm truncate text-ink-1">
                {crumb.label}
              </h1>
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
