"use client";

import { site } from "@ws/site";
import { holdsEvery, plain, wordsOf } from "../../lib/communities/match";
import type { CommunityEntry } from "../../lib/communities/search-entries";
import { COMMUNITIES_SEARCH } from "../../lib/search/scopes";
import type { SearchSuggestion } from "../../lib/search/types";
import { PageSearch } from "../page-search";

const MAX = 10;
/** How many stand before anything is typed. */
const STARTS = 6;

/** The entries holding every word typed, those whose name begins with the first word first; with no words, the first few. */
export function matchCommunities(entries: CommunityEntry[], query: string): SearchSuggestion[] {
  const words = wordsOf(query);
  const first = words[0] ?? "";
  return entries
    .map((e) => ({ e, name: plain(e.name) }))
    .filter(({ e }) => holdsEvery(`${e.name} ${e.place} ${e.words ?? ""}`, words))
    .sort((a, b) => Number(b.name.startsWith(first)) - Number(a.name.startsWith(first)))
    .slice(0, words.length ? MAX : STARTS)
    .map(({ e }) => ({
      id: `${e.kind}-${e.id}`,
      label: e.name,
      meta: e.place,
      kind: e.kind,
      href: e.href,
    }));
}

/**
 * The communities' search in their bar and on the home page (`PageSearch`): places and groups by
 * name, the first of them before anything is typed. The panel's empty line is text, so the way to us is
 * the address written out: a city with no community is not a dead end. The reader's history keeps
 * the search under `communities`.
 */
export function CommunitiesSearch({ entries }: { entries: CommunityEntry[] }) {
  return (
    <PageSearch
      label="Search communities"
      search={{
        own: {
          scope: COMMUNITIES_SEARCH,
          placeholder: "City, region or country",
          empty: `No community or group matches. Write to us at ${site.contact} to add yours.`,
          suggest: (query) => matchCommunities(entries, query),
        },
      }}
    />
  );
}
