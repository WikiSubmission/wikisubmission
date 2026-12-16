"use client";

import {
  ArrowGlyph,
  ClearButton,
  cn,
  focusRing,
  LiquidGlass,
  SearchGlyph,
  StopGlyph,
  searchInputClasses,
  UI_COPY,
} from "@ws/ui";
import type { ComponentProps, ReactNode } from "react";

interface DockFieldProps extends Omit<ComponentProps<"input">, "onChange" | "value"> {
  value: string;
  onChange: (value: string) => void;
  /** A second way on from the field (a scope menu), after the words and before Clear, shown while the field is in use. */
  action?: ReactNode;
  /** What sends the words (`DockSend`, or Stop in its place), at the capsule's end after Clear, shown while the field is in use. */
  send?: ReactNode;
  /** The leading glyph; the magnifier unless the field does something other than search. */
  glyph?: ReactNode;
}

/**
 * The open capsule: the search glyph where the status glyph sat, the field, the action if any (a
 * scope menu), Clear once there are words to clear (no empty slot held for it before), and Send if
 * any at the trailing edge. It takes the whole capsule, which draws the accent line round itself while it has
 * the caret.
 */
export function DockField({
  value,
  onChange,
  action,
  send,
  glyph,
  className,
  ...rest
}: DockFieldProps) {
  return (
    <div
      className={cn(
        "group/field flex h-full w-full min-w-0 items-center gap-sm ps-md pe-sm",
        className,
      )}
    >
      <span
        className="flex size-icon-md shrink-0 items-center justify-center text-ink-2 transition-colors group-focus-within/field:text-accent"
        aria-hidden
      >
        {glyph ?? <SearchGlyph />}
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className={searchInputClasses}
        {...rest}
      />
      {/* The action and Send show only while the field is in use (the caret in it, or a control
          or its menu, which opens inside the field), so a field at rest is the prompt alone. While
          a menu is open they show regardless: the menu moves the focus to its first choice, and
          hiding at the instant the field lets go of it would leave that choice unfocusable,
          dropping the focus to the page and the menu with it. The action may shrink to half the
          field and no further, so a long name truncates rather than squeezing the field to
          nothing. */}
      {action ? (
        <InUse className="dock-field-action min-w-0 max-w-1/2 shrink">{action}</InUse>
      ) : null}
      {value !== "" ? <ClearButton onClick={() => onChange("")} /> : null}
      {/* Send also shows while there are words to send, so a question handed to the field without
          the caret (a phone that kept its keyboard down) can still be sent. */}
      {send ? (
        <InUse className="shrink-0" shown={value.trim() !== ""}>
          {send}
        </InUse>
      ) : null}
    </div>
  );
}

/** A control in the field shown while it is in use, holding the caret in the field when pressed. */
function InUse({
  className,
  shown = false,
  children,
}: {
  className: string;
  /** Shown whether or not the field is in use. */
  shown?: boolean;
  children: ReactNode;
}) {
  return (
    // A press here keeps the caret in the field. A phone's button takes no focus when tapped, so
    // without this the field lost it first, the control hid with it, and the tap landed on
    // nothing: the scope menu could not be opened on a phone.
    // biome-ignore lint/a11y/noStaticElementInteractions: the control inside is the control; this only holds focus
    <span
      className={cn(
        shown ? "flex" : "hidden group-focus-within/field:flex has-aria-expanded:flex",
        className,
      )}
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </span>
  );
}

/**
 * Send, at the end of a composer's field: the arrow up in the tinted glass, the one action that
 * leads, as the composer it stands for draws it (PromptButton). Closed while there is nothing to
 * send. Enter sends as well; this is the way for a hand on a phone. `stop`, while an answer is on
 * its way, makes it Stop in the same place: the square, which ends the answer where it is.
 */
export function DockSend({
  stop = false,
  className,
  ...rest
}: Omit<ComponentProps<"button">, "children"> & { stop?: boolean }) {
  return (
    <button
      type="button"
      aria-label={stop ? UI_COPY.stopAnswer : UI_COPY.send}
      title={stop ? UI_COPY.stop : UI_COPY.send}
      className={cn(
        "press glass-tinted glass-edge flex size-hit-sm shrink-0 items-center justify-center rounded-pill disabled:opacity-disabled",
        focusRing,
        className,
      )}
      // Pressed without taking the focus from the field, so a phone's keyboard stays up.
      onMouseDown={(e) => e.preventDefault()}
      {...rest}
    >
      <LiquidGlass />
      {stop ? <StopGlyph /> : <ArrowGlyph className="-rotate-90" />}
    </button>
  );
}
