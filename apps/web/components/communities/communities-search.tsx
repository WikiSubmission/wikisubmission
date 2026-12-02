"use client";

import { site } from "@ws/site";
import { useEffect } from "react";
import { holdsEvery, plain, wordsOf } from "../../lib/communities/match";
import type { CommunityEntry } from "../../lib/communities/search-entries";
import { type OwnSearch, openSearch, restingSearch, restSearch } from "../../lib/search/open";
import { EVERYTHING } from "../../lib/search/scopes";
import type { SearchSuggestion } from "../../lib/search/types";

const MAX = 10;

/** The entries holding every word typed, those whose name begins with the first word first. */
export function matchCommunities(entries: CommunityEntry[], query: string): SearchSuggestion[] {
  const words = wordsOf(query);
  if (!words.length) return [];
  const first = words[0] ?? "";
  return entries
    .map((e) => ({ e, name: plain(e.name) }))
    .filter(({ e }) => holdsEvery(`${e.name} ${e.place} ${e.words ?? ""}`, words))
    .sort((a, b) => Number(b.name.startsWith(first)) - Number(a.name.startsWith(first)))
    .slice(0, MAX)
    .map(({ e }) => ({
      id: `${e.kind}-${e.id}`,
      label: e.name,
      meta: e.place,
      kind: e.kind,
      href: e.href,
    }));
}

/**
 * The communities' own search, as the dock takes it: the prompt, the matches and the empty line.
 * The dock's empty line is text, so the way to us is the address written out: a city with no
 * community is not a dead end.
 */
const ownSearch = (entries: CommunityEntry[]): OwnSearch => ({
  scope: "communities",
  placeholder: "City, region or country",
  empty: `No community or group matches. Write to us at ${site.contact} to add yours.`,
  suggest: (query) => matchCommunities(entries, query),
});

/**
 * The communities' search, in the site's dock at the foot as the Library's section search waits
 * there: the dock rests on these pages as the prompt for a city, a region or a country, and as
 * the words are typed it offers the places and groups that match, each opening where it lives.
 * Draws nothing of its own.
 */
export function CommunitiesSearch({ entries }: { entries: CommunityEntry[] }) {
  useEffect(() => restSearch({ query: "", scope: EVERYTHING, own: ownSearch(entries) }), [entries]);
  return null;
}

/**
 * Opens the dock on the communities' search from a page that rests it on its own (the home
 * page's Communities): the dock takes the search as it opens, and whatever the page rested on
 * stands again once it has.
 */
export function openCommunitiesSearch(entries: CommunityEntry[]) {
  const before = restingSearch();
  const release = restSearch({ query: "", scope: EVERYTHING, own: ownSearch(entries) });
  openSearch();
  release();
  if (before) restSearch(before);
}
