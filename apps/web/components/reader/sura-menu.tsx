"use client";

import { type Edition, editionLabel } from "@ws/quran";
import { BookGlyph, BookmarkGlyph, SparkleGlyph } from "@ws/ui";
import { BOOKMARK_ADD, BOOKMARK_REMOVE } from "../../content/bookmarks";
import { beginSuraChat } from "../../lib/ai/chat-session";
import { bookHref } from "../../lib/reader/edition";
import { openOverlay } from "../../lib/reader/overlay";
import { useBookmarks } from "../bookmarks/bookmarks";
import { useSheetMenu } from "./sheet-menu";
import { useSelectItem } from "./verse-selection";

/**
 * What a sura puts in its sheet's menu: Bookmark (kept or not, which the row says); Ask, which
 * raises the chat about the sura, its questions in place of the day's and its first question sent
 * naming it (`beginSuraChat`); Book, the whole Quran as a PDF in the edition that matches what the
 * reader shows, which the row names, opened beside the reader as a document's PDF is; and Select
 * verses, to copy, share, read as text or ask about several at once (`VerseSelection`), on the
 * sura's page in every mode, as the app selects in Reading too.
 * The sura's page and the sura raised as a sheet both carry it. Draws nothing itself; the sheet's
 * menu shows what is registered here (`useSheetMenu`).
 */
export function SuraMenu({
  chapter,
  title,
  book,
  selectable = true,
}: {
  chapter: number;
  title: string;
  /** The edition the reader's translation and its Arabic name (`bookEdition`). */
  book: Edition;
  /** Whether Select verses is offered; a sheet in Reading offers none. */
  selectable?: boolean;
}) {
  const bookmarks = useBookmarks();

  const target = { kind: "chapter", ref: String(chapter) } as const;
  const kept = bookmarks?.has(target) ?? false;
  useSheetMenu(`sura-${chapter}`, [
    ...(bookmarks
      ? [
          {
            id: "bookmark",
            title: kept ? BOOKMARK_REMOVE : BOOKMARK_ADD,
            subtitle: `Sura ${chapter}`,
            glyph: <BookmarkGlyph filled={kept} aria-hidden />,
            selected: kept,
            disabled: bookmarks.list === null,
            onSelect: () => bookmarks.toggle(target),
          },
        ]
      : []),
    {
      id: "ask",
      title: "Ask",
      glyph: <SparkleGlyph aria-hidden />,
      onSelect: () => {
        beginSuraChat(chapter, title);
        openOverlay({ kind: "chat" });
      },
    },
    {
      id: "book",
      title: "Book",
      subtitle: editionLabel(book),
      glyph: <BookGlyph aria-hidden />,
      onSelect: () => window.open(bookHref(book), "_blank", "noreferrer"),
    },
  ]);
  useSelectItem(selectable);
  return null;
}
