/**
 * What bookmarks are called wherever they are named: the verse's actions, a sura's, an
 * appendix's and a work's toggles, the Quran's front, the account menu and the Bookmarks page.
 */
export const BOOKMARKS = "Bookmarks";

/** The toggle, as a label: what a press does. */
export const BOOKMARK_ADD = "Bookmark";
export const BOOKMARK_REMOVE = "Remove bookmark";

/** A kept bookmark's toggle where it is a button with a label, as on a Library work's page. */
export const BOOKMARKED = "Bookmarked";

/** The toast's offer after one is kept: the way to the list, not forced on the reader. */
export const BOOKMARK_VIEW = "View";

/** The kinds the Bookmarks page narrows its one list to, beside All. */
export const BOOKMARK_KIND_NAMES = {
  verse: "Verses",
  chapter: "Suras",
  appendix: "Appendices",
  work: "Library",
} as const;

/** What the page says with nothing kept. */
export const BOOKMARKS_EMPTY =
  "The bookmark on a verse, a sura, an appendix or a work keeps it here.";

/** What the page says to a guest, whose bookmarks stay in this browser until they sign in. */
export const BOOKMARKS_GUEST = "Keep your bookmarks on every device";

/** The filters over the list: every kind, or one; every tag, or the bookmarks under one. */
export const BOOKMARKS_ALL = "All";
export const BOOKMARK_TAGS_ALL = "All tags";
export const BOOKMARKS_FILTER = "Show";

/** A bookmark's note and tags, changed in one dialog from its row. */
export const BOOKMARK_EDIT = "Edit note and tags";
export const BOOKMARK_EDIT_TITLE = "Note and tags";
export const BOOKMARK_NOTE = "Note";
export const BOOKMARK_TAGS = "Tags";
export const BOOKMARK_TAG_NEW = "New tag";
export const BOOKMARK_TAG_ADD = "Add";
/** A bookmark that could not be let go, put back as it was. */
export const BOOKMARK_REMOVE_FAILED = "Not removed. Try again.";

/** Finding a bookmark by its name, a verse's words, its note or its tags. */
export const BOOKMARKS_FIND = "Find in bookmarks";
export const BOOKMARKS_NONE_FOUND = "No bookmarks match.";

/** Choosing several bookmarks to remove at once, from the list's menu. */
export const BOOKMARKS_MENU = "More";
export const BOOKMARKS_SELECT = "Select";
export const BOOKMARKS_SELECT_ALL = "Select All";
export const BOOKMARKS_DESELECT_ALL = "Deselect All";
export const BOOKMARKS_DONE = "Done";
export const BOOKMARKS_REMOVE = "Remove";
export const bookmarksRemoveChosen = (n: number) =>
  n === 1 ? "Remove this bookmark?" : `Remove ${n} bookmarks?`;
