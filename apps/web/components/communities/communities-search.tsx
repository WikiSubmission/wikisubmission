"use client";

import { site } from "@ws/site";
import { LocationGlyph, PeopleGlyph } from "@ws/ui";
import { holdsEvery, plain, wordsOf } from "../../lib/communities/match";
import type { CommunityEntry } from "../../lib/communities/search-entries";
import { type OwnSearch, openSearch, restingSearch, restSearch } from "../../lib/search/open";
import { COMMUNITIES_SEARCH, EVERYTHING } from "../../lib/search/scopes";
import type { SearchSuggestion } from "../../lib/search/types";
import { BarSearch } from "../bar-search";
import { useHistory } from "../history/history";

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
  scope: COMMUNITIES_SEARCH,
  placeholder: "City, region or country",
  empty: `No community or group matches. Write to us at ${site.contact} to add yours.`,
  suggest: (query) => matchCommunities(entries, query),
});

/**
 * The communities' search as a field at the trailing end of the Communities bar, on every
 * Communities page, never narrower than half the bar so its prompt stands whole (`BarSearch`). The
 * reader's history keeps the search under `communities` as the dock's did.
 */
export function CommunitiesSearchField({ entries }: { entries: CommunityEntry[] }) {
  const recordSearch = useHistory()?.recordSearch;
  return (
    <BarSearch
      label="Search communities"
      suggest={(query) => matchCommunities(entries, query)}
      empty={ownSearch(entries).empty ?? ""}
      leading={(s) => (s.kind === "group" ? <PeopleGlyph /> : <LocationGlyph />)}
      onOpen={(query, href) => recordSearch?.(query, COMMUNITIES_SEARCH, href)}
      className="flex min-w-1/2 flex-1 justify-end ps-lg"
    />
  );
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
