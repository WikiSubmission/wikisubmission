"use client";

import { site } from "@ws/site";
import { LocationGlyph, Option, OptionList, PeopleGlyph, Popover, SearchField, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { holdsEvery, plain, wordsOf } from "../../lib/communities/match";
import type { CommunityEntry } from "../../lib/communities/search-entries";
import { type OwnSearch, openSearch, restingSearch, restSearch } from "../../lib/search/open";
import { COMMUNITIES_SEARCH, EVERYTHING } from "../../lib/search/scopes";
import type { SearchSuggestion } from "../../lib/search/types";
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
 * Communities page, never narrower than half the bar so its prompt stands whole: as the words are
 * typed, the places and groups that match drop beneath it, each opening where it lives, and the
 * reader's history keeps the search under `communities` as the dock's did. The field is a combobox
 * over the matches: the arrow keys mark one and Enter opens it; Escape clears the words.
 */
export function CommunitiesSearchField({ entries }: { entries: CommunityEntry[] }) {
  const router = useRouter();
  const recordSearch = useHistory()?.recordSearch;
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [marked, setMarked] = useState(-1);
  const box = useRef<HTMLElement>(null);
  const listId = useId();
  const found = matchCommunities(entries, query);
  const open = focused && query.trim() !== "";
  const type = (next: string) => {
    setQuery(next);
    setMarked(-1);
  };
  const go = (s: SearchSuggestion) => {
    if (!s.href) return;
    recordSearch?.(query, COMMUNITIES_SEARCH, s.href);
    // No words, no list. The field keeps its focus on the page this opens, so marking it unfocused
    // here would keep the next search's list shut.
    type("");
    router.push(s.href);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && found.length) {
      e.preventDefault();
      setMarked((i) => Math.min(i + 1, found.length - 1));
    } else if (e.key === "ArrowUp" && found.length) {
      e.preventDefault();
      setMarked((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      const pick = found[marked] ?? (found.length === 1 ? found[0] : undefined);
      if (pick) {
        e.preventDefault();
        go(pick);
      }
    } else if (e.key === "Escape" && query) {
      e.preventDefault();
      type("");
    }
  };
  return (
    <search
      ref={box}
      aria-label="Communities"
      className="flex min-w-1/2 flex-1 justify-end ps-lg"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <SearchField
        size="small"
        value={query}
        onChange={type}
        // One word, so the prompt stays whole beside the segments or a page's name on a phone.
        placeholder="Search"
        aria-label="Search communities"
        autoComplete="off"
        role="combobox"
        aria-expanded={open && found.length > 0}
        aria-controls={open && found.length ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && found[marked] ? `${listId}-${marked}` : undefined}
        onKeyDown={onKeyDown}
      />
      {/* Hung from the capsule's trailing end at a menu's full width, since beside the segments on a
          phone the capsule is too narrow for a place's name or the address. */}
      <Popover
        anchor={box.current?.firstElementChild as HTMLElement | null}
        open={open}
        side="below"
        alignment="trailing"
        interactive
        className="menu menu-wide"
      >
        {found.length ? (
          <OptionList
            id={listId}
            role="listbox"
            aria-label="Communities found"
            // The field keeps the focus while a match is pressed, as the dock's panel does: Safari
            // gives a pressed link no focus, so the field's blur closed the list under the press
            // and the match never opened.
            onMouseDown={(e) => e.preventDefault()}
          >
            {found.map((s, i) => (
              <Option
                key={s.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === marked}
                href={s.href}
                title={s.label}
                subtitle={s.meta}
                leading={s.kind === "group" ? <PeopleGlyph /> : <LocationGlyph />}
                className={i === marked ? "bg-hover" : ""}
                onClick={() => {
                  recordSearch?.(query, COMMUNITIES_SEARCH, s.href);
                  type("");
                }}
              />
            ))}
          </OptionList>
        ) : (
          <Text as="p" font="caption" color="secondary" className="px-md py-sm">
            {ownSearch(entries).empty}
          </Text>
        )}
      </Popover>
    </search>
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
