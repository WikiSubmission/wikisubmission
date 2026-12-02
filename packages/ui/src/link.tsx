"use client";

import {
  type ComponentProps,
  createContext,
  type ElementType,
  type ReactNode,
  useContext,
} from "react";

export interface Links {
  /** The app's router link, rendered for every address inside the site. */
  link: ElementType;
  /**
   * Addresses inside the site that are not pages (a file served by a route handler, the auth
   * routes), which stay plain anchors so the router never fetches them as a page.
   */
  plain?: ((href: string) => boolean) | undefined;
}

const LinkContext = createContext<Links | null>(null);

/**
 * The one place an app says what a link inside the site is: its router's Link, once, at the root.
 * Every primitive that goes somewhere (ButtonLink, CardLink, TileLink, ChipLink, GlyphLink, a Row,
 * an Option, a SegmentedItem, a TableRow, a Fact, the breadcrumbs, the pagination) then renders it
 * for an `href` that starts with `/`, a plain anchor for anything else (another site, a hash, a
 * mailto, or an address the app marks `plain`), and whatever `as` names when a call site says.
 * Without a provider every link is an anchor, so a package test or a static page needs nothing.
 */
export function LinkProvider({ link, plain, children }: Links & { children: ReactNode }) {
  return <LinkContext.Provider value={{ link, plain }}>{children}</LinkContext.Provider>;
}

const inside = (href: string) => href.startsWith("/") && !href.startsWith("//");

/** The element a link renders: `as` when given, else the router's link inside the site, else an anchor. */
function useLink(
  as: ElementType | undefined,
  href: unknown,
): { Tag: ElementType; routed: boolean } {
  const links = useContext(LinkContext);
  if (as) return { Tag: as, routed: false };
  if (links && typeof href === "string" && inside(href) && !links.plain?.(href))
    return { Tag: links.link, routed: true };
  return { Tag: "a", routed: false };
}

export type LinkElementProps = Omit<ComponentProps<"a">, "href"> & {
  as?: ElementType | undefined;
  href?: string | undefined;
  /** The router's own: keep the scroll where it is on a change of view. Dropped on an anchor. */
  scroll?: boolean | undefined;
  /** The router's own: whether to fetch the page before it is pressed. Dropped on an anchor. */
  prefetch?: boolean | undefined;
};

/**
 * The link a primitive renders, resolved through the provider: a server page can render a
 * primitive that links without handing it a component, since the choice is made here, on the
 * client, from the provider the app put at its root.
 */
export function LinkElement({ as, href, scroll, prefetch, ...rest }: LinkElementProps) {
  const { Tag, routed } = useLink(as, href);
  const own = routed
    ? {
        ...(scroll !== undefined ? { scroll } : {}),
        ...(prefetch !== undefined ? { prefetch } : {}),
      }
    : {};
  return <Tag href={href} {...own} {...rest} />;
}
