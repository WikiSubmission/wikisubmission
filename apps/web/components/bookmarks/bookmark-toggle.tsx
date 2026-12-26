"use client";

import { PageSheetButton } from "@ws/reader";
import { BookmarkGlyph, Button, GlyphButton, Tooltip } from "@ws/ui";
import { BOOKMARK_ADD, BOOKMARK_REMOVE, BOOKMARKED, BOOKMARKS } from "../../content/bookmarks";
import type { BookmarkTarget } from "../../lib/bookmarks";
import { useNoteVerses } from "../history/history";
import { useBookmarks } from "./bookmarks";

/**
 * A bookmark as a glyph: the ribbon, filled once kept, for a row of actions on a verse or in a
 * sheet's bar. `name` says what it keeps, for a screen reader: "verse 2:255", "Sura 36".
 */
export function BookmarkToggle({
  target,
  name,
  bar = false,
}: {
  target: BookmarkTarget;
  name: string;
  /** In a sheet's bar, as glass beside Share, rather than plain in a row of actions. */
  bar?: boolean;
}) {
  const bookmarks = useBookmarks();
  const noteVerses = useNoteVerses();
  if (!bookmarks) return null;
  const on = bookmarks.has(target);
  const Glyph = bar ? PageSheetButton : GlyphButton;
  return (
    <Glyph
      aria-label={`Bookmark ${name}`}
      aria-pressed={on}
      title={on ? BOOKMARK_REMOVE : BOOKMARK_ADD}
      disabled={bookmarks.list === null}
      onClick={() => {
        // A verse kept is a verse looked at, in the history as well.
        if (!on && target.kind === "verse") noteVerses([target.ref]);
        bookmarks.toggle(target);
      }}
    >
      <BookmarkGlyph filled={on} />
    </Glyph>
  );
}

/** A bookmark as a button with its label, for a page's row of buttons, as a Library work's. */
export function BookmarkButton({ target }: { target: BookmarkTarget }) {
  const bookmarks = useBookmarks();
  if (!bookmarks) return null;
  const on = bookmarks.has(target);
  return (
    <Button
      aria-pressed={on}
      disabled={bookmarks.list === null}
      onClick={() => bookmarks.toggle(target)}
    >
      <BookmarkGlyph filled={on} aria-hidden />
      {on ? BOOKMARKED : BOOKMARK_ADD}
    </Button>
  );
}

/**
 * The way to Bookmarks as a glyph, at the trailing end of a section's bar (Scripture, the
 * Library). It raises Bookmarks as a sheet over what is open, as keeping one does.
 */
export function BookmarksBarButton() {
  const bookmarks = useBookmarks();
  return (
    <Tooltip label={BOOKMARKS}>
      <GlyphButton variant="glass" aria-label={BOOKMARKS} onClick={() => bookmarks?.open()}>
        <BookmarkGlyph aria-hidden />
      </GlyphButton>
    </Tooltip>
  );
}
