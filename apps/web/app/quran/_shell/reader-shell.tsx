"use client";

import { DockHost, NoteLinksContext, PageSheet, PageSheetProgress } from "@ws/reader";
import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import { SparkleGlyph } from "@ws/ui";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { useBookmarksOpener } from "../../../components/bookmarks/bookmarks";
import { useHistoryOpener } from "../../../components/history/history";
import { SheetMenu, SheetMenuProvider } from "../../../components/reader/sheet-menu";
import { VerseSelection } from "../../../components/reader/verse-selection";
import { SectionInside } from "../../../components/section-bar";
import { releaseUnaskedSubject } from "../../../lib/ai/chat-session";
import { entryIndex, previousPage } from "../../../lib/history-entries";
import {
  type AppendixSummary,
  type ChapterSummary,
  type Place,
  plainState,
  type ReaderRoute,
  type ReaderState,
  withStack,
} from "../../../lib/reader/href";
import { useReaderLinks } from "../../../lib/reader/links";
import {
  closeOverlay,
  currentStack,
  dropOverlays,
  OverlayContext,
  openOverlay,
  useAddressSearch,
} from "../../../lib/reader/overlay";
import { MAX_SHEETS, quranQuery, type Settings } from "../../../lib/reader/params";
import { barAheadOf, barOf, sheetBarOf, titleOf } from "../../../lib/reader/places";
import { ShownChapters, ShownState } from "../../../lib/reader/shown-chapters";
import {
  CHAT_KEY,
  chatTab,
  keep,
  loadTabs,
  type ReaderTab,
  saveTabs,
  tabHref,
  tabId,
  tabKey,
} from "../../../lib/reader/tabs";
import { type Way, wayOf } from "../../../lib/reader/way";
import { inWork, WORKS, type WorkId } from "../../../lib/reader/work";
import { useArrivalScroll } from "./arrival";
import { ReaderDock, type TrayRow } from "./dock";

/** The sheets' kinds (the chat, a verse's, a root's), loaded once the page is idle, not with it. */
const loadSheets = () => import("../../../components/reader-sheets/sheet-content");
const SheetContent = dynamic(() => loadSheets().then((m) => m.SheetContent), {
  loading: () => <PageSheetProgress />,
});

/** What a page tells the frame: where it is, its language state, and the lists to suggest from. */
export interface ReaderPage {
  place: Place;
  state: ReaderState;
  chapters: ChapterSummary[];
  appendices: AppendixSummary[];
  /** The address the page belongs to, set as it registers. */
  path?: string;
  /** The address a tab of it would keep, set as it registers. */
  href?: string;
}

export type Navigate = (href: string) => void;

const LOWER_MS = designTokens.motion.duration.settle.ms;

/** The tray's row for the page in the sheet when it is not kept yet. */
const HERE = "here";

const RegisterContext = createContext<(page: ReaderPage) => void>(() => {});

/** The address as the browser has it. */
const here = () => `${window.location.pathname}${window.location.search}`;

/** Past this many entries a browser stops counting them, so the count no longer says where one is. */
const HISTORY_COUNTED = 50;

/** Calls off a lowering's address change that has not happened yet. */
const callOff = (timer: { current: number | null }) => {
  if (timer.current === null) return;
  window.clearTimeout(timer.current);
  timer.current = null;
};

/**
 * The reader's frame for a work, held by the work's layout so it outlives every page. The work
 * (`lib/reader/work.ts`) says where its front page is, how its addresses read, which sheets it
 * raises and what its parts are called; the frame asks it rather than the Quran. The front page
 * is the base and never leaves; every other route (a sura, a verse, search, a set of passages, a
 * document) renders in one sheet over it. The sheet is open whenever the address is not the front
 * page, so a shared link opens straight into the sheet and the back button lowers it.
 *
 * Opening from the front page raises the sheet on the click, before the page has arrived, with the
 * spinner at its center; the page streams in behind it. Lowering waits for the sheet to go before
 * the address changes, so the page never vanishes mid-motion. Any link to the reader, in the base
 * or the sheet, is taken over the same way, with the languages on the page, so every way in stays
 * in the sheet. The dock sits above both and says where the sheet is.
 *
 * A work whose `presentation` is `page` sets that one sheet as a page pushed under the navbar
 * instead (`PageSheet`'s `presentation`): the same element and the same pages, with the bar as
 * the navbar's second row and a back control in place of the lower buttons. Back goes where the
 * reader came from when that is another page of the work, as the browser's own list of entries
 * says (`lib/history-entries.ts`), and otherwise to the front page, kept as a tab as a lowered
 * sheet is. A page taking another's place comes in from its side (`lib/reader/way.ts`), and a
 * page gone back to is found where it was left.
 */
