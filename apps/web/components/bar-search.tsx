"use client";

import { Option, OptionList, Popover, SearchField, SparkleGlyph, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import { ASK_ACTION } from "../content/assistant";
import { aiConfigured } from "../lib/ai";
import { useOverlay } from "../lib/reader/overlay";
import type { SearchSuggestion } from "../lib/search/types";

/**
 * A search at the trailing end of a bar beneath the navbar: as the words are typed, what matches
 * drops beneath the field, each opening where it lives. The field is a combobox over the matches:
 * the arrow keys mark one and Enter opens it; Escape clears the words. The communities' bar and a
 * topic's hold one. Where a search says what to ask (`ask`), words that match nothing are offered to
 * SubmissionAI as a question instead of an empty line, waiting in the chat for the reader to send.
 */
export function BarSearch({
  label,
  suggest,
  empty,
  ask,
  leading,
  onOpen,
  className,
}: {
  /** What it searches, said to a screen reader: "Search communities". */
  label: string;
  /** What matches the words typed; nothing for none. */
  suggest: (query: string) => SearchSuggestion[];
  /** The line where nothing matches. */
  empty: string;
  /** The question made of words that match nothing. */
  ask?: (query: string) => string;
  /** A match's glyph. */
  leading?: (found: SearchSuggestion) => ReactNode;
  /** Told of the words and the match they opened. */
  onOpen?: (query: string, href: string) => void;
  className?: string;
}) {
  const router = useRouter();
  const { open: raise } = useOverlay();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [marked, setMarked] = useState(-1);
  const box = useRef<HTMLElement>(null);
  const listId = useId();
  const matches = suggest(query);
  const found: SearchSuggestion[] =
    matches.length || !ask || !aiConfigured || !query.trim()
      ? matches
      : [{ id: "ask", label: ask(query), meta: ASK_ACTION, kind: "ask", href: "" }];
  const open = focused && query.trim() !== "";
  const type = (next: string) => {
    setQuery(next);
    setMarked(-1);
  };
  const asking = (s: SearchSuggestion) => {
    box.current?.querySelector("input")?.blur();
    raise({ kind: "chat" }, s.label);
    type("");
  };
  const go = (s: SearchSuggestion) => {
    if (s.kind === "ask") return asking(s);
    if (!s.href) return;
    onOpen?.(query, s.href);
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
      aria-label={label}
      className={className}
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
        aria-label={label}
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
            aria-label={label}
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
                href={s.kind === "ask" ? undefined : s.href}
                title={s.label}
                subtitle={s.meta}
                leading={s.kind === "ask" ? <SparkleGlyph aria-hidden /> : leading?.(s)}
                className={i === marked ? "bg-hover" : ""}
                onClick={() => {
                  if (s.kind === "ask") return asking(s);
                  if (s.href) onOpen?.(query, s.href);
                  type("");
                }}
              />
            ))}
          </OptionList>
        ) : (
          <Text as="p" font="caption" color="secondary" className="px-md py-sm">
            {empty}
          </Text>
        )}
      </Popover>
    </search>
  );
}
