"use client";

import type { AiAnswer } from "@ws/db/contract";
import { BookmarkGlyph, SparkleGlyph } from "@ws/ui";
import { BOOKMARK_ADD, BOOKMARK_REMOVE } from "../../content/bookmarks";
import { seedConversation } from "../../lib/ai/chat-session";
import { openOverlay } from "../../lib/reader/overlay";
import { useBookmarks } from "../bookmarks/bookmarks";
import { useSheetMenu } from "./sheet-menu";
import { useSelectItem } from "./verse-selection";

/**
 * What a sura puts in its sheet's menu: Bookmark (kept or not, which the row says) and, where
 * the sura has an overview written ahead, Overview, which raises the chat over the sura on the
 * question it answers with the overview as the answer, ready to be followed up; and Select verses,
 * to copy, share, read as text or ask about several at once (`VerseSelection`), on the sura's page
 * in every mode, as the app selects in Reading too. The sura's page and the sura raised as a sheet
 * both carry it. Draws nothing itself; the sheet's menu shows what is registered here
 * (`useSheetMenu`).
 */
export function SuraMenu({
  chapter,
  title,
  account,
  selectable = true,
}: {
  chapter: number;
  title: string;
  account: { text: string; sources: unknown[] } | null;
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
    ...(account
      ? [
          {
            id: "overview",
            title: "Overview",
            subtitle: "What this sura is about, to follow up",
            glyph: <SparkleGlyph aria-hidden />,
            onSelect: () => {
              seedConversation(
                `What is sura ${chapter}, ${title}, about?`,
                { text: account.text, sources: account.sources as AiAnswer["sources"] },
                "scripture",
              );
              openOverlay({ kind: "chat" });
            },
          },
        ]
      : []),
  ]);
  useSelectItem(selectable);
  return null;
}
