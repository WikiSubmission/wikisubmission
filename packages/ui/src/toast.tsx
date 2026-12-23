"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn, focusRing } from "./cn.ts";
import { AlertGlyph } from "./icons.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";

export type ToastTone = "plain" | "danger";

/** The one thing a toast offers beside its words: a word in the accent that does it. */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  text: ReactNode;
  tone: ToastTone;
  action?: ToastAction | undefined;
  /** Tells one showing of the same words from the next, so each is announced and timed anew. */
  id: number;
}

/** How long a toast stands before it goes, in milliseconds. */
const STANDS = 4000;

/**
 * What came of an act the reader just did, said where they will see it wherever they are on the
 * page: a capsule of floating glass at the foot of the viewport, centered, above the dock and any
 * sheet, that stands four seconds and goes. `danger` leads with the alert glyph in the danger ink,
 * for an act that did not happen ("One test a minute"). Words only, unless the act is one that
 * leads somewhere ("Bookmarked", View): then one `action` stands at its end, and the reader may
 * take it or let the toast go. What can be done about a failure lives on the page. Read aloud as it arrives; Reduce Motion drops its entrance.
 * It is drawn in the body, so a page's transform (its fade) never moves it off the viewport; inside
 * a sheet it is drawn in place (`inline`), above the sheet.
 */
export function Toast({
  message,
  onDone,
  inline = false,
}: {
  message: ToastMessage | null;
  onDone: () => void;
  /**
   * Drawn where it is rendered rather than in the body, at the foot of the nearest positioned box:
   * inside a sheet, which as a modal dialog stands above the body and would hide it.
   */
  inline?: boolean;
}) {
  const done = useRef(onDone);
  done.current = onDone;
  // biome-ignore lint/correctness/useExhaustiveDependencies: each message's id starts its own clock.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => done.current(), STANDS);
    return () => clearTimeout(timer);
  }, [message?.id]);
  // The body exists only in the browser, so the toast waits for the first render there.
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => setBody(document.body), []);
  if (!body) return null;
  const view = (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none inset-x-0 z-dock flex justify-center",
        inline ? "absolute bottom-md px-md" : "toast-place fixed bottom-xl px-sheet-margin",
      )}
    >
      {message ? (
        <div
          key={message.id}
          className={cn(
            "toast glass-float text-subhead flex max-w-status items-center gap-sm rounded-pill px-md py-sm text-ink-1",
            message.action && "pointer-events-auto",
          )}
        >
          <LiquidGlass floating kind="surface" />
          {message.tone === "danger" ? (
            <AlertGlyph color="danger" aria-hidden className="shrink-0" />
          ) : null}
          {/* A word longer than the capsule, such as an address, breaks inside it. */}
          <span className="wrap-anywhere min-w-0 text-pretty">{message.text}</span>
          {message.action ? (
            <button
              type="button"
              onClick={() => {
                message.action?.onClick();
                done.current();
              }}
              // The message wraps; the action's label stands whole on one line beside it.
              className={cn(
                "shrink-0 whitespace-nowrap rounded-pill font-medium text-accent",
                focusRing,
              )}
            >
              {message.action.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
  return inline ? view : createPortal(view, body);
}

/** A page's one toast: the element to render once, and `show` to say something in it. */
export function useToast({ inline = false }: { inline?: boolean } = {}) {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const next = useRef(0);
  const show = useCallback((text: ReactNode, tone: ToastTone = "plain", action?: ToastAction) => {
    next.current += 1;
    setMessage({ text, tone, action, id: next.current });
  }, []);
  const toast = <Toast message={message} onDone={() => setMessage(null)} inline={inline} />;
  return { toast, show };
}
