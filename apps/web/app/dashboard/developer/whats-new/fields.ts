/** The limits the database holds (`whats_new_editions`, `whats_new_features`), said before a save. */
export const MAX_EDITION_TITLE = 60;
export const MAX_FEATURE_TITLE = 40;
export const MAX_FEATURE_BODY = 160;
export const MAX_FEATURES = 8;

/** An SF Symbol's name: lowercase words and numbers between dots. */
export const SYMBOL = /^[a-z0-9]+(\.[a-z0-9]+)*$/;
/** A picture's address. */
export const PICTURE = /^https:\/\/[^\s"<>]+$/;
/** A page on the site, which the app opens as its own screen. */
export const LEADS = /^\/[A-Za-z0-9/_.?=&%#:~-]*$/;

/**
 * The platforms an edition may be for, as the database names them, and the ones that have an app
 * to show it, in the order Add edition offers them and the list groups them. An edition is one
 * platform's: each app numbers its own versions.
 */
export const PLATFORMS = { ios: "iPhone app", android: "Android app", web: "Site" } as const;
export type Platform = keyof typeof PLATFORMS;
export const LIVE_PLATFORMS = ["ios", "android"] as const satisfies readonly Platform[];
export type LivePlatform = (typeof LIVE_PLATFORMS)[number];
export const isLivePlatform = (value: unknown): value is LivePlatform =>
  (LIVE_PLATFORMS as readonly unknown[]).includes(value);

/** Each app's mark, beside its name in the list and the choice. */
export const PLATFORM_BRAND = { ios: "apple", android: "android" } as const satisfies Record<
  LivePlatform,
  string
>;

/** Whether an app draws a feature's symbol: the iPhone app's are SF Symbols, which Android lacks. */
export const drawsSymbols = (platform: string) => platform === "ios";

/** The symbol a feature takes where none is named. */
export const DEFAULT_SYMBOL = "sparkles";

/** An edition's name on the dashboard where it has no title of its own. */
export const defaultTitle = (version: string) => `What's New in ${version}`;

/** Symbols that suit the app's parts, offered beneath the field; any SF Symbol's name is taken. */
export const SYMBOLS: ReadonlyArray<{ name: string; about: string }> = [
  { name: "sparkles", about: "Something new" },
  { name: "book", about: "The Quran" },
  { name: "magnifyingglass", about: "Search" },
  { name: "location.north.line", about: "Prayer direction" },
  { name: "clock", about: "Prayer times" },
  { name: "person.2", about: "Communities" },
  { name: "music.note", about: "Music" },
  { name: "books.vertical", about: "The Library" },
  { name: "bell", about: "Notifications" },
  { name: "bookmark", about: "Bookmarks" },
  { name: "paintbrush", about: "The look" },
  { name: "bolt", about: "Speed" },
];

/** A feature as the editor and the preview read it. */
export interface Feature {
  id: string;
  title: string;
  body: string;
  symbol: string;
  image_url: string | null;
  href: string | null;
}

/** A feature as its dialog writes it; empty is none. */
export interface FeatureDraft {
  title: string;
  body: string;
  symbol: string;
  picture: string;
  leads: string;
}

/** Whether an edition is before readers. */
export const editionState = (published_at: string | null) => (published_at ? "Published" : "Draft");
