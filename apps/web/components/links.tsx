"use client";

import { LinkProvider } from "@ws/ui";
import Link from "next/link";
import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { toPlace } from "../lib/to-place";

/*
 * Addresses inside the site that answer with something other than a page (a stored file, the
 * auth routes, the link card, the feeds), so a link to one is a plain anchor the browser follows,
 * never a page the router tries to fetch.
 */
const HANDLERS = [
  "/library/file/",
  "/library/captions/",
  "/quran/book/",
  "/studio/raw/",
  "/auth/",
  "/og",
  "/revalidate",
  "/health",
  "/llms.txt",
  "/sitemap",
];
const plain = (href: string) => HANDLERS.some((h) => href.startsWith(h));

/** A plain press on a link to a place on the page already open scrolls there. */
function onPlace(event: MouseEvent<HTMLAnchorElement>) {
  const { defaultPrevented, button, metaKey, ctrlKey, shiftKey, altKey } = event;
  if (defaultPrevented || button || metaKey || ctrlKey || shiftKey || altKey) return;
  if (event.currentTarget.target) return;
  if (toPlace(event.currentTarget.href)) event.preventDefault();
}

function SiteLink({ onClick, ...rest }: ComponentProps<typeof Link>) {
  return (
    <Link
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        onPlace(event);
      }}
    />
  );
}

/** Every link inside the site, from any primitive beneath this, goes through the router's Link. */
export function Links({ children }: { children: ReactNode }) {
  return (
    <LinkProvider link={SiteLink} plain={plain}>
      {children}
    </LinkProvider>
  );
}
