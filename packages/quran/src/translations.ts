import type { Row } from "@ws/db";

type VerseRow = Row<"quran_verses">;

/**
 * A language as the reader names it. One marked `drafting` has its columns (a migration adds them,
 * empty) and is being written on the dashboard (Contributor, Quran, Translations), but is not yet
 * offered to readers: no address, picker or search takes it until the mark comes off.
 */
interface Language {
  label: string;
  native: string;
  dir: "ltr" | "rtl";
  lang: string;
  drafting?: true;
}

/** The translation columns on the verse table, named in the manifest of languages below. */
export const TRANSLATIONS = {
  english: { label: "English", native: "English", dir: "ltr", lang: "en" },
  turkish: { label: "Turkish", native: "Türkçe", dir: "ltr", lang: "tr" },
  french: { label: "French", native: "Français", dir: "ltr", lang: "fr" },
  german: { label: "German", native: "Deutsch", dir: "ltr", lang: "de" },
  spanish: { label: "Spanish", native: "Español", dir: "ltr", lang: "es" },
  bahasa: { label: "Bahasa", native: "Bahasa", dir: "ltr", lang: "id" },
  swedish: { label: "Swedish", native: "Svenska", dir: "ltr", lang: "sv" },
  russian: { label: "Russian", native: "Русский", dir: "ltr", lang: "ru" },
  persian: { label: "Persian", native: "فارسی", dir: "rtl", lang: "fa" },
  urdu: { label: "Urdu", native: "اردو", dir: "rtl", lang: "ur" },
  bengali: { label: "Bengali", native: "বাংলা", dir: "ltr", lang: "bn" },
  tamil: { label: "Tamil", native: "தமிழ்", dir: "ltr", lang: "ta" },
} as const satisfies Partial<Record<keyof VerseRow, Language>>;

export type Translation = keyof typeof TRANSLATIONS;
export const DEFAULT_TRANSLATION: Translation = "english";

/** A language readers are offered: one in the manifest and not still being written. */
export const isTranslation = (value: unknown): value is Translation =>
  typeof value === "string" &&
  Object.hasOwn(TRANSLATIONS, value) &&
  !("drafting" in TRANSLATIONS[value as Translation]);

/** A chapter's title column in a translation. Every translation has one; the check holds it. */
export const chapterTitleColumn = (t: Translation) =>
  `title_${t}` as const satisfies keyof Row<"quran_chapters">;
