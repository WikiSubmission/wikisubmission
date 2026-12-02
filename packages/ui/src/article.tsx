import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { NavLink } from "./button.tsx";
import { cn } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { Text } from "./text.tsx";

/**
 * A document on the page: its sections in a column two thirds of the page wide, and beside them
 * an aside a third wide (the contents, or a standing title) that keeps its place as the sections
 * scroll past it from the narrow breakpoint, and comes first on a phone unless the page keeps it
 * from the phone.
 */
export function Article({
  aside,
  asideOnPhone = true,
  className,
  children,
  ...rest
}: ComponentProps<"div"> & {
  aside: ReactNode;
  /** False leaves the aside to the narrow breakpoint and up: a phone reads the sections alone. */
  asideOnPhone?: boolean;
}) {
  return (
    <div className={cn("grid gap-lg md:grid-cols-[1fr_2fr] md:gap-xl", className)} {...rest}>
      <div className={cn("article-aside", !asideOnPhone && "hidden md:block")}>{aside}</div>
      <div className="flex min-w-0 flex-col gap-lg">{children}</div>
    </div>
  );
}

export interface ArticleSectionProps extends Omit<ComponentProps<"section">, "title"> {
  id: string;
  title: ReactNode;
}

/**
 * One section of an article: its heading in the interface face, then its content. The id anchors it
 * for the contents, with room above it so the bar never covers the heading it scrolls to.
 */
export function ArticleSection({ id, title, className, children, ...rest }: ArticleSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("flex flex-col gap-sm scroll-mt-hit-lg", className)}
      {...rest}
    >
      <Text as="h2" id={`${id}-title`} tabIndex={-1} font="heading">
        {title}
      </Text>
      {children}
    </section>
  );
}

/**
 * The sections an article has, one navigation link each, for its aside. `selected` names the
 * section in view: its link takes the accent and `aria-current`, the rest the second ink.
 */
export function Contents({
  items,
  label = UI_COPY.contents,
  selected,
  onFollow,
}: {
  items: ReadonlyArray<{ id: string; title: string }>;
  label?: string;
  selected?: string;
  /** A plain click on a link, for a caller that scrolls and focuses the heading itself. */
  onFollow?: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-col">
        {items.map((s) => {
          const here = selected === s.id;
          return (
            <li key={s.id}>
              <NavLink
                href={`#${s.id}`}
                color={here ? "accent" : "secondary"}
                aria-current={here ? "location" : undefined}
                className="min-h-hit-sm md:min-h-0 md:py-xs"
                onClick={
                  onFollow
                    ? (event: MouseEvent<HTMLAnchorElement>) => onFollow(event, s.id)
                    : undefined
                }
              >
                {s.title}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
