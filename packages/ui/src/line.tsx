"use client";

import { type ReactNode, type Ref, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "./button.tsx";
import { Chip } from "./chip.tsx";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { GrowingText } from "./growing-text.tsx";
import { ArrowGlyph } from "./icons.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";

export interface LineProps {
  /**
   * `head` opens a section as a card, where the line makes something; `foot` floats at the foot of
   * the window, where it changes what the page shows. A page keeps one of the two; the foot's comes
   * over a head's only to ask one question. `sheet` stands in a sheet's footer, over its actions, and
   * changes what the sheet shows.
   */
  placement?: "head" | "foot" | "sheet";
  /** What the line is for, read aloud as the field's name. */
  label: string;
  /**
   * At the head, its name over the field, seen after something is typed too: "Prompt", so it is told
   * from the rows of the `Setup` beneath it.
   */
  name?: ReactNode;
  /** At the head, across from its name: the ways the field may be filled, as a `Segmented`. */
  modes?: ReactNode;
  /**
   * The field takes text of many lines, such as lyrics pasted in: it opens deep, scrolls once it is
   * long, and Enter starts a line, so its button sends, or Enter with Command or Control.
   */
  lines?: boolean;
  /** Shown while it is empty: an example of what to say, or the question being asked. */
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  /** Send what is typed, or, while it is empty, do what `whenEmpty` says. */
  onSend: () => void;
  /** At the head, the words on its button: "Make it". At the foot the button is an arrow. */
  action?: string;
  /** A glyph before the words on its button: at the head its `action`, at the foot `whenEmpty`. */
  icon?: ReactNode;
  /** Keep the action named even after typing. */
  submitLabel?: string | undefined;
  /** What sending does while nothing is typed, as the button's words: "Another take". */
  whenEmpty?: string | undefined;
  /** What the line speaks about while it is not the whole page: a part pointed at. */
  about?: { label: string; onClear: () => void } | undefined;
  /**
   * At the foot, it was opened by a press elsewhere on the page to ask one question: it rises again
   * where it already stood, and the page recedes behind it, so the eye finds it. A press on the page lets go as Escape does.
   */
  asking?: boolean;
  /** Escape: let go of what is being asked or pointed at. */
  onEscape?: () => void;
  /** Beneath the field at the head: what was heard so far, in a few words. */
  note?: ReactNode;
  /** Beside the button at the head: the other way in ("Add recording"). */
  accessory?: ReactNode;
  /** What was sent is on its way: the button is closed. */
  busy?: boolean;
  /** At the head, what it is made with: a row of `PickTile`, then a `Setup` once one is chosen. */
  children?: ReactNode;
  /** What is typed also finds what is on the page, so the page's find key goes to it. */
  finds?: boolean;
  fieldRef?: Ref<HTMLTextAreaElement>;
}

/** The page's body never changes, so there is nothing to listen for. */
const still = () => () => {};

/**
 * The one place a person says what they want, in their own words, in place of a form: at the head
 * of a section it makes a thing, and at the foot of the window it changes the thing on the page, or
 * answers what a word of its `Statement` asks. Enter sends and Shift Enter starts a line, so several can be
 * said at once. It is never one field among others: a page that needs a second field asks for it
 * here, one question at a time, and words that must be exact stand in the `Setup` beneath it.
 */
export function Line({
  placement = "head",
  label,
  name,
  modes,
  lines = false,
  placeholder,
  value,
  onChange,
  onSend,
  action = UI_COPY.send,
  icon,
  submitLabel,
  whenEmpty,
  about,
  asking = false,
  onEscape,
  note,
  accessory,
  busy = false,
  children,
  finds,
  fieldRef,
}: LineProps) {
  // In a sheet it is the same one row, resting on the sheet's own glass.
  const floats = placement === "foot";
  const foot = placement !== "head";
  // At the foot it is drawn at the page's end, so nothing it is placed in can hold or clip it.
  // One drawn by a press is there at once, so the press can put the cursor in it.
  const body = useSyncExternalStore(
    still,
    () => document.body,
    () => null,
  );
  // What it was last opened for: a question, or a part of the page. Each is lit as it is taken up,
  // and so is the line itself as it first stands there, but never as it is let go.
  const called = asking ? `asks ${label}` : about ? `about ${about.label}` : "";
  const [arrived, setArrived] = useState(false);
  const typed = value.trim() !== "";
  const open = !busy && (typed || whenEmpty !== undefined);
  // A page's own act leads it, so at its foot the line is glass without the accent.
  const words = submitLabel ?? (typed ? null : whenEmpty);
  const send = foot ? (
    <button
      type="submit"
      disabled={!open}
      aria-label={words ?? action}
      className={cn(
        "press glass-edge text-label-sm inline-flex h-row min-w-row shrink-0 items-center justify-center gap-xs rounded-pill bg-fill-2 text-ink-1 disabled:pointer-events-none disabled:opacity-disabled",
        words ? "px-md" : "px-xs",
        focusRing,
      )}
    >
      {words ? icon : null}
      {words ?? <ArrowGlyph aria-hidden className="-rotate-90" />}
    </button>
  ) : (
    <Button type="submit" variant="primary" disabled={!open}>
      {icon}
      {action}
    </Button>
  );
  const field = (
    <GrowingText
      ref={fieldRef}
      aria-label={label}
      data-find={finds || undefined}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      rows={foot || lines ? "few" : "all"}
      dir={lines ? "auto" : undefined}
      className={cn(
        "flex-1",
        foot ? "text-body py-xs" : "line-field text-ink-1",
        !foot && (lines ? "line-field-lines text-body" : "text-statement"),
      )}
      onKeyDown={(e) => {
        const sends = lines ? e.metaKey || e.ctrlKey : !e.shiftKey;
        if (e.key === "Enter" && sends && !e.nativeEvent.isComposing) {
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
      data-asking={(floats && asking) || undefined}
      className={
        foot
          ? cn(
              "flex flex-wrap items-center gap-sm rounded-sheet py-xs ps-md pe-xs",
              floats ? "line-foot glass-float" : "w-full bg-fill",
            )
          : "card-surface relative flex min-w-0 flex-col gap-md rounded-sheet p-sheet-margin"
      }
    >
      {floats ? <LiquidGlass floating kind="surface" /> : null}
      {floats && (called || !arrived) ? (
        <span
          key={called}
          aria-hidden
          className="line-light"
          onAnimationEnd={() => setArrived(true)}
        />
      ) : null}
      {about ? (
        <Chip onClick={about.onClear} onDismiss={about.onClear} dismissLabel={UI_COPY.clear}>
          {about.label}
        </Chip>
      ) : null}
      {foot ? (
        // Beside a long name on a phone, the field and its button go to the next line together.
        <div className="flex min-w-2/3 flex-1 items-end gap-sm">
          {field}
          {send}
        </div>
      ) : (
        <>
          {name ? (
            <div className="flex min-w-0 flex-col gap-sm">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <span aria-hidden className="text-heading flex items-center gap-xs text-ink-1">
                  {name}
                </span>
                {modes}
              </div>
              {field}
            </div>
          ) : (
            field
          )}
          {children}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-sm">
            <div
              aria-live="polite" // On a phone what was heard has a row of its own, so the buttons never meet it.
              className="text-subhead min-w-0 grow basis-full text-ink-3 empty:hidden md:basis-0"
            >
              {note}
            </div>
            {accessory}
            {send}
          </div>
        </>
      )}
    </form>
  );
  if (!floats) return form;
  if (!body) return null;
  return createPortal(
    <>
      {asking ? <div aria-hidden className="line-scrim" onClick={onEscape} /> : null}
      {form}
    </>,
    body,
  );
}
