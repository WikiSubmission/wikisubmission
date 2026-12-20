"use client";

/*
 * The dock is the chat's composer while the chat is open: the chat claims it, and the dock hands
 * each message over instead of searching. Released when the chat closes. Each chat on screen holds
 * a claim of its own and lets go of that one only, so a sheet's chat that goes after the chat's
 * page has claimed (Expand, where the sheet outlives the address for a render) leaves the page's.
 */
const composers: ((text: string) => void)[] = [];

export function claimComposer(send: (text: string) => void) {
  const claim = (text: string) => send(text);
  composers.push(claim);
  return () => {
    const at = composers.indexOf(claim);
    if (at >= 0) composers.splice(at, 1);
  };
}

/*
 * A question handed to the chat for the reader to send, never sent for them: an opening offered
 * on a page or in the chat, Ask on a verse, Ask from search. The composer that is up (the dock, or
 * the site's search as the chat's composer) takes it into its field with the caret, as the app
 * does. One handed before a composer listens waits for the first that does.
 */
const DRAFT = "ws.chat.draft";
let waiting = "";

export function draftForChat(text: string) {
  waiting = text;
  window.dispatchEvent(new CustomEvent<string>(DRAFT, { detail: text }));
}

/** A composer takes drafts into its field for as long as it listens. Returns the release. */
export function onChatDraft(fill: (text: string) => void) {
  if (waiting) {
    fill(waiting);
    waiting = "";
  }
  const take = (event: Event) => {
    waiting = "";
    fill((event as CustomEvent<string>).detail);
  };
  window.addEventListener(DRAFT, take);
  return () => window.removeEventListener(DRAFT, take);
}

/**
 * Whether a chat's field takes the focus as the chat opens: on a desk, where it costs nothing.
 * On a phone the keyboard would rise over the chat's opening questions, so it waits for a tap on
 * the field, as the app keeps it down. A question handed to the chat (`focusComposerField`) still
 * brings the caret.
 */
export const chatFieldTakesFocus = () =>
  typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

const composerField = () =>
  document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    "[data-dock] input, [data-dock] textarea",
  );

/**
 * The field a composer types into, focused with the caret at the end of what it holds. A phone
 * raises its keyboard only for a focus inside the tap itself, so the field is focused at once;
 * where it has yet to mount (the chat still rising), a stand-in field takes the focus in the tap
 * and hands it on when the composer's field is there, and the keyboard stays up across the move.
 */
export function focusComposerField() {
  const now = composerField();
  let standIn: HTMLInputElement | null = null;
  if (now) now.focus({ preventScroll: true });
  else {
    standIn = document.createElement("input");
    standIn.setAttribute("aria-hidden", "true");
    standIn.tabIndex = -1;
    // The root size keeps a phone from zooming to the field as it takes the focus.
    Object.assign(standIn.style, {
      position: "fixed",
      insetBlockStart: "0",
      insetInlineStart: "0",
      inlineSize: "1em",
      blockSize: "1em",
      opacity: "0",
      fontSize: "1rem",
      pointerEvents: "none",
    });
    document.body.append(standIn);
    standIn.focus({ preventScroll: true });
  }
  let frames = 0;
  const settle = () => {
    const field = composerField();
    if (!field) {
      if (++frames < 60) requestAnimationFrame(settle);
      else standIn?.remove();
      return;
    }
    field.focus({ preventScroll: true });
    const end = field.value.length;
    field.setSelectionRange(end, end);
    standIn?.remove();
  };
  requestAnimationFrame(settle);
}

/** Sends to the open chat; false when no chat has claimed the dock. */
export function sendToChat(text: string) {
  const composer = composers.at(-1);
  if (!composer) return false;
  composer(text);
  return true;
}
