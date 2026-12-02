"use client";

import { Chip, cn, Input, Option, OptionList } from "@ws/ui";
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { Suggested } from "../lib/suggested";

/** The marked match, in the tone a pointer's rest gives a row and a chip. */
const MARKED = "bg-hover";

/** How long typing rests before the suggestions are asked for. */
const SETTLE_MS = 250;

/**
 * A field that suggests as you type: the words typed, and beneath them the matches as an option
 * list, each chosen with a press, which puts its words in the field and its value in hand. The
 * field's own words stay the value until a suggestion is chosen, so typing past the list is
 * still saved as typed. `suggest` answers the matches, from the server or from a list in hand.
 * As `chips`, the matches are the search bar's row of chips, each with `glyph`, in one row that
 * scrolls sideways, for a choice among a few places; a list of records keeps the option list.
 * The field is a combobox over the matches: the arrow keys mark one, in the tone a pointer's rest
 * gives it, and Enter chooses it; with none marked Enter is the form's, as before. What was found,
 * nothing, or a look-up that failed is said to a screen reader, the failure apart from no match.
 */
export function SuggestField({
  label,
  value,
  shown,
  placeholder,
  disabled,
  suggest,
  onChange,
  chips = false,
  glyph,
}: {
  label: string;
  /** The value in hand: the words, or a chosen suggestion's value. */
  value: string;
  /** The words in the field, which differ from the value once a suggestion is chosen. */
  shown: string;
  placeholder?: string | undefined;
  disabled?: boolean;
  suggest: (query: string) => Promise<Suggested[]>;
  onChange: (next: { value: string; shown: string }) => void;
  /** The search bar's row of chips in place of the option list. */
  chips?: boolean;
  /** What each chip leads with, such as the place it names. */
  glyph?: ReactNode;
}) {
  const [found, setFound] = useState<Suggested[]>([]);
  // What the last look-up came to, for the status line: nothing asked, matches, none, or failed.
  const [status, setStatus] = useState<"" | "found" | "none" | "failed">("");
  // The match the arrow keys have marked, which Enter chooses; none until an arrow is pressed.
  const [marked, setMarked] = useState(-1);
  const listId = useId();
  const ticket = useRef(0);
  const field = useRef<HTMLInputElement>(null);
  const put = (list: Suggested[], state: typeof status) => {
    setFound(list);
    setStatus(state);
    setMarked(-1);
  };
  // A suggestion leaves with the list once chosen, which would drop the focus on the page, so it
  // goes back to the field: from a key, or a mouse. Not after a touch, where the field's focus
  // would raise the keyboard over what the choice brought.
  const pick = (s: Suggested, e?: MouseEvent) => {
    put([], "");
    onChange({ value: s.value, shown: s.label });
    if (!e || e.detail === 0 || window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      field.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!found.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setMarked((i) => Math.min(i + 1, found.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setMarked((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter" && found[marked]) {
      e.preventDefault();
      pick(found[marked]);
    }
  };
  useEffect(() => {
    const mine = ++ticket.current;
    // Only the words typed are asked about; a chosen suggestion's value is not.
    if (value !== shown || shown.trim().length < 2) {
      setFound([]);
      setStatus("");
      setMarked(-1);
      return;
    }
    const timer = window.setTimeout(async () => {
      const list = await suggest(shown).catch(() => null);
      if (ticket.current !== mine) return;
      setFound(list ?? []);
      setStatus(list === null ? "failed" : list.length ? "found" : "none");
      setMarked(-1);
    }, SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
      ticket.current++;
    };
  }, [shown, value, suggest]);
  return (
    <>
      <Input
        ref={field}
        aria-label={label}
        data-autofocus
        value={shown}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={found.length > 0}
        aria-controls={found.length ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={found[marked] ? `${listId}-${marked}` : undefined}
        onKeyDown={onKeyDown}
        onChange={(e) => onChange({ value: e.target.value, shown: e.target.value })}
      />
      <span role="status" className="sr-only">
        {status === "failed"
          ? "Suggestions could not be loaded."
          : status === "none"
            ? "No suggestions."
            : status === "found"
              ? found.length === 1
                ? "1 suggestion."
                : `${found.length} suggestions.`
              : ""}
      </span>
      {found.length && chips ? (
        <div
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="scroll-quiet flex gap-xs overflow-x-auto"
        >
          {found.map((s, i) => (
            <Chip
              key={s.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === marked}
              disabled={disabled}
              className={cn("shrink-0", i === marked && MARKED)}
              onClick={(e) => pick(s, e)}
            >
              {glyph}
              {s.label}
            </Chip>
          ))}
        </div>
      ) : found.length ? (
        <OptionList id={listId} role="listbox" aria-label={`${label} suggestions`}>
          {found.map((s, i) => (
            <Option
              key={s.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === marked}
              title={s.label}
              disabled={disabled}
              className={i === marked ? MARKED : ""}
              onClick={(e) => pick(s, e)}
            />
          ))}
        </OptionList>
      ) : null}
    </>
  );
}
