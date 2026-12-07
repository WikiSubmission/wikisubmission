import { isTranslation, TRANSLATIONS, type Translation } from "./translations.ts";

/**
 * A book edition of the Quran as a reader's choices name it: a translation alone, or with the
 * Arabic beside it. These are the editions every publish builds (`pnpm db quran:pdf all`), so
 * one is always there to open.
 */
export interface Edition {
  language: Translation;
  arabic: boolean;
}

/**
 * The key an edition is kept under in `quran_editions` and asked for by: the language, then the
 * Arabic when it stands with it ("english", "english+arabic"). A wire value: the site's address
 * for the book and the app both spell it.
 */
export const editionKey = ({ language, arabic }: Edition) =>
  arabic ? `${language}+arabic` : language;

/** The edition a key names, or null when it names none a reader is offered. */
export function editionOf(key: string): Edition | null {
  const [language, beside, ...rest] = key.split("+");
  if (rest.length || (beside !== undefined && beside !== "arabic") || !isTranslation(language))
    return null;
  return { language, arabic: beside === "arabic" };
}

/** An edition as a row names it: "English", "English with Arabic". */
export const editionLabel = ({ language, arabic }: Edition) =>
  `${TRANSLATIONS[language].label}${arabic ? " with Arabic" : ""}`;
