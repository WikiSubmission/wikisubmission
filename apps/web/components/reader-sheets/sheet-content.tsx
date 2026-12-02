"use client";

import { Shell } from "@ws/ui";
import type { ReactElement } from "react";
import type { AppendixSummary, ChapterSummary, ReaderState } from "../../lib/reader/href";
import { dropAsk, openOverlay } from "../../lib/reader/overlay";
import type { Overlay } from "../../lib/reader/params";
import { BookmarkList } from "../bookmarks/bookmark-list";
import { HistoryList } from "../history/history-list";
import { ChatView } from "./chat-view";
import { DocumentStudy } from "./document-study";
import { RootStudy } from "./root-study";
import { SuraStudy } from "./sura-study";
import { VerseStudy } from "./verse-study";

/** "Read in Sura 2" away from the reader's frame: the sura rises as a sheet of its own. */
const suraSheet = (chapter: number, verse: number) => openOverlay({ kind: "sura", chapter, verse });

/**
 * What a sheet over the page shows, by its kind: the one registry the reader's frame and the
 * site's citations both draw from, as `sheetBarOf` is the one that names them. Typed as an
 * element, so a kind left out is a type error, not a blank.
 */
export function SheetContent({
  overlay,
  state,
  ask,
  openers,
  onRead = suraSheet,
  chapters,
  appendices,
}: {
  overlay: Overlay;
  state: ReaderState;
  /** The chat's first message, from the address. */
  ask: string;
  /** The questions the chat opens with: the reader's front page has them; elsewhere the standing set. */
  openers?: string[] | undefined;
  /** "Read in Sura 2" on a verse's sheet. The frame lowers to the page when it is that sura. */
  onRead?: ((chapter: number, verse: number) => void) | undefined;
  /** The page's sura and appendix lists, which Bookmarks names its rows from; else it reads them. */
  chapters?: readonly ChapterSummary[] | undefined;
  appendices?: readonly AppendixSummary[] | undefined;
}): ReactElement {
  switch (overlay.kind) {
    case "verse":
      return <VerseStudy verse={overlay} state={state} onRead={onRead} />;
    case "root":
      return <RootStudy study={overlay} state={state} />;
    case "sura":
      return <SuraStudy chapter={overlay.chapter} verse={overlay.verse} state={state} />;
    case "document":
      return <DocumentStudy number={overlay.number} block={overlay.block} />;
    case "chat":
      return (
        <div dir="ltr">
          <Shell width="narrow">
            <ChatView first={ask} openers={openers} state={state} onStarted={dropAsk} />
          </Shell>
        </div>
      );
    case "bookmarks":
      // As the Bookmarks page sets it, in the sheet's own column.
      return (
        <Shell width="narrow" className="pb-lg">
          <BookmarkList state={state} chapters={chapters} appendices={appendices} />
        </Shell>
      );
    case "history":
      // As the History page sets it, in the sheet's own column.
      return (
        <Shell width="narrow" className="pb-lg">
          <HistoryList state={state} chapters={chapters} appendices={appendices} />
        </Shell>
      );
  }
}
