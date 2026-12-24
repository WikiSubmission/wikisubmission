"use client";

import { DockChipOption, DockOptions, PageSheetButton } from "@ws/reader";
import {
  ArrowGlyph,
  BookGlyph,
  BookmarkGlyph,
  Button,
  ChevronGlyph,
  ChipLink,
  DocumentGlyph,
  HeartGlyph,
  LocationGlyph,
  Menu,
  MusicGlyph,
  Option,
  OptionList,
  PeopleGlyph,
  PersonGlyph,
  PhotoGlyph,
  PlayGlyph,
  Rail,
  SearchGlyph,
  SlidersGlyph,
  SparkleGlyph,
  SunGlyph,
  Text,
} from "@ws/ui";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useRef, useState } from "react";
import { scopeNote } from "../content/search";
import { openSearch } from "../lib/search/open";
import type { PlaceId } from "../lib/search/places";
import { EVERYTHING, type ScopeId, scopeIn } from "../lib/search/scopes";
import { useScopes } from "../lib/search/scopes-context";
import type { SearchSuggestion } from "../lib/search/types";

/** Each of the site's own places by its glyph, as the app marks them. */
const PLACE_GLYPHS: Record<PlaceId, ReactNode> = {
  bookmarks: <BookmarkGlyph />,
  appendices: <DocumentGlyph />,
  practices: <SunGlyph />,
  music: <MusicGlyph />,
  favorites: <HeartGlyph />,
  studio: <PhotoGlyph />,
  library: <BookGlyph />,
  communities: <PeopleGlyph />,
};

const glyphFor = ({ kind, place }: SearchSuggestion) =>
  place ? (
    PLACE_GLYPHS[place]
  ) : kind === "word" ? (
    <SearchGlyph />
  ) : kind === "artist" ? (
    <PersonGlyph />
  ) : kind === "track" ? (
    <MusicGlyph />
  ) : kind === "footage" ? (
    <PlayGlyph />
  ) : kind === "picture" ? (
    <PhotoGlyph />
  ) : kind === "document" ? (
    <DocumentGlyph />
  ) : kind === "community" ? (
    <LocationGlyph />
  ) : kind === "group" ? (
    <PeopleGlyph />
  ) : (
    <BookGlyph />
  );

/**
 * The options below the search field, one per row: the search with the magnifier leading
 * and where it looks ("Everything", "In Media"), SubmissionAI with the sparkle (leading when the
 * words read as a question), the same search over everything with the magnifier where a scope
 * narrows it, the word alone in quotes, then what the words name, each with a glyph for its kind
 * and where it is in the quieter ink, and last the same search in each other scope, its name with
 * an arrow after it. The Quran dock and the site
 * search show the same list.
 */
export function SearchOptions({
  id,
  suggestions,
  selected,
  onMark,
  onChoose,
}: {
  id: string;
  suggestions: SearchSuggestion[];
  /** The option Enter would choose. */
  selected: number;
  onMark: (index: number) => void;
  onChoose: (href: string) => void;
}) {
  return (
    <DockOptions stack id={id} aria-label="Suggestions">
      {suggestions.map((s, i) => (
        <DockChipOption
          key={s.id}
          id={`${id}-${i}`}
          href={s.href}
          selected={i === selected}
          order={i}
          onMouseEnter={() => onMark(i)}
          onClick={(e: MouseEvent) => {
            e.preventDefault();
            onChoose(s.href);
          }}
          meta={
            s.kind === "search" || s.kind === "ask" || s.label === s.meta || !s.meta
              ? undefined
              : s.meta
          }
          aria-label={
            s.kind === "search"
              ? `Search ${s.label}, ${s.meta}`
              : s.kind === "ask"
                ? `${s.meta}: ${s.label}`
                : undefined
          }
        >
          {/* The search here, and the way back out to everything, lead with the magnifier. */}
          {s.id === "search" || s.id === `scope-${EVERYTHING}` ? (
            <>
              <SearchGlyph />
              {s.meta}
            </>
          ) : s.kind === "ask" ? (
            <>
              <SparkleGlyph />
              {s.meta}
            </>
          ) : s.kind === "search" ? (
            <>
              {s.meta}
              <ArrowGlyph />
            </>
          ) : (
            <>
              {glyphFor(s)}
              <span className="truncate">{s.label}</span>
            </>
          )}
        </DockChipOption>
      ))}
    </DockOptions>
  );
}

