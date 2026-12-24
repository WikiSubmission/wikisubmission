import { toolById } from "../../../../lib/dashboard/tools";

/** The language every other is translated from, whose words are a developer's to correct. */
export const SOURCE = "english";

/** A language's page, a verse's page within it, and a recitation's page. */
export const languageHref = (language: string) =>
  `${toolById("quran-translations").href}/${language}`;
export const workHref = (language: string, chapter: number, verse: number) =>
  `${languageHref(language)}/${chapter}/${verse}`;
export const recitationHref = (id: string) => `${toolById("quran-recitations").href}/${id}`;
export const recitationsHome = toolById("quran-recitations").href;
/** One sura of a recitation, its verses' files one by one. */
export const recitationSuraHref = (id: string, chapter: number) =>
  `${recitationHref(id)}/${chapter}`;

/** The ways a language's whole text is exported, by the export address's last part. */
export const EXPORTS = {
  csv: { label: "CSV", type: "text/csv; charset=utf-8" },
  json: { label: "JSON", type: "application/json; charset=utf-8" },
} as const;
export type ExportFormat = keyof typeof EXPORTS;
export const isExport = (value: string): value is ExportFormat => Object.hasOwn(EXPORTS, value);
/** A language's whole text as a file (`[language]/export/[format]/route.ts`). */
export const exportHref = (language: string, format: ExportFormat) =>
  `${languageHref(language)}/export/${format}`;
