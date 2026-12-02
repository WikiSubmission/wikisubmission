"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "./cn.ts";
import { AlertGlyph } from "./icons.tsx";

export type ToastTone = "plain" | "danger";

export interface ToastMessage {
  text: ReactNode;
  tone: ToastTone;
  /** Tells one showing of the same words from the next, so each is announced and timed anew. */
  id: number;
}

/** How long a toast stands before it goes, in milliseconds. */
const STANDS = 4000;

/**
 * What came of an act the reader just did, said where they will see it wherever they are on the
 * page: a capsule of floating glass at the foot of the viewport, centered, above the dock and any
 * sheet, that stands four seconds and goes. `danger` leads with the alert glyph in the danger ink,
 * for an act that did not happen ("One test a minute"). Words only, never a control: what can be
 * done about it lives on the page. Read aloud as it arrives; Reduce Motion drops its entrance.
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
        inline ? "absolute bottom-md px-md" : "fixed bottom-xl px-sheet-margin",
      )}
    >
      {message ? (
        <div
          key={message.id}
          className={cn(
            "toast glass-float text-subhead flex max-w-status items-center gap-xs rounded-pill px-md py-sm text-ink-1",
          )}
        >
          {message.tone === "danger" ? <AlertGlyph color="danger" aria-hidden /> : null}
          <span>{message.text}</span>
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
  const show = useCallback((text: ReactNode, tone: ToastTone = "plain") => {
    next.current += 1;
    setMessage({ text, tone, id: next.current });
  }, []);
  const toast = <Toast message={message} onDone={() => setMessage(null)} inline={inline} />;
  return { toast, show };
}