export function ReaderShell({
  work: workId,
  base,
  bar: sectionBar,
  footer,
  openers,
  chapters,
  appendices,
  children,
}: {
  /** The work, by its id: a server layout cannot hand a client the descriptor's functions. */
  work: WorkId;
  base: ReactNode;
  /**
   * The section's own bar, the navbar's second row on the front page. Where the work's pages are
   * pushed as pages it stays above every one of them, so the way to the front page and the
   * reader's own places (History, Bookmarks) are always at hand; under sheets it is the front
   * page's and steps back with it.
   */
  bar?: ReactNode;
  /**
   * The site's footer, which the frame places: at the end of the front page, and again at the
   * end of a page pushed over it, which scrolls on its own with the front page hidden beneath.
   * The root layout leaves it to the frame on the work's routes (`SiteFooter`).
   */
  footer?: ReactNode;
  /** The questions the chat opens with, the ones the front page shows. */
  openers: string[];
  /**
   * The suras and the appendices as the front page names them, in English: what a page on its
   * way is named from, in the bar, until a page has handed the frame the lists in its language.
   */
  chapters: readonly ChapterSummary[];
  appendices: readonly AppendixSummary[];
  children: ReactNode;
}) {
  const work = WORKS[workId];
  // Fetched ahead in the first idle moment, so the first sheet raised rarely waits for its code.
  useEffect(() => {
    const ahead = () => void loadSheets();
    // Safari has no idle callback.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(ahead, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(ahead, 1500);
    return () => window.clearTimeout(id);
  }, []);
  const router = useRouter();
  const pathname = usePathname();
  const [page, setPage] = useState<ReaderPage | null>(null);
  const [pending, startTransition] = useTransition();
  // The path of a page raised from the front page, from the press until the address is its own.
  const [opening, setOpening] = useState<string | null>(null);
  const [lowering, setLowering] = useState(false);
  const [mounted, setMounted] = useState(false);
  // A verse's sheet or a root's, over the page, as the address names it.
  const search = useAddressSearch();
  const baseRef = useRef<HTMLDivElement>(null);
  // The pages kept aside in the dock's tray, and the one of them in the sheet now, if any.
  // Read once on the client; only the dock, which mounts after hydration, draws them.
  const [tabs, setTabs] = useState<ReaderTab[]>(() =>
    typeof window === "undefined" ? [] : loadTabs(work),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  // A tab being opened: the scroll to put back once its page has arrived.
  // Or a page gone back or forward to (`returned`), which a fresh visit to that page forgets.
  const restore = useRef<{ key: string; scroll: number; returned?: boolean } | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  // The address change a lowering waits on, until the sheet has gone.
  const lowerTimer = useRef<number | null>(null);
  // The front page's address while a sheet raised from it is on its way, then that sheet's entry:
  // the one entry known to stand directly over the front page's, so lowering can go back to it
  // (`lower`). Anything that could put another entry between them forgets it.
  const raising = useRef<string | null>(null);
  const raised = useRef<{ href: string; base: string; length: number } | null>(null);
  const atBase = pathname === work.base;
  // The first level as a page pushed under the navbar, rather than a sheet over the front page.
  const paged = work.presentation === "page";
  // Where Back goes when it is not the front page: the page the reader came from, by how many
  // entries back it is, with its name where this visit has seen it.
  const [cameFrom, setCameFrom] = useState<{ steps: number; label?: string } | null>(null);
  // The side the page in the sheet came in from, over the one before it.
  const [way, setWay] = useState<Way>("ahead");
  const arrived = useRef<{ route: ReaderRoute | null; index: number | null }>({
    route: null,
    index: null,
  });
  // What each page seen on this visit is called, and how far down it was left, by its tab key.
  const seen = useRef(new Map<string, { label?: string; scroll: number }>());
  const open = opening !== null || (!atBase && !lowering);
  // The sheet is up but its page has not arrived: raised from the front page and still loading, or
  // at a new address whose page is still streaming. The dock and the bar wait visibly meanwhile.
  const arriving = open && (opening !== null || page?.path !== pathname);

  const hereKey = !arriving && page?.href ? tabKey(page.href) : null;
  // The page in the sheet is a kept tab when it was opened from one, or is the same page as one.
  const currentId =
    open && hereKey ? (activeId ?? tabs.find((t) => t.key === hereKey)?.id ?? null) : null;

  // The sheets over the page, read from the address; none while the page is being lowered, and
  // none the work does not raise. They rise over the front page too: the chat opens there from
  // its tiles and from search elsewhere.
  const address = quranQuery(new URLSearchParams(search));
  const stack = lowering ? [] : (address.open ?? []).filter((o) => work.overlays.has(o.kind));
  const ask = lowering ? "" : (address.ask ?? "");
  const chatOpen = stack.some((o) => o.kind === "chat");

  const latest = useRef({
    atBase,
    state: page?.state ?? plainState,
    lowering,
    page,
    hereKey,
    currentId,
    tabs,
    chatOpen,
    cameFrom,
  });
  latest.current = {
    atBase,
    state: page?.state ?? plainState,
    lowering,
    page,
    hereKey,
    currentId,
    tabs,
    chatOpen,
    cameFrom,
  };

  useEffect(() => setMounted(true), []);

  useEffect(() => saveTabs(work, tabs), [work, tabs]);

  /** The front page in the same settings. */
  const front = useCallback(
    (state: Settings) => work.readerHref({ ...state, route: { kind: "index" } }),
    [work],
  );

  // The chat opening is a tab kept, so the tray holds it from its first message.
  useEffect(() => {
    if (!chatOpen) return;
    setTabs((all) =>
      all.some((t) => t.key === CHAT_KEY)
        ? all
        : keep(all, chatTab(withStack(front(latest.current.state), [{ kind: "chat" }]))),
    );
  }, [chatOpen, front]);

  useArrivalScroll();

  // The route decides once it arrives, and a verse opened over the last page goes with it. A
  // lowering still waiting to change the address (the back button pressed in the settle) is moot.
  useEffect(() => {
    callOff(lowerTimer);
    setOpening(null);
    setLowering(false);
    // Back at the front page, no tab is in the sheet.
    if (pathname === work.base) setActiveId(null);
    // A sheet raised from the front page has arrived: its entry is the newest, over the front
    // page's. Any other arrival is over something else.
    const from = raising.current;
    raising.current = null;
    raised.current =
      from !== null && pathname !== work.base && window.history.length < HISTORY_COUNTED
        ? { href: here(), base: from, length: window.history.length }
        : null;
  }, [pathname, work]);

  // The reader moving through history themselves leaves no entry known to be over the front page.
  // A page gone back or forward to is found where it was left, as a page of the browser's is.
  useEffect(() => {
    const forget = () => {
      raising.current = null;
      raised.current = null;
      if (!paged) return;
      // A sheet lowering over the page is a step through history too, and leaves the page be.
      const key = tabKey(here());
      if (key === latest.current.hereKey) return;
      const left = seen.current.get(key)?.scroll;
      restore.current = left ? { key, scroll: left, returned: true } : null;
    };
    window.addEventListener("popstate", forget);
    return () => window.removeEventListener("popstate", forget);
  }, [paged]);

  // A page arriving: which side it comes in from, over the page before it.
  useEffect(() => {
    const route = work.routeOf(pathname);
    const index = entryIndex();
    const last = arrived.current;
    setWay(
      wayOf(last.route, route, last.index !== null && index !== null ? index < last.index : null),
    );
    arrived.current = { route, index };
  }, [pathname, work]);

  // Where Back goes: the page the reader came from, when it is another page of the work. The
  // entries of this page in another state (a sheet raised over it, a verse landed on) are
  // stepped over, so Back always leaves the page. With no such entry it is the front page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the address is the trigger
  useEffect(() => {
    if (!paged || atBase) return setCameFrom(null);
    const key = tabKey(here());
    const before = previousPage(
      (url) => url.origin === window.location.origin && tabKey(url.pathname + url.search) === key,
    );
    const route =
      before && before.url.origin === window.location.origin && inWork(work, before.url.pathname)
        ? work.routeOf(before.url.pathname)
        : null;
    if (!before || !route || route.kind === "index") return setCameFrom(null);
    const label = seen.current.get(tabKey(before.url.pathname + before.url.search))?.label;
    setCameFrom({ steps: before.steps, ...(label ? { label } : {}) });
  }, [paged, atBase, pathname, search, work]);

  // The page in the sheet is remembered as it is read: its name, for a Back that returns to it,
  // and how far down the reader is.
  useEffect(() => {
    if (!paged || !hereKey || !page) return;
    const label = barOf(work, page.place).title;
    const entry = seen.current.get(hereKey) ?? { scroll: 0 };
    seen.current.set(hereKey, { ...entry, ...(label ? { label } : {}) });
    const body = sheetRef.current?.closest<HTMLElement>("[data-sheet-body]");
    if (!body) return;
    const note = () => {
      const kept = seen.current.get(hereKey);
      if (kept) kept.scroll = body.scrollTop;
    };
    body.addEventListener("scroll", note, { passive: true });
    return () => body.removeEventListener("scroll", note);
  }, [paged, hereKey, page, work]);

  useEffect(() => () => callOff(lowerTimer), []);

  // A tab opened puts its scroll back once its page has arrived.
  useEffect(() => {
    const r = restore.current;
    if (!r || arriving || hereKey !== r.key) return;
    restore.current = null;
    const body = sheetRef.current?.closest<HTMLElement>("[data-sheet-body]");
    requestAnimationFrame(() => {
      if (body) body.scrollTop = r.scroll;
    });
  }, [arriving, hereKey]);

  // A navigation that ended without leaving the front page lowers the sheet it raised.
  useEffect(() => {
    if (!pending && atBase) {
      setOpening(null);
      raising.current = null;
    }
  }, [pending, atBase]);

  // The base recedes around the middle of what is on screen.
  useLayoutEffect(() => {
    if (open)
      baseRef.current?.style.setProperty(
        "--recede-y",
        `${window.scrollY + window.innerHeight / 2}px`,
      );
  }, [open]);

  const push = useCallback(
    (href: string) => startTransition(() => router.push(href, { scroll: false })),
    [router],
  );

  /**
   * The sheet lowers, and the address follows once it has gone, to the front page or `to`. Where
   * the sheet was raised from that very address and its entry is still the newest, the address
   * goes back to it, as the back button would, so Back from the front page does not raise the
   * sheet again. On a direct arrival, or once anything else has been opened since, there is no
   * such entry to go back to and the front page is pushed.
   */
  const lower = useCallback(
    (to?: string) => {
      // Lowered and on the way already; a second lowering in the settle only changes where to.
      if (latest.current.lowering && lowerTimer.current === null) return;
      callOff(lowerTimer);
      setOpening(null);
      setLowering(true);
      // Nothing is in the sheet once it lowers, so a page chosen in the settle is not taken for
      // the tab just kept there and written over it.
      setActiveId(null);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      lowerTimer.current = window.setTimeout(
        () => {
          lowerTimer.current = null;
          const target = to ?? front(latest.current.state);
          const over = raised.current;
          // Set as a page, the browser's own list says whether the page was come to from that
          // address, however the reader has moved since, and how far back it is.
          const key = tabKey(here());
          const before = paged
            ? previousPage(
                (url) =>
                  url.origin === window.location.origin &&
                  tabKey(url.pathname + url.search) === key,
              )
            : null;
          if (before && `${before.url.pathname}${before.url.search}` === target)
            window.history.go(-before.steps);
          else if (
            over &&
            over.base === target &&
            over.href === here() &&
            over.length === window.history.length
          )
            window.history.back();
          else push(target);
        },
        reduce ? 0 : LOWER_MS,
      );
    },
    [push, front, paged],
  );

  /** The page in the sheet as a tab: where it is and how far down, under its own id if it has one. */
  const snapshot = useCallback((): ReaderTab | null => {
    const { page, hereKey, currentId, atBase } = latest.current;
    if (atBase || !page?.href || !hereKey) return null;
    const body = sheetRef.current?.closest<HTMLElement>("[data-sheet-body]");
    return {
      id: currentId ?? tabId(),
      key: hereKey,
      // The address now, sheets and all, so the tab opens as it was left.
      href: tabHref(new URL(window.location.href)),
      place: page.place,
      scroll: body?.scrollTop ?? 0,
    };
  }, []);

  /** The chevron, Escape, the scrim, or a pull: the sheet lowers and its page is kept as a tab. */
  const minimize = useCallback(() => {
    const tab = snapshot();
    if (tab) setTabs((all) => keep(all, tab));
    lower();
  }, [snapshot, lower]);

  /**
   * The bar's Back, where the sheet is set as a page: to the page the reader came from, back
   * over the entries between as the browser's own button would go, or else to the front page,
   * the page left kept as a tab.
   */
  const back = useCallback(() => {
    const from = latest.current.cameFrom;
    if (from) window.history.go(-from.steps);
    else minimize();
  }, [minimize]);

  /**
   * A link to the front page in the bar kept above a page: the page leaves as its own Back
   * leaves it, kept as a tab, and over the front page's own entry where there is one.
   */
  const home = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = (e.target as Element).closest("a");
      if (!a?.href || latest.current.atBase) return;
      const url = new URL(a.href);
      if (url.origin !== window.location.origin || url.pathname !== work.base) return;
      e.preventDefault();
      minimize();
    },
    [minimize, work],
  );

  const go = useCallback<Navigate>(
    (href) => {
      const url = new URL(href, window.location.origin);
      if (url.pathname === work.base) {
        if (latest.current.atBase) push(href);
        else lower(href);
        return;
      }
      // A page chosen while the sheet is still lowering (a tile tapped in the settle) raises the
      // sheet again for it, and the lowering's own address change never comes.
      if (lowerTimer.current !== null) {
        callOff(lowerTimer);
        setLowering(false);
      }
      // A page followed to afresh starts at its top, wherever it was left when last gone back to.
      if (restore.current?.returned) restore.current = null;
      // Raised from the front page with nothing lowering: the entry this makes stands over it.
      raising.current = latest.current.atBase ? here() : null;
      raised.current = null;
      if (latest.current.atBase) setOpening(url.pathname);
      push(href);
    },
    [push, lower, work],
  );

  /** A tab from the tray: the page in the sheet is kept first, then the tab's page opens. */
  const openTab = useCallback(
    (id: string) => {
      const { tabs, hereKey, currentId } = latest.current;
      const tab = tabs.find((t) => t.id === id);
      if (!tab) return;
      // The chat rises over whatever is in the sheet, a sheet raised over it included; the page
      // beneath is not left.
      if (tab.key === CHAT_KEY) {
        if (currentStack().at(-1)?.kind !== "chat") openOverlay({ kind: "chat" });
        return;
      }
      // The tab in the sheet is already open, wherever its links have taken it since.
      if (id === currentId) return;
      setActiveId(id);
      if (tab.key === hereKey) {
        // The page just minimized, chosen again while the sheet lowers: the sheet rises for it,
        // and the lowering's address change never comes.
        if (lowerTimer.current !== null) {
          callOff(lowerTimer);
          setLowering(false);
        }
        return;
      }
      const here = snapshot();
      if (here) setTabs((all) => keep(all, here));
      restore.current = { key: tab.key, scroll: tab.scroll };
      go(tab.href);
    },
    [snapshot, go],
  );

  /** A tab let go. The page in the sheet, kept or not, lowers without being kept. */
  const closeTab = useCallback(
    (id: string) => {
      const { tabs, currentId, chatOpen } = latest.current;
      setTabs((all) => all.filter((t) => t.id !== id));
      if (tabs.find((t) => t.id === id)?.key === CHAT_KEY) {
        if (chatOpen) dropOverlays("chat");
        return;
      }
      if (id === HERE || id === currentId) {
        setActiveId(null);
        lower();
      }
    },
    [lower],
  );

  /** The chat's X, Escape, the scrim or a pull: its tab goes and the chat lowers. */
  const closeChat = useCallback(() => {
    setTabs((all) => all.filter((t) => t.key !== CHAT_KEY));
    dropOverlays("chat");
    releaseUnaskedSubject();
  }, []);

  /**
   * Every tab let go at once. The sheet up lowers without being kept, and every sheet over the
   * page goes with it, the chat among them.
   */
  const clearTabs = useCallback(() => {
    setTabs([]);
    setActiveId(null);
    if (latest.current.atBase) dropOverlays();
    else lower();
  }, [lower]);

  /** Another page from a sheet over this one: this page is kept as a tab, and the other opens. */
  const newTab = useCallback(
    (href: string) => {
      const here = snapshot();
      if (here) setTabs((all) => keep(all, here));
      setActiveId(null);
      go(href);
    },
    [snapshot, go],
  );

  const stateRef = useRef<ReaderState>(plainState);
  stateRef.current = page?.state ?? plainState;
  const follow = useReaderLinks(work, stateRef, go, newTab);

  /**
   * Bookmarks, from the bars and as a bookmark kept opens it: a sheet raised over whatever is
   * open (the front page, the page in the sheet, a verse's sheet), closing back to it. On the
   * Bookmarks page itself, the sheets over it lower to the list.
   */
  const openBookmarks = useCallback(() => {
    if (window.location.pathname === new URL(site.bookmarks, window.location.origin).pathname)
      return dropOverlays();
    openOverlay({ kind: "bookmarks" });
  }, []);
  useBookmarksOpener(openBookmarks);

  /** History, from the bars, as Bookmarks rises: over what is open; on its own page, the list. */
  const openHistory = useCallback(() => {
    if (window.location.pathname === new URL(site.history, window.location.origin).pathname)
      return dropOverlays();
    openOverlay({ kind: "history" });
  }, []);
  useHistoryOpener(openHistory);

  /**
   * "Read in Sura 2" from a verse's sheet: the page beneath when it is that sura, lowering the
   * sheets; otherwise the sura rises as a sheet of its own over the verse's.
   */
  const readFrom = useCallback(
    (chapter: number, verse: number) => {
      const href = work.verseHref(latest.current.state, chapter, verse);
      const url = new URL(href, window.location.origin);
      if (url.pathname === window.location.pathname) go(href);
      else openOverlay({ kind: "sura", chapter, verse });
    },
    [go, work],
  );

  const title = titleOf(work, page?.place);
  // A page on its way is named from its address, as it will be named once it is in, with the
  // room its second row takes kept: the bar opens as it will stand, and the page's controls come
  // into it. The names are the last page's lists', in the reader's language, else the front page's.
  const ahead = arriving
    ? barAheadOf(work, work.routeOf(opening ?? pathname), {
        chapters: page?.chapters ?? chapters,
        appendices: page?.appendices ?? appendices,
      })
    : null;
  const bar = ahead ?? barOf(work, page?.place);
  // A new search or set of passages is a new page at the same address, so it starts at its top
  // too, as does another page of a page's own (a topic's statements, `?page=2`). Elsewhere the
  // path alone decides: a sura read in another language keeps its place.
  const kind = page?.place.kind;
  const leaf = new URLSearchParams(search).get("page");
  // The Daily reading names the day chosen in its address without leaving the page, so its days
  // are one page here, and choosing one keeps the sheet where it is.
  const daily = work.routeOf(pathname)?.kind === "daily";
  const sheetKey =
    kind === "search" || kind === "passages"
      ? `${pathname} ${JSON.stringify(page?.place)}`
      : leaf
        ? `${pathname} ${leaf}`
        : daily
          ? work.readerHref({ ...plainState, route: { kind: "daily" } })
          : pathname;

  // The tray: what is on top first (the chat while it is up, else the page in the sheet, kept or
  // not), then the rest by when they were last kept. The page in the sheet is drawn from the page
  // itself: a tab whose links were followed is that tab at its new page, as a browser tab is, and
  // is kept so when the sheet lowers. Beneath the chat it is still named by where it is now.
  const chat = tabs.find((t) => t.key === CHAT_KEY);
  const topId = chatOpen && chat ? chat.id : currentId;
  const rows: TrayRow[] = tabs
    .filter((t) => t.id !== topId)
    .map((t) => ({
      id: t.id,
      place: t.id === currentId && page ? page.place : t.place,
      selected: false,
    }));
  if (chatOpen && chat) rows.unshift({ id: chat.id, place: chat.place, selected: true });
  else if (open && hereKey && page)
    rows.unshift({ id: currentId ?? HERE, place: page.place, selected: true });

  const register = useCallback(
    (p: ReaderPage) => setPage({ ...p, href: tabHref(new URL(window.location.href)) }),
    [],
  );

  const stackKey = JSON.stringify(stack);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key is the stack's identity
  const overlayValue = useMemo(
    () => ({ stack, open: openOverlay, close: closeOverlay, newTab }),
    [stackKey, newTab],
  );
  const noteState = page?.state ?? plainState;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the address is the settings' identity
  const noteLinks = useMemo(() => work.noteLinks(noteState), [work, work.readerHref(noteState)]);

  return (
    <DockHost>
      <RegisterContext.Provider value={register}>
        <OverlayContext.Provider value={overlayValue}>
          <NoteLinksContext.Provider value={noteLinks}>
            {/* Above every page pushed under it, the bar is the frame's own and stays put. */}
            {paged && sectionBar ? (
              <SectionInside.Provider value={!atBase}>
                <div className="contents" onClickCapture={home}>
                  {sectionBar}
                </div>
              </SectionInside.Provider>
            ) : null}
            <div
              ref={baseRef}
              className="reader-base flex flex-1 flex-col"
              // Under a sheet the base steps back; under a page pushed over it, it is gone.
              data-receded={(open && !paged) || (!open && stack.length > 0)}
              data-covered={open && paged}
              inert={open || stack.length > 0}
              onClickCapture={(e) => follow(e, "base")}
            >
              {/* The front page is drawn once in English; its titles and its languages button
                  follow the reader's language. */}
              {paged ? null : sectionBar}
              <ShownState.Provider value={page?.state ?? null}>
                <ShownChapters.Provider value={page?.chapters ?? null}>
                  {base}
                </ShownChapters.Provider>
              </ShownState.Provider>
              {/* The front page's own, which stays under a page pushed over it: taken away, the
                  window would grow shorter and the front page lose the place it was left at. */}
              {footer}
            </div>
            <SheetMenuProvider>
              <PageSheet
                open={open}
                onClose={minimize}
                closeLabel="Minimize"
                onDismiss={() => closeTab(currentId ?? HERE)}
                presentation={work.presentation}
                under={sectionBar ? "bars" : "bar"}
                // There while the page comes and goes too, so the bar's name never shifts under it.
                back={
                  paged ? { label: cameFrom ? cameFrom.label : work.name, onBack: back } : undefined
                }
                turn={paged ? way : undefined}
                settled={!arriving}
                // The page's own while it is one, and while it leaves, so it never ends bare.
                foot={paged && (open || !atBase) ? footer : undefined}
                label={title}
                title={bar.title}
                caption={bar.caption}
                rowAhead={ahead?.row}
                receded={stack.length > 0}
                busy={pending && open}
                pageKey={sheetKey}
                // History's own menu is the bar's ellipsis, as the app's; the front page has none.
                actions={atBase || pathname === site.history ? null : <SheetMenu title={title} />}
              >
                {/* Choosing verses is the sheet's own, and a new page in it starts again. */}
                <VerseSelection page={sheetKey}>
                  <div ref={sheetRef} onClickCapture={(e) => follow(e, 0)}>
                    {children}
                  </div>
                </VerseSelection>
              </PageSheet>
            </SheetMenuProvider>
            {Array.from({ length: MAX_SHEETS }, (_, i) => {
              const o = stack[i];
              const bar = o ? sheetBarOf(work, o, page ?? {}) : null;
              // The sheet this one rose over, the page's own or the stacked one beneath, named on
              // its back button; a sheet raised over the front page has none to go back to.
              const below = i > 0 ? stack[i - 1] : undefined;
              const beneath = below
                ? (sheetBarOf(work, below, page ?? {}).title ?? null)
                : // A page pushed under the navbar is not a sheet to go back to: the sheet over it
                  // closes to it, as one over the front page does.
                  open && !paged
                  ? title
                  : null;
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: a sheet's level is its identity
                <SheetMenuProvider key={i}>
                  <PageSheet
                    level={i + 1}
                    open={Boolean(o)}
                    receded={i < stack.length - 1}
                    depth={i + (open && !paged ? 1 : 0)}
                    // The chat closes as the app's does, its tab let go with it: no minimizing.
                    onClose={o?.kind === "chat" ? closeChat : closeOverlay}
                    back={
                      o && beneath && o.kind !== "chat"
                        ? { label: beneath, onBack: closeOverlay }
                        : undefined
                    }
                    closeGlyph="x"
                    closeLabel="Close"
                    label={bar?.title ?? "Sheet"}
                    title={bar?.title}
                    caption={bar?.caption}
                    icon={o?.kind === "chat" ? <SparkleGlyph /> : undefined}
                    // The chat's Expand opens its own page, the same conversation.
                    onExpand={o?.kind === "chat" ? () => router.push(site.chat) : undefined}
                    pageKey={o ? JSON.stringify(o) : undefined}
                    // The chat shares from its own menu, and Bookmarks and History are the reader's own.
                    actions={
                      o && o.kind !== "chat" && o.kind !== "bookmarks" && o.kind !== "history" ? (
                        <SheetMenu title={bar?.title ?? ""} />
                      ) : null
                    }
                  >
                    <VerseSelection page={o ? JSON.stringify(o) : ""}>
                      <div onClickCapture={(e) => follow(e, i + 1)}>
                        {o ? (
                          <SheetContent
                            overlay={o}
                            state={page?.state ?? plainState}
                            ask={ask}
                            openers={openers}
                            onRead={readFrom}
                            chapters={page?.chapters}
                            appendices={page?.appendices}
                          />
                        ) : null}
                      </div>
                    </VerseSelection>
                  </PageSheet>
                </SheetMenuProvider>
              );
            })}
            {mounted && page
              ? createPortal(
                  <ReaderDock
                    work={work}
                    page={page}
                    navigate={go}
                    pending={pending}
                    arriving={arriving}
                    tabs={rows}
                    onOpenTab={openTab}
                    onCloseTab={closeTab}
                    onNewTab={minimize}
                    onClearTabs={clearTabs}
                  />,
                  document.body,
                )
              : null}
          </NoteLinksContext.Provider>
        </OverlayContext.Provider>
      </RegisterContext.Provider>
    </DockHost>
  );
}

/**
 * A page's registration with the frame. Renders nothing. The last page registered stays until the
 * next arrives, so the dock never blanks between pages.
 */
export function ReaderPlace(page: ReaderPage) {
  const register = useContext(RegisterContext);
  const path = usePathname();
  const key = `${JSON.stringify(page.place)}|${JSON.stringify(page.state)}|${path}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key captures everything the dock reads from the page
  useEffect(() => register({ ...page, path }), [key, register]);
  return null;
}
