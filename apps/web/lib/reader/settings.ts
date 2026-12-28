import type { ReaderState } from "./href";
import type { ReaderMode } from "./params";

/**
 * What the settings sheet opens on: the settings whole, or the translations alone, the one read
 * and the ones read with it as rows.
 */
export type SettingsScreen = "settings" | "translations";

/**
 * One raising of the settings sheet: the screen it opens on and, raised from a sura's row, how
 * that sura is laid out, which a sheet's sura chooses apart from the page beneath it.
 */
export interface SettingsOpening {
  screen: SettingsScreen;
  mode?: ReaderMode;
}

interface ReaderSettings {
  /** Raises the settings sheet on a screen. */
  open: (opening: SettingsOpening) => void;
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

export const openSettings = (screen: SettingsScreen, mode?: ReaderMode) =>
  provided?.open(mode ? { screen, mode } : { screen });

export const applySettings = (next: ReaderState) => provided?.apply(next);

/** The dock offers its settings for as long as it is mounted. Returns the release. */
export function provideSettings(settings: ReaderSettings) {
  provided = settings;
  return () => {
    if (provided === settings) provided = null;
  };
}
