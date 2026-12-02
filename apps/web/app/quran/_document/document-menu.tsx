"use client";

import type { AiAnswer, ScopeId } from "@ws/db/contract";
import { ArrowOutGlyph, BookmarkGlyph, SparkleGlyph } from "@ws/ui";
import { useBookmarks } from "../../../components/bookmarks/bookmarks";
import { useSheetMenu } from "../../../components/reader/sheet-menu";
import { BOOKMARK_ADD, BOOKMARK_REMOVE } from "../../../content/bookmarks";
import { seedConversation } from "../../../lib/ai/chat-session";
import { openOverlay } from "../../../lib/reader/overlay";

/**
 * What the introduction or an appendix puts in its sheet's menu, as a sura does (`SuraMenu`), so
 * the bar holds the title, the menu, the chevron and the close alone, even on a phone: Bookmark
 * (an appendix only), Overview where one is written ahead, which raises the chat on the question
 * it answers with the overview as the answer, and the printed PDF. Draws nothing itself.
 */
export function DocumentMenu({
  bookmark,
  account,
  question,
  scope,
  pdf,
}: {
  bookmark?: { target: { kind: "appendix"; ref: string }; name: string } | undefined;
  account: { text: string; sources: unknown[] } | null;
  question: string;
  scope: ScopeId;
  pdf: string;
}) {
  const bookmarks = useBookmarks();
  const kept = bookmark ? (bookmarks?.has(bookmark.target) ?? false) : false;
  useSheetMenu("document", [
    ...(bookmark && bookmarks
      ? [
          {
            id: "bookmark",
            title: kept ? BOOKMARK_REMOVE : BOOKMARK_ADD,
            subtitle: bookmark.name,
            glyph: <BookmarkGlyph filled={kept} aria-hidden />,
            selected: kept,
            disabled: bookmarks.list === null,
            onSelect: () => bookmarks.toggle(bookmark.target),
          },
        ]
      : []),
    ...(account
      ? [
          {
            id: "overview",
            title: "Overview",
            subtitle: "What it shows, to follow up",
            glyph: <SparkleGlyph aria-hidden />,
            onSelect: () => {
              seedConversation(
                question,
                { text: account.text, sources: account.sources as AiAnswer["sources"] },
                scope,
              );
              openOverlay({ kind: "chat" });
            },
          },
        ]
      : []),
    {
      id: "pdf",
      title: "Open the PDF",
      subtitle: "The printed original",
      glyph: <ArrowOutGlyph aria-hidden />,
      onSelect: () => window.open(pdf, "_blank", "noreferrer"),
    },
  ]);
  return null;
}
