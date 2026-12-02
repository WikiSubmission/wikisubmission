"use client";

import { useEffect } from "react";
import { useHistory } from "./history";

/**
 * A results page's search kept in the reader's history as it is run, and the result opened from it:
 * a link pressed in the page's content (its sheet's body, or the page's main), not in its bars,
 * its dock or its footer, and not another search.
 */
export function KeepSearch({ query, scope }: { query: string; scope: string }) {
  const recordSearch = useHistory()?.recordSearch;
  useEffect(() => {
    if (!recordSearch || !query.trim()) return;
    recordSearch(query, scope);
    const onClick = (e: MouseEvent) => {
      const link =
        e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link?.closest("[data-sheet-body], main")) return;
      if (link.closest("header, nav, footer, [data-dock]")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === "/search" || url.pathname === "/quran/search") return;
      recordSearch(query, scope, `${url.pathname}${url.search}${url.hash}`);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [recordSearch, query, scope]);
  return null;
}
