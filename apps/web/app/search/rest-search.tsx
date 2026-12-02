"use client";

import { useEffect } from "react";
import { KeepSearch } from "../../components/history/keep-search";
import { restSearch } from "../../lib/search/open";
import type { ScopeId } from "../../lib/search/scopes";

/**
 * Rests the site search on this page's search: the dock shows it while closed and opens on it.
 * The search is kept in the reader's history, with the result opened from it.
 */
export function RestSearch({ query, scope }: { query: string; scope: ScopeId }) {
  useEffect(() => restSearch({ query, scope }), [query, scope]);
  return <KeepSearch query={query} scope={scope} />;
}
