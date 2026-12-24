import type { Scope, ScopeId } from "@ws/db/contract";

/** Queries worth trying, shown where there is nothing to search yet. */
export const EXAMPLES = ["2:255", "mercy", "36", "1:1-7", "contact prayers"];

/** What the search pages say about themselves in their head. */
export const SEARCH_DESCRIPTION =
  "Search the Quran in twelve languages by word, phrase, verse key, or sura, along with the introduction and the appendices.";

/** What a search reaches, said at the foot of the empty page as the field's note. */
export const SEARCH_SCOPE =
  "Verses, subtitles, footnotes and sura names in the primary language, and the introduction and appendices.";

/** What the site's results page says about itself in its head. */
export const EVERYTHING_DESCRIPTION =
  "Search the Quran, Dr. Khalifa's recordings, the Submitters Perspective newsletter and the library's books at once, by meaning as well as by word.";

/**
 * What a scope reaches, beneath its name in the scope menu: the section's own description from
 * the Library, else the words the site began with for its first sections, else nothing.
 */
const NOTES: Record<string, string> = {
  everything: "Every section at once",
  scripture: "The Quran, its introduction and the appendices",
  books: "Dr. Khalifa's books and others",
  archives: "Recordings, sermons, programs and the Submitters Perspective",
  community: "Articles from the Quran Talk blog",
};
export const scopeNote = (scope: Scope) => scope.note || NOTES[scope.id] || "";

/** Queries worth trying in a scope past scripture, whose own are EXAMPLES; Everything's elsewhere. */
const SCOPE_EXAMPLES: Record<string, readonly string[]> = {
  everything: ["What happens after death?", "mercy", "2:255", "the number 19", "contact prayers"],
  books: ["gematrical value", "initials", "Sura 74"],
  archives: ["the code 19", "messenger of the covenant", "Ramadan", "zakat"],
  community: ["dowry", "prayer times", "hijab"],
};
export const scopeExamples = (id: ScopeId): readonly string[] =>
  id === "scripture" ? EXAMPLES : (SCOPE_EXAMPLES[id] ?? SCOPE_EXAMPLES.everything ?? EXAMPLES);

/** Where a scope's results are, as the tally says it: "6 in the Quran", "in the archives". */
const PLACES: Record<string, string> = {
  everything: "in everything",
  scripture: "in the Quran",
  books: "in the books",
  archives: "in the archives",
  community: "in the community",
};
export const sectionPlace = (scope: Scope) => PLACES[scope.id] ?? `in ${scope.label.toLowerCase()}`;

/**
 * The search's status while it runs and once it is in, the same in every scope: the results say
 * what was searched, so the line does not.
 */
export const SEARCH_STATUS = {
  searching: "Searching",
  slow: "Still searching",
  done: "Searched",
} as const;

/** When the ranked search fails: with word matches to show, it says what is missing. */
export const searchFailed = (hasWordMatches: boolean) =>
  hasWordMatches
    ? "Matches by meaning are unavailable right now"
    : "Search is unavailable right now";

/** Beneath a set the search cut at its bound: what was shown, and how to see the rest. */
export const closestOf = (n: number) => `The closest ${n}. Add a word to narrow the search.`;

/**
 * What a result's one link says, by where it opens the passage: the same accent text on every
 * kind, the words naming the real destination. A recording's minute is said in the action itself.
 */
export const RESULT_ACTIONS = {
  sura: "Open in sura",
  appendix: "Open in Appendix",
  introduction: "Open in Introduction",
  newsletter: "Open in newsletter",
  book: "Open in book",
  article: "Open in article",
  recording: "Play recording",
} as const;

/** A recording's action at its minute: "Play at 4:55". */
export const playAt = (minute: string) => `Play at ${minute}`;

/** The site's own places as search offers them by name (`lib/search/places.ts`). */
export const PLACE_TITLES = {
  bookmarks: "Bookmarks",
  appendices: "Appendices",
  practices: "Prayer times",
  music: "Music",
  favorites: "Favorite tracks",
  studio: "Studio",
  library: "Library",
  communities: "Communities",
} as const;

/** What an artist or a track found by name is, beside its name in search's options. */
export const ARTIST_META = "Artist";
export const trackMeta = (credit: string) => (credit ? `Track, ${credit}` : "Track");

/** A result's menu, as the app's long press on a result has it. */
export const RESULT_MENU = {
  more: "More",
  open: "Open",
  copy: "Copy",
  share: "Share",
  text: "Text",
  select: "Select",
  about: "About this verse",
  copied: "Copied",
  linkCopied: "Link copied",
  notCopied: "Could not copy",
} as const;

/** What stands before a search: the way to ask, the way to every chat, and Recent. */
export const BEFORE_SEARCH = {
  chats: "Chats",
  untitled: "Untitled chat",
  recent: "Recent",
  clear: "Clear",
  removeChat: "Remove",
  removeChatAsk: "Remove this chat?",
  removeChatNote: (title: string) =>
    `"${title}" is removed from your account now. This cannot be undone.`,
  chatNotRemoved: "That chat was not removed. Try again.",
  chatsNotRemoved: "Your chats were not removed. Try again.",
} as const;
