import { toolById } from "../../../../lib/dashboard/tools";

/** A language's sheet, a verse's page within it, and a recitation's sheet. */
export const languageHref = (language: string) =>
  `${toolById("quran-translations").href}/${language}`;
export const workHref = (language: string, chapter: number, verse: number) =>
  `${languageHref(language)}/${chapter}/${verse}`;
export const recitationHref = (id: string) => `${toolById("quran-recitations").href}/${id}`;
/** One sura of a recitation, its verses' files one by one. */
export const recitationSuraHref = (id: string, chapter: number) =>
  `${recitationHref(id)}/${chapter}`;
