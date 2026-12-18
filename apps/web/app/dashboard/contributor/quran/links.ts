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
