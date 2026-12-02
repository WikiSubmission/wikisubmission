import { sessionStore } from "../storage.ts";
import type { Place } from "./href.ts";
import { keysOf, PARAMS } from "./params.ts";
import type { Work } from "./work.ts";

/**
 * A page kept aside in the dock's tray: lowered with the sheet's chevron rather than left, so the
 * reader can hold a sura, a search, and the chat at once and move between them. A tab is its
 * address and where it was scrolled; opening it follows the address again and puts the scroll back.
 * The tabs live in this browser tab only (session storage), as the chat does, under the work's
 * storage prefix.
 */
/** What a tab holds: a page, or the chat, which is one conversation in this browser tab. */
export type TabPlace = Place | { kind: "chat" };

export interface ReaderTab {
  id: string;
  /** Which page it is, languages and landing marks aside: two tabs never share one. */
  key: string;
  href: string;
  place: TabPlace;
  scroll: number;
}

/** The chat's key: there is one conversation, so one tab. No page's key is a bare word. */
export const CHAT_KEY = "chat";

/** The chat as a tab: opening it raises the chat over whatever is in the sheet. */
export const chatTab = (href: string): ReaderTab => ({
  id: tabId(),
  key: CHAT_KEY,
  href,
  place: { kind: "chat" },
  scroll: 0,
});

/** The key a work's tabs are kept under: `ws.quran.tabs` for the Quran, a stored value. */
const storeOf = (work: Work) => `${work.storage}.tabs`;
/** The most kept at once; past it the oldest goes. */
export const MAX_TABS = 12;

/**
 * Landing marks say how a page was landed on, not which page: a kept address drops them, since the
 * scroll is kept instead. The sheets over a page stay, so a tab opens as it was left. A chat's first message goes, or it would be
 * sent again.
 */
const DROPPED = keysOf("landing");
/** What names the page beside its path. Settings are left out: a sura is one tab in any language. */
const NAMING = keysOf("page").filter((k) => !PARAMS[k].sameTab);

/** The address a tab keeps: where the reader is, without the marks that landed them there. */
export function tabHref(url: URL) {
  const q = new URLSearchParams(url.search);
  for (const name of DROPPED) q.delete(name);
  const s = q.toString().replace(/%3A/gi, ":");
  return `${url.pathname}${s ? `?${s}` : ""}`;
}

/** Which page an address is, for two tabs never to hold one. */
export function tabKey(href: string) {
  const url = new URL(href, "http://reader");
  const q = new URLSearchParams();
  for (const name of NAMING) {
    const v = url.searchParams.get(name);
    if (v) q.set(name, v);
  }
  const s = q.toString();
  return s ? `${url.pathname}?${s}` : url.pathname;
}

export const tabId = () => Math.random().toString(36).slice(2, 10);

/**
 * Keep a tab, first: the tabs stand in the order they were last kept, the most recent first.
 * Another tab for the same page gives way to it, and past the limit the oldest goes.
 */
export function keep(tabs: ReaderTab[], tab: ReaderTab) {
  const others = tabs.filter((t) => t.key !== tab.key && t.id !== tab.id);
  return [tab, ...others].slice(0, MAX_TABS);
}

export function loadTabs(work: Work): ReaderTab[] {
  return sessionStore.readJson(storeOf(work), (tabs) =>
    Array.isArray(tabs) ? (tabs as ReaderTab[]) : [],
  );
}

export function saveTabs(work: Work, tabs: ReaderTab[]) {
  // Storage can be refused; the tabs still hold for as long as the page is open.
  if (tabs.length) sessionStore.writeJson(storeOf(work), tabs);
  else sessionStore.remove(storeOf(work));
}
