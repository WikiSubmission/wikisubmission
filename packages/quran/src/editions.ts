import { isTranslation, TRANSLATIONS, type Translation } from "./translations.ts";

/**
 * A book edition of the Quran: a translation, a second one beside it, the Arabic with them. A
 * translation alone and with the Arabic are what every publish builds (`pnpm db quran:pdf all`)
 * and what a reader's choices name, so one is always there to open. Two side by side are built on
 * the dashboard, and opened by their address.
 */
export interface Edition {
  language: Translation;
  beside?: Translation | undefined;
  arabic: boolean;
}

/**
 * The key an edition is kept under in `quran_editions` and asked for by: its languages, then the
 * Arabic when it stands with them ("english", "english+arabic", "english+french+arabic"). A wire
 * value: the site's address for the book and the app both spell it.
 */
export const editionKey = ({ language, beside, arabic }: Edition) =>
  [language, beside, arabic ? "arabic" : null].filter(Boolean).join("+");

/** The edition a key names, or null when it names none. */
export function editionOf(key: string): Edition | null {
  const names = key.split("+");
  const arabic = names.at(-1) === "arabic";
  const [language = "", beside, ...rest] = arabic ? names.slice(0, -1) : names;
  if (rest.length || !isTranslation(language) || beside === language) return null;
  if (beside === undefined) return { language, arabic };
  return isTranslation(beside) ? { language, beside, arabic } : null;
}

/** An edition as a row names it: "English", "English and French with Arabic". */
export const editionLabel = ({ language, beside, arabic }: Edition) =>
  `${TRANSLATIONS[language].label}${beside ? ` and ${TRANSLATIONS[beside].label}` : ""}${arabic ? " with Arabic" : ""}`;
