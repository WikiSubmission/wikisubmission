import type { ReaderState } from "./href";

/** The settings sheet's screens: the settings, and the lists a row opens. */
export type SettingsScreen = "settings" | "translation" | "more";

interface ReaderSettings {
  /** Raises the settings sheet on a screen. */
  open: (screen: SettingsScreen) => void;
  /** Reads the page again in other settings, keeping its place and the sheets over it. */
  apply: (next: ReaderState) => void;
}

/*
 * The reader's languages, which the frame holds (the sheet and the navigation that applies them):
 * in the reader its dock, over any other page the site's sheets (`SiteVerseSheets`). A sura's row
 * of modes offers them from its languages menu, and a results sheet from its menu. They live apart
 * from either, as the composer does, so a page asks for them without carrying the frame.
 */
let provided: ReaderSettings | null = null;

export const openSettings = (screen: SettingsScreen) => provided?.open(screen);

export const applySettings = (next: ReaderState) => provided?.apply(next);

/** The dock offers its settings for as long as it is mounted. Returns the release. */
export function provideSettings(settings: ReaderSettings) {
  provided = settings;
  return () => {
    if (provided === settings) provided = null;
  };
}
