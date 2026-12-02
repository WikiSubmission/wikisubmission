import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { cn, focusRing } from "./cn.ts";
import { LinkElement, type LinkElementProps } from "./link.tsx";
import { Text } from "./text.tsx";

/**
 * A named run of links in a sidebar. Groups stay flat and let the page decide their order. With
 * `href` the name itself is a link, to the group's own page: it takes the second ink on hover,
 * and the first while that page is the one on screen (`current`).
 */
export function SidebarGroup({
  title,
  href,
  current = false,
  children,
  className,
  ...rest
}: Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  href?: string;
  current?: boolean;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className={cn("flex flex-col gap-xs", className)} {...rest}>
      <Text id={heading} as="h2" font="caption" color="tertiary" className="px-sm">
        {href ? (
          <LinkElement
            href={href}
            aria-current={current ? "page" : undefined}
            className={cn("rounded-control hover:text-ink-2", current && "text-ink-1", focusRing)}
          >
            {title}
          </LinkElement>
        ) : (
          title
        )}
      </Text>
      <ul className="flex flex-col gap-hairline">{children}</ul>
    </section>
  );
}

export interface SidebarLinkProps extends Omit<LinkElementProps, "as" | "children" | "color"> {
  children: ReactNode;
  /** The glyph that names the place. */
  leading?: ReactNode;
  /** The exact page on screen, drawn on the fill. */
  current?: boolean;
}

/**
 * One place in a sidebar: a compact system row, washed on hover and drawn on the fill when it is
 * current.
 */
export function SidebarLink({
  children,
  leading,
  current = false,
  className,
  ...rest
}: SidebarLinkProps) {
  return (
    <Text
      as={LinkElement}
      {...rest}
      font="label-sm"
      color={current ? "primary" : "secondary"}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-hit-sm w-full items-center gap-sm rounded-control px-sm hover:bg-hover",
        current && "bg-fill",
        focusRing,
        className,
      )}
    >
      {leading ? <span className="flex w-icon-md shrink-0 items-center">{leading}</span> : null}
      <span className="min-w-0 truncate">{children}</span>
    </Text>
  );
}
