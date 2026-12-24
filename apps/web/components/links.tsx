"use client";

import { LinkProvider } from "@ws/ui";
import Link from "next/link";
import type { ReactNode } from "react";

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

/** Every link inside the site, from any primitive beneath this, goes through the router's Link. */
export function Links({ children }: { children: ReactNode }) {
  return (
    <LinkProvider link={Link} plain={plain}>
      {children}
    </LinkProvider>
  );
}
