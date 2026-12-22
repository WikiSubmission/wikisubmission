"use client";

import { type ReactNode, type Ref, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { GrowingText } from "./growing-text.tsx";
import { ArrowGlyph, CloseGlyph } from "./icons.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";

export interface LineProps {
  /**
   * `head` opens a section as a card, where the line makes something; `foot` floats at the foot of
   * the window, where it changes what the page shows. A page keeps one of the two; the foot's comes
   * over a head's only to ask one question.
   */
  placement?: "head" | "foot";
  /** What the line is for, read aloud as the field's name. */
  label: string;
  /** Shown while it is empty: an example of what to say, or the question being asked. */
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  /** Send what is typed, or, while it is empty, do what `whenEmpty` says. */
  onSend: () => void;
  /** At the head, the words on its button: "Make it". At the foot the button is an arrow. */
  action?: string;
  /** What sending does while nothing is typed, as the button's words: "Another take". */
  whenEmpty?: string | undefined;
  /** What the line speaks about while it is not the whole page: a part pointed at. */
  about?: { label: string; onClear: () => void } | undefined;
  /** Escape: let go of what is being asked or pointed at. */
  onEscape?: () => void;
  /** Beneath the field at the head: what was heard so far, in a few words. */
  note?: ReactNode;
  /** Beside the button at the head: the other way in ("Add recording"). */
  accessory?: ReactNode;
  /** What was sent is on its way: the button is closed. */
  busy?: boolean;
  /** At the head, what the line can be said with: a row of `PickTile`. */
  children?: ReactNode;
  /** What is typed also finds what is on the page, so the page's find key goes to it. */
  finds?: boolean;
  fieldRef?: Ref<HTMLTextAreaElement>;
}

/**
 * The one place a person says what they want, in their own words, in place of a form: at the head
 * of a section it makes a thing, and at the foot of the window it changes the thing on the page, or
 * answers what a word of its `Statement` asks. Enter sends and Shift Enter starts a line, so several can be
 * said at once. It is never one field among others: a page that needs a second field asks for it
 * here, one question at a time.
 */
export function Line({
  placement = "head",
  label,
  placeholder,
  value,
  onChange,
  onSend,
  action = UI_COPY.send,
  whenEmpty,
  about,
  onEscape,
  note,
  accessory,
  busy = false,
  children,
  finds,
  fieldRef,
}: LineProps) {
  const foot = placement === "foot";
  // At the foot it is drawn at the page's end, so nothing it is placed in can hold or clip it.
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => setBody(document.body), []);
  const typed = value.trim() !== "";
  const open = !busy && (typed || whenEmpty !== undefined);
  const words = foot ? (typed || whenEmpty === undefined ? null : whenEmpty) : action;
  const send = (
    <button
      type="submit"
      disabled={!open}
      aria-label={words ?? action}
      className={cn(
        "press glass-edge text-label-sm inline-flex shrink-0 items-center justify-center rounded-pill disabled:pointer-events-none disabled:opacity-disabled",
        foot ? "h-row min-w-row" : "h-row",
        words ? "px-md" : "px-xs",
        // A page's own act leads it, so at its foot the line is glass without the accent.
        foot ? "bg-fill-2 text-ink-1" : "glass-tinted",
        focusRing,
      )}
    >
      {foot ? null : <LiquidGlass />}
      {words ?? <ArrowGlyph aria-hidden className="-rotate-90" />}
    </button>
  );
  const field = (
    <GrowingText
      ref={fieldRef}
      aria-label={label}
      data-find={finds || undefined}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      rows={foot ? "few" : "all"}
      className={cn("flex-1", foot ? "text-body py-xs" : "text-statement text-ink-1")}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          if (open) onSend();
        }
        if (e.key === "Escape" && onEscape) {
          e.preventDefault();
          onEscape();
        }
      }}
    />
  );
  const form = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (open) onSend();
      }}
      className={
        foot
          ? "line-foot glass-float flex items-end gap-sm rounded-sheet py-xs ps-md pe-xs"
          : "card-surface relative flex min-w-0 flex-col gap-md rounded-sheet p-sheet-margin"
      }
    >
      {foot ? <LiquidGlass floating kind="surface" /> : null}
      {about ? (
        <span className="text-label-sm inline-flex h-row max-w-1/2 shrink-0 items-center rounded-pill bg-fill ps-control-x-sm text-ink-1">
          <span className="truncate">{about.label}</span>
          <button
            type="button"
            aria-label={UI_COPY.clear}
            onClick={about.onClear}
            className={cn(
              "inline-flex size-hit-sm shrink-0 items-center justify-center rounded-pill text-ink-2 hover:text-ink-1",
              focusRing,
            )}
          >
            <CloseGlyph />
          </button>
        </span>
      ) : null}
      {field}
      {foot ? (
        send
      ) : (
        <>
          {children}
          <div className="flex min-w-0 flex-wrap items-center gap-sm">
            <div aria-live="polite" className="text-subhead min-w-0 flex-1 text-ink-3">
              {note}
            </div>
            {accessory}
            {send}
          </div>
        </>
      )}
    </form>
  );
  if (!foot) return form;
  return body ? createPortal(form, body) : null;
}
