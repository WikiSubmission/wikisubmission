"use client";

import { LinkProvider } from "@ws/ui";
import Link from "next/link";
import type { ComponentProps, MouseEvent, ReactNode } from "react";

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

/**
 * A link to a place on the page already open. The router leaves the page where it is when the
 * address already names that place, so a second press did nothing: this scrolls there every time.
 */
function toPlace(event: MouseEvent<HTMLAnchorElement>) {
  const { defaultPrevented, button, metaKey, ctrlKey, shiftKey, altKey } = event;
  if (defaultPrevented || button || metaKey || ctrlKey || shiftKey || altKey) return;
  const to = new URL(event.currentTarget.href);
  const here = window.location;
  if (!to.hash || to.origin !== here.origin || to.pathname !== here.pathname) return;
  if (to.search !== here.search || event.currentTarget.target) return;
  const place = document.getElementById(decodeURIComponent(to.hash.slice(1)));
  if (!place) return;
  event.preventDefault();
  if (to.hash !== here.hash) window.history.pushState(null, "", to.hash);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A place screens away is gone to at once: a glide that far runs long and stutters.
  const far = Math.abs(place.getBoundingClientRect().top) > window.innerHeight * 2;
  place.scrollIntoView({ behavior: still || far ? "instant" : "smooth", block: "start" });
}

function SiteLink({ onClick, ...rest }: ComponentProps<typeof Link>) {
  return (
    <Link
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        toPlace(event);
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
