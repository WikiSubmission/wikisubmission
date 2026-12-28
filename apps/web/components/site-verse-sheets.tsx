"use client";

import { NoteLinksContext, PageSheet, PageSheetProgress } from "@ws/reader";
import { site } from "@ws/site";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { overlayPageHref, readerHref, readerStateFrom, withSettings } from "../lib/reader/href";
import { useReaderLinks } from "../lib/reader/links";
import {
  closeOverlay,
  OverlayContext,
  openOverlay,
  showSheets,
  useAddressSearch,
} from "../lib/reader/overlay";
import { MAX_SHEETS, quranQuery } from "../lib/reader/params";
import { sheetBarOf } from "../lib/reader/places";
import { provideSettings, type SettingsOpening } from "../lib/reader/settings";
import { resultSheetHref, verseSheetHref } from "../lib/reader/verse-link";
import { inWork, quranWork } from "../lib/reader/work";
import { claimSearch } from "../lib/search/open";
import { useBookmarksOpener } from "./bookmarks/bookmarks";
import { useHistoryOpener } from "./history/history";
import { holdShownPlace } from "./reader/hold-place";
import { SettingsSheet } from "./reader/settings-sheet";

// Loaded when a sheet first rises, so a page that cites nothing never carries the sheets.
const SheetContent = dynamic(
  () => import("./reader-sheets/sheet-content").then((m) => m.SheetContent),
  { loading: () => <PageSheetProgress /> },
);

const openBookmarksSheet = () => openOverlay({ kind: "bookmarks" });
const openHistorySheet = () => openOverlay({ kind: "history" });

/**
 * Citations across the site use the reader's sheets without replacing the page beneath, drawn
 * and named as the reader draws and names them, and Bookmarks rise over any page the same way. They close on an x, the chat's included: outside
 * the reader there is no tray to keep a sheet in, so the reader's chevron, which keeps the chat
 * as a tab, would promise what does not happen. A sheet reads its languages from the address, and
 * here they are applied to it and their lists opened, as the reader's dock does in the reader.
 */
export function SiteVerseSheets({
  bar,
  children,
  dock,
}: {
  /**
   * The navbar and the notices above it, kept live over the sheets as the reader's frame keeps
   * its own: set inside the page the sheets make inert, the navbar took no click while a sheet
   * was up, and a press on it fell through to the scrim and only lowered the sheet.
   */
  bar?: ReactNode;
  children: ReactNode;
  /**
   * The site's dock, kept out of the page the sheets make inert: while the chat is up it is the
   * chat's composer, above the sheets.
   */
  dock?: ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const search = useAddressSearch();
  const reader = inWork(quranWork, path);
  const query = quranQuery(new URLSearchParams(search));
  const stack = reader ? [] : (query.open ?? []).filter((o) => quranWork.overlays.has(o.kind));
  const state = readerStateFrom(query);
  const stateRef = useRef(state);
  stateRef.current = state;
  const navigate = (href: string) => router.push(href);
  const follow = useReaderLinks(quranWork, stateRef, navigate, navigate);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the address is the settings' identity
  const noteLinks = useMemo(() => quranWork.noteLinks(state), [search]);
  const covered = stack.length > 0;
  // Bookmarks rise over the page here as they do in the reader; there the reader's frame opens them.
  useBookmarksOpener(reader ? null : openBookmarksSheet);
  useHistoryOpener(reader ? null : openHistorySheet);

  // The languages a sheet offers, applied to this page's address so the sheets stay as they are.
  // In the reader its dock holds them.
  const [settings, setSettings] = useState<SettingsOpening | null>(null);
  const apply = (href: string) => router.push(href, { scroll: false });
  // biome-ignore lint/correctness/useExhaustiveDependencies: the router is stable; the state is read through its ref
  useEffect(
    () =>
      reader
        ? undefined
        : provideSettings({
            open: setSettings,
            apply: (next) => {
              if (readerHref(next) === readerHref(stateRef.current)) return;
              holdShownPlace();
              apply(withSettings(`${window.location.pathname}${window.location.search}`, next));
            },
          }),
    [reader],
  );

  // While a sheet is up, search waits for it, as it does for a dialog, but for the sheets the
  // site's dock serves: the chat, as its composer, and a passage read (a sura, a verse, an
  // appendix, a root), which it rests naming and searches the Quran from, so the keys still open it.
  const waits =
    covered && !["chat", "sura", "verse", "document", "root"].includes(stack.at(-1)?.kind ?? "");
  useEffect(() => (waits ? claimSearch(() => {}) : undefined), [waits]);

  const citation = (event: MouseEvent<HTMLDivElement>) => {
    if (
      reader ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = (event.target as Element).closest("a");
    if (!link?.href || link.hasAttribute("download") || (link.target && link.target !== "_self"))
      return;
    // A search result opens in context, as the reader opens one: a verse in its sura, a document
    // at the block found. Any other citation of a verse opens the verse's own sheet.
    const opens = link.closest("[data-in-context]") ? resultSheetHref : verseSheetHref;
    const href = opens(quranWork, new URL(link.href), new URL(window.location.href));
    if (!href) return;
    event.preventDefault();
    showSheets(href);
  };

  return (
    <OverlayContext.Provider
      value={{ stack, open: openOverlay, close: closeOverlay, newTab: navigate }}
    >
      {bar}
      <div className="flex flex-1 flex-col" onClickCapture={citation} inert={covered}>
        {children}
      </div>
      {!reader ? (
        <NoteLinksContext.Provider value={noteLinks}>
          {Array.from({ length: MAX_SHEETS }, (_, i) => {
            const overlay = stack[i];
            const bar = overlay ? sheetBarOf(quranWork, overlay) : null;
            // A sheet over another names it on its back button.
            const below = i > 0 ? stack[i - 1] : undefined;
            const beneath = below ? sheetBarOf(quranWork, below).title : undefined;
            return (
              <PageSheet
                // biome-ignore lint/suspicious/noArrayIndexKey: a sheet's level is its identity
                key={i}
                level={i}
                open={Boolean(overlay)}
                receded={i < stack.length - 1}
                depth={i}
                back={
                  overlay && beneath && overlay.kind !== "chat"
                    ? { label: beneath, onBack: closeOverlay }
                    : undefined
                }
                label={bar?.title ?? "Sheet"}
                title={bar?.title}
                closeGlyph="x"
                onClose={closeOverlay}
                // The chat's Expand opens its own page, the same conversation.
                onExpand={overlay?.kind === "chat" ? () => router.push(site.chat) : undefined}
                pageHref={overlay ? overlayPageHref(state, overlay) : undefined}
                pageKey={overlay ? JSON.stringify(overlay) : undefined}
              >
                <div onClickCapture={(event) => follow(event, i + 1)}>
                  {overlay ? (
                    <SheetContent overlay={overlay} state={state} ask={query.ask ?? ""} />
                  ) : null}
                </div>
              </PageSheet>
            );
          })}
        </NoteLinksContext.Provider>
      ) : null}
      {reader ? null : (
        <SettingsSheet
          state={state}
          place={{ kind: "chat" }}
          open={settings !== null}
          start={settings?.screen ?? "settings"}
          mode={settings?.mode}
          onClose={() => setSettings(null)}
          onApply={apply}
        />
      )}
      {dock}
    </OverlayContext.Provider>
  );
}
