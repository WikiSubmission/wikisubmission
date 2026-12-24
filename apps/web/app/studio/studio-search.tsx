"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";
import { PageSearch, PageSearchField } from "../../components/page-search";
import type { PageSearch as Search } from "../../lib/search/open";
import { recentHref } from "../../lib/studio";
import { matchStudio, type StudioEntry } from "./match";

const LABEL = "Search Studio";
const SearchContext = createContext<Search | null>(null);

/** Studio's one search, for the bar and the front's field to open alike. */
export function StudioSearchProvider({
  entries,
  children,
}: {
  entries: readonly StudioEntry[];
  children: ReactNode;
}) {
  const search = useMemo<Search | null>(
    () =>
      entries.length
        ? {
            own: {
              placeholder: "Titles, subjects and moods",
              suggest: (query) => matchStudio(entries, query),
              empty: {
                id: "all",
                label: "Browse all",
                meta: "No matches",
                kind: "picture",
                href: recentHref(),
              },
            },
          }
        : null,
    [entries],
  );
  return <SearchContext value={search}>{children}</SearchContext>;
}

/** The way into it at the end of the bar. */
export function StudioSearch() {
  const search = useContext(SearchContext);
  return search ? <PageSearch label={LABEL} search={search} /> : null;
}

/** The way into it on the front, which types out what is there to find. */
export function StudioSearchField({ samples }: { samples: readonly string[] }) {
  const search = useContext(SearchContext);
  return search ? <PageSearchField label={LABEL} search={search} samples={samples} /> : null;
}
