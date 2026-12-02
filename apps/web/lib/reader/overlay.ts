"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { raise, stackFrom, withStack } from "./href.ts";
import type { Overlay } from "./params.ts";

/*
 * The sheets over the page live in the address, so a shared link opens them and the back button
 * lowers the top one. Raising a sheet pushes an entry without asking the server for the page
 * again (the page beneath has not changed), marked in the entry's state as one of ours; lowering
 * the top sheet goes back over that entry when it is ours, which is what the back button does
 * too, and otherwise (a stack the reader arrived on) replaces the address without it.
 */
const CHANGE = "ws.reader.overlay";

const subscribe = (notify: () => void) => {
  window.addEventListener("popstate", notify);
  window.addEventListener(CHANGE, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(CHANGE, notify);
  };
};

const here = () => `${window.location.pathname}${window.location.search}`;
const ours = () => Number((window.history.state as { wsSheet?: number } | null)?.wsSheet ?? 0);

/** The address's search, for the shell to read the sheets from. Empty on the server. */
export const useAddressSearch = () =>
  useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );

export const currentStack = () => stackFrom(new URLSearchParams(window.location.search));

/**
 * Go to an address that differs from this one only in its sheets. `replace` swaps the top sheet
 * for its neighbor (the next verse) without a new entry.
 */
export function showSheets(href: string, replace = false) {
  if (href === here()) return;
  const state = window.history.state as Record<string, unknown> | null;
  if (replace) window.history.replaceState(state, "", href);
  else window.history.pushState({ ...state, wsSheet: ours() + 1 }, "", href);
  window.dispatchEvent(new Event(CHANGE));
}

/**
 * Surfaces over the page that a kept tab would leave behind (the Daily deck). While one stands,
 * the dock offers no tabs: the chat raised over it is a layer to lower back into it, not a page
 * among the kept ones.
 */
const TABS_HELD = "ws.reader.tabs-held";
let tabsHeld = 0;

/** Hold the dock's tabs away while a surface stands over the page. Returns the release. */
export function holdTabs() {
  tabsHeld += 1;
  window.dispatchEvent(new Event(TABS_HELD));
  let released = false;
  return () => {
    if (released) return;
    released = true;
    tabsHeld -= 1;
    window.dispatchEvent(new Event(TABS_HELD));
  };
}

const subscribeTabsHeld = (notify: () => void) => {
  window.addEventListener(TABS_HELD, notify);
  return () => window.removeEventListener(TABS_HELD, notify);
};

/** Whether a surface over the page holds the dock's tabs away. */
export const useTabsHeld = () =>
  useSyncExternalStore(
    subscribeTabsHeld,
    () => tabsHeld > 0,
    () => false,
  );

/** The chat's own page, while it is open, which takes the chat rather than a sheet of it. */
let chatHere: ((ask?: string) => void) | null = null;

/** The chat's page registers itself while it is open. Returns the release. */
export function provideChatHere(take: (ask?: string) => void) {
  chatHere = take;
  return () => {
    if (chatHere === take) chatHere = null;
  };
}

/**
 * Raise a sheet over the ones open; a chat may carry its first message. On the chat's own page the
 * chat is never raised over itself: the page takes it (`provideChatHere`).
 */
export function openOverlay(o: Overlay, ask?: string) {
  if (o.kind === "chat" && chatHere) return chatHere(ask);
  showSheets(withStack(here(), raise(currentStack(), o), ask));
}

/**
 * Keep a phone's keyboard for the chat's field, which is drawn after the press. iOS raises the
 * keyboard only for a focus made during the tap, so the tap focuses a stand-in field in the dock
 * first; the keyboard comes up for it and stays as focus moves to the real field, and the
 * stand-in goes once it has let go. Inside the dock, it also tells a sheet to leave the caret
 * there. Called from a press, before anything that waits: a question chosen to set in the
 * composer as well as a link that opens the chat.
 */
export function holdKeyboard() {
  const dock = document.querySelector("[data-dock]");
  if (!dock) return;
  const standIn = document.createElement("input");
  standIn.className = "sr-only";
  standIn.tabIndex = -1;
  standIn.setAttribute("aria-hidden", "true");
  standIn.addEventListener("blur", () => standIn.remove(), { once: true });
  dock.append(standIn);
  standIn.focus({ preventScroll: true });
}

/** Raise the chat to be typed into, its keyboard up on a phone. */
export function openChat() {
  holdKeyboard();
  openOverlay({ kind: "chat" });
}

/**
 * Go to the chat's own page (`href`) to be typed into, its keyboard up on a phone: the page's
 * composer opens with the caret as it arrives. On the page already, its composer opens there.
 */
export function openChatPage(go: (href: string) => void, href: string) {
  if (chatHere) return chatHere();
  holdKeyboard();
  go(href);
}

/** Lower the top sheet. */
export function closeOverlay() {
  if (ours() > 0) {
    window.history.back();
    return;
  }
  const stack = currentStack();
  window.history.replaceState(window.history.state, "", withStack(here(), stack.slice(0, -1)));
  window.dispatchEvent(new Event(CHANGE));
}

/**
 * Lower the sheet of one kind wherever it stands (the chat's tab let go from the tray while a
 * verse it cited is over it), or every sheet. The top one alone goes back over its entry, as
 * `closeOverlay` does. From deeper in the stack the address is replaced, and the entry is no
 * longer one of ours: going back from it would bring back what was just lowered.
 */
export function dropOverlays(kind?: Overlay["kind"]) {
  const stack = currentStack();
  const rest = kind ? stack.filter((o) => o.kind !== kind) : [];
  if (rest.length === stack.length) return;
  if (kind && stack.at(-1)?.kind === kind) return closeOverlay();
  const state = window.history.state as Record<string, unknown> | null;
  window.history.replaceState({ ...state, wsSheet: 0 }, "", withStack(here(), rest));
  window.dispatchEvent(new Event(CHANGE));
}

/** The chat's first message has been sent: it leaves the address, so a refresh does not send it again. */
export function dropAsk() {
  const href = withStack(here(), currentStack());
  if (href === here()) return;
  window.history.replaceState(window.history.state, "", href);
  window.dispatchEvent(new Event(CHANGE));
}

/**
 * The sheets over the page, and the ways to raise and lower them, for the parts that do.
 * `newTab` goes to another page from a sheet, keeping the page beneath as a tab first.
 */
export const OverlayContext = createContext<{
  stack: Overlay[];
  open: (o: Overlay, ask?: string) => void;
  close: () => void;
  newTab: (href: string) => void;
}>({ stack: [], open: () => {}, close: () => {}, newTab: () => {} });

export const useOverlay = () => useContext(OverlayContext);
