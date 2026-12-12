"use client";

import { hasVerse } from "@ws/quran";
import { type MouseEvent, type RefObject, useCallback } from "react";
import { openComposer, startNewChat } from "./composer.ts";
import { noteFind } from "./find.ts";
import type { ReaderState } from "./href.ts";
import { openOverlay, showSheets } from "./overlay.ts";
import { type Overlay, quranQuery, samePage } from "./params.ts";
import { inWork, type Work } from "./work.ts";

/**
 * A reader link carries the languages on the page, unless it names its own. The mode is not
 * carried: a bare address opens in the mode the reader last chose (MODE_COOKIE), so a link names
 * no mode, and carrying the page's would pin every page it opens to it.
 */
const withLanguage = (work: Work, url: URL, state: ReaderState) => {
  const own = new URL(
    work.readerHref({ ...state, mode: undefined, route: { kind: "index" } }),
    url.origin,
  ).searchParams;
  for (const [key, value] of own) if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  return `${url.pathname}${url.search}${url.hash}`;
};

/** What a link says of itself, beyond its address. */
export interface LinkMarks {
  /** Steps the top sheet to a neighbor (`data-sheet-step`): the next verse, in place. */
  step: boolean;
  /**
   * Read in context (`data-in-context`, search results and passages): a sura's sheet rather than
   * a verse's.
   */
  inContext: boolean;
  /** A footnote's reference (`data-reference`). */
  reference: boolean;
}

/** What following a link does in the reader; null leaves it to the browser. */
type LinkAction =
  | { kind: "sheets"; href: string; replace: boolean }
  | { kind: "raise"; overlay: Overlay }
  | { kind: "tab"; href: string }
  | { kind: "go"; href: string }
  | null;

/**
 * Every link in a work's reader, by one rule, wherever it is (`level` is the sheet it is in; the
 * front page is "base"):
 * 1. On the front page, a link opens its page in the sheet.
 * 2. A link that only changes the sheets over the page shows them (a verse's card, a word).
 * 3. A link that names the sheet it opens (`open`, as a verse's About in a result's menu) raises
 *    that sheet over what is open, in context too, where the sura's would rise otherwise.
 *    A link to a verse of another sura raises that verse's sheet over what is open, unless it
 *    is marked to read in context (`data-in-context`, search results and passages), which raises
 *    the sura's sheet at the verse instead; a sura there raises its sheet at the top. A verse
 *    past the sura's end counts as a link to the sura. From a sheet over the page (the chat
 *    citing a verse, a document's note), a verse of the page's own sura raises its sheet too,
 *    rather than leaving the sheets for the page beneath; so does a footnote's reference
 *    (`data-reference`) from the page itself.
 * 4. From a sheet over the page, a link to the introduction or an appendix raises that
 *    document's sheet over what is open, as a verse does; so does a footnote's reference to one
 *    wherever it is, the page itself included, and a search result (`data-in-context`), which
 *    lands the sheet on the block it found.
 * 5. From a sheet over the page, another page opens as a new tab and the page is kept.
 * 6. On the page itself, a link replaces it, as a link in a browser tab does.
 * A sheet the work does not raise (`work.overlays`) is never raised: the link opens its page.
 */
export function linkAction(
  work: Work,
  url: URL,
  here: URL,
  level: number | "base",
  state: ReaderState,
  marks: LinkMarks,
): LinkAction {
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname && url.search === here.search && url.hash) return null;
  if (samePage(url, here) && url.searchParams.has("open"))
    return { kind: "sheets", href: `${url.pathname}${url.search}${url.hash}`, replace: marks.step };
  if (!inWork(work, url.pathname)) return null;
  const target = withLanguage(work, url, state);
  const to = new URL(target, url.origin);
  if (samePage(to, here) && to.searchParams.has("open"))
    return { kind: "sheets", href: `${to.pathname}${to.search}`, replace: marks.step };
  if (level === "base") return { kind: "go", href: target };
  // The marks are read as the page reads them, so a link lands where the page would.
  const { verse: landing, block, open } = quranQuery(url.searchParams);
  const route = work.routeOf(url.pathname);
  const raise = (overlay: Overlay): LinkAction =>
    work.overlays.has(overlay.kind) ? { kind: "raise", overlay } : null;
  const named = open?.at(-1);
  const own = named ? raise(named) : null;
  if (own) return own;
  if (route?.kind === "chapter") {
    const { chapter } = route;
    // A sheet's address never names a verse the sura lacks, so such a link is one to the sura.
    const verse = landing && hasVerse(chapter, landing) ? landing : undefined;
    const elsewhere = url.pathname !== here.pathname;
    const sheet =
      marks.inContext && elsewhere
        ? raise(verse ? { kind: "sura", chapter, verse } : { kind: "sura", chapter })
        : verse && !marks.inContext && (elsewhere || level > 0 || marks.reference)
          ? raise({ kind: "verse", chapter, verse })
          : null;
    if (sheet) return sheet;
  }
  const document =
    route?.kind === "introduction" ? 0 : route?.kind === "appendix" ? route.appendix : null;
  const sheet =
    document !== null && (level > 0 || marks.inContext || marks.reference)
      ? raise(
          block === undefined
            ? { kind: "document", number: document }
            : { kind: "document", number: document, block },
        )
      : null;
  if (sheet) return sheet;
  if (level > 0) return { kind: "tab", href: target };
  return { kind: "go", href: target };
}

/** The rule as a click handler, for the base, the page's sheet, and every sheet over it. */
export function useReaderLinks(
  work: Work,
  state: RefObject<ReaderState>,
  go: (href: string) => void,
  newTab: (href: string) => void,
) {
  return useCallback(
    (e: MouseEvent<HTMLElement>, level: number | "base") => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = (e.target as Element).closest("a");
      if (!a?.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      // A link the page draws elsewhere through a portal (the deck over the Daily reading)
      // stands over every sheet, so a sheet it raised would rise unseen beneath it: the
      // browser follows it as any link. A verse's floating actions are drawn elsewhere too
      // (`FloatingBar`), but they are the page's own and lower as a sheet rises, so their links
      // are the page's: followed by the router instead, the page would start again at its top.
      if (!e.currentTarget.contains(a) && !a.closest(".verse-float")) return;
      const action = linkAction(
        work,
        new URL(a.href),
        new URL(window.location.href),
        level,
        state.current,
        {
          step: a.dataset.sheetStep === "true",
          inContext: Boolean(a.closest("[data-in-context]")),
          reference: a.hasAttribute("data-reference"),
        },
      );
      if (!action) return;
      e.preventDefault();
      // A link that asks for a new chat starts one, unless the open one is still answering (a
      // saved one stays in History); one that asks for the chat's composer opens it in the dock
      // in the same tap.
      if (a.hasAttribute("data-new-chat")) startNewChat();
      if (a.hasAttribute("data-compose")) openComposer();
      // One that asks for the sheet's search has its field take the caret as the sheet arrives;
      // any other forgets a find asked for before.
      noteFind(a.hasAttribute("data-find"));
      switch (action.kind) {
        case "sheets":
          return showSheets(action.href, action.replace);
        case "raise":
          return openOverlay(action.overlay);
        case "tab":
          return newTab(action.href);
        case "go":
          return go(action.href);
      }
    },
    [work, state, go, newTab],
  );
}