/**
 * Queries to try, below a search dock opened with nothing typed yet. They sit outside the field's
 * listbox, so they take their turn in the tab order like any other link.
 */
export function SearchExamples({
  examples,
  hrefFor,
  onChoose,
}: {
  examples: readonly string[];
  hrefFor: (query: string) => string;
  onChoose: (href: string) => void;
}) {
  return (
    <Rail className="gap-xs">
      {examples.map((ex) => {
        const href = hrefFor(ex);
        return (
          <ChipLink
            variant="glass"
            key={ex}
            href={href}
            onClick={(e) => {
              e.preventDefault();
              onChoose(href);
            }}
          >
            <SearchGlyph />
            {ex}
          </ChipLink>
        );
      })}
    </Rail>
  );
}

/**
 * What makes a dock's field a combobox over its options: the arrow keys move the marked option,
 * which the field points at, and Enter runs the search. The listbox is drawn only while there are
 * options, so the field names it only then.
 */
export function comboboxProps({
  listId,
  count,
  selected,
  onMark,
  onEnter,
}: {
  listId: string;
  count: number;
  selected: number;
  onMark: (index: number) => void;
  onEnter: () => void;
}) {
  return {
    role: "combobox",
    "aria-expanded": count > 0,
    "aria-controls": count ? listId : undefined,
    "aria-autocomplete": "list",
    "aria-activedescendant": count ? `${listId}-${selected}` : undefined,
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        onMark(Math.min(selected + 1, count - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onMark(Math.max(selected - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        onEnter();
      }
    },
  } as const;
}

/**
 * Where a search looks, in the field's trailing slot: the scope's name with a chevron, opening a
 * small menu of every scope with a line on each, the chosen one checked. A setting, not an action,
 * so it is the neutral button. Choosing gives the caret back to the field. As a `glyph` (the
 * chat's toolbar, where what an answer draws on is chosen), it is the sliders alone in the bar's
 * round glass, in the accent while the chat is narrowed, its name in the tooltip, and the menu
 * opens beneath it.
 */
export function ScopeMenu({
  scope,
  onChange,
  label = "Search in",
  currentLabel,
  glyph = false,
}: {
  scope: ScopeId;
  onChange: (scope: ScopeId) => void;
  /** What the menu is called for a screen reader: where a search looks, or what an answer draws on. */
  label?: string;
  currentLabel?: string | undefined;
  glyph?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const SCOPES = useScopes();
  const chosen = scopeIn(SCOPES, scope);
  const name = `${label}: ${currentLabel ?? chosen.label}`;
  const narrowed = Boolean(currentLabel) || scope !== EVERYTHING;
  return (
    <>
      <span ref={anchor} className="inline-flex min-w-0 shrink">
        {glyph ? (
          <PageSheetButton
            onClick={() => setOpen((o) => !o)}
            aria-label={name}
            title={name}
            aria-haspopup="dialog"
            aria-expanded={open}
          >
            <SlidersGlyph {...(narrowed ? { color: "accent" as const } : {})} />
          </PageSheetButton>
        ) : (
          <Button
            className="min-w-0 shrink"
            onClick={() => setOpen((o) => !o)}
            aria-label={name}
            aria-haspopup="dialog"
            aria-expanded={open}
          >
            <Text as="span" className="min-w-0 truncate">
              {currentLabel ?? chosen.label}
            </Text>
            <ChevronGlyph direction="down" className="shrink-0" />
          </Button>
        )}
      </span>
      <Menu
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        side="below"
        aria-label={label}
      >
        <OptionList>
          {SCOPES.map((s) => (
            <Option
              key={s.id}
              title={s.label}
              subtitle={scopeNote(s)}
              selected={!currentLabel && s.id === scope}
              onClick={() => {
                setOpen(false);
                onChange(s.id);
                // The field the menu belongs to takes the caret back, so the reader can type on.
                // From the chat's toolbar, the composer: its field, opened where it was closed.
                requestAnimationFrame(() => {
                  const field = (
                    anchor.current?.closest("[data-dock]") ?? document.querySelector("[data-dock]")
                  )?.querySelector("input");
                  if (field) field.focus();
                  else if (glyph) openSearch();
                });
              }}
            />
          ))}
        </OptionList>
      </Menu>
    </>
  );
}
