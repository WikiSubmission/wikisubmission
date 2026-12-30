import { siteGroups } from "@ws/site";

const quran = siteGroups.flatMap((g) => g.links).find((l) => l.href === "/quran");
if (!quran?.formal) throw new Error("The site map's Quran link has no formal name");

/** The book's short name, the Quran link's `formal`: "The Final Testament". */
export const BOOK_SHORT = quran.formal;

/** The call to read it, on the home page and the not-found page. */
export const READ_BOOK = "Read the Final Testament";

/**
 * What the book and its parts are called, wherever they are named: the reader's dock and tiles,
 * search, the dashboard's counts, the head, the structured data and the cards. One spelling, so a
 * rename is one edit; the short name comes from the site map, as above.
 */
export const DOCUMENTS = {
  introduction: "Introduction",
  /** The book, under the introduction's name in the dock. */
  book: `Quran: ${BOOK_SHORT}`,
  appendices: "Appendices",
  /**
   * The introduction and the appendices together, where matches from both are one group: named
   * Appendices, the introduction being one of the documents the name brings to mind.
   */
  documents: "Appendices",
  today: "Verse of the day",
  random: "Random",
  /** The introduction, the appendices and the verse tiles together, beneath the chapters. */
  rest: "The rest of the book",
} as const;

/** The verse action that opens the chat on a verse, in the verse's menu and its study sheet. */
export const ASK_ABOUT_VERSE = "Ask";

/**
 * The way back to the verse being recited, above the recitation's player once the reader has
 * scrolled away from it.
 */
export const backToRecited = (key: string) => `Back to ${key}`;

/** The same way to the verse being recited while it is in another sura than the one shown. */
export const goToRecited = (key: string) => `Go to verse ${key}`;

/**
 * A recitation in progress reaching a verse its reciter has not recorded: it pauses there and says
 * so, offering to go on, and says when the verses after are missing too. The app says the same.
 */
export const UNRECORDED = {
  verse: (voice: string, key: string) => `${voice} has not recorded ${key} yet.`,
  /** A sura's unnumbered opening, its verse 0, in place of a key. */
  basmalah: "its Basmalah",
  /** Opens every verse there is, to play together (`RecordedSheet`). */
  browse: "Browse all",
  playAll: "Play all",
  /** A sura's verses recorded, of all it has. */
  count: (recorded: number, of: number) => `${recorded} of ${of}`,
  failed: "The recorded verses could not be read.",
} as const;

/**
 * A reciter's own sheet, opened by the info glyph beside their name in the reciter menu: what
 * they recite in, how much of the Quran they have recorded as a bar, and the way to hear them.
 * The apps say the same.
 */
export const ABOUT_RECITER = {
  /** The info glyph's name. */
  label: (voice: string) => `About ${voice}`,
  name: "Name",
  language: "Language",
  inProgress: "In progress",
  /** Takes the voice and recites in it. */
  play: "Play",
  /** Over the bar of what is recorded. */
  recorded: "Recorded",
  /** Under the bar of a whole recitation. */
  complete: "Complete",
  /** Under the bar of one in progress: the share of the verses it has. */
  share: (percent: number) => `${percent}%`,
  /** What a screen reader hears of the bar. */
  spoken: (recorded: string, of: string) => `${recorded} of ${of} verses recorded`,
} as const;

/** The info glyph on a verse card that opens the verse's own sheet: its name, and its tooltip. */
export const ABOUT_VERSE = {
  label: (key: string) => `About verse ${key}`,
  title: "About this verse",
} as const;
