import { isLanguage, LANGUAGES } from "../../../../../../../lib/dashboard/quran-data";
import { fileDisposition } from "../../../../../../../lib/library/files";
import { requireTool } from "../../../../../_frame/access";
import { EXPORTS, isExport, languageHref } from "../../../links";
import { type ExportVerse, languageText } from "../../../reads";

/** A value as a CSV cell: quoted where it holds a comma, a quote or a line break. */
const cell = (value: string | number) => {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

const COLUMNS = ["key", "sura", "verse", "sura_title", "subtitle", "text", "footnote"] as const;

function csv(verses: ExportVerse[], titles: Map<number, string>) {
  const rows = verses.map((v) =>
    [v.key, v.sura, v.verse, titles.get(v.sura) ?? "", v.subtitle, v.text, v.footnote]
      .map(cell)
      .join(","),
  );
  // The mark at the start tells a spreadsheet the file is UTF-8, so a script other than Latin reads whole.
  return `﻿${[COLUMNS.join(","), ...rows].join("\r\n")}\r\n`;
}

function json(language: string, verses: ExportVerse[], titles: Map<number, string>) {
  const suras = [...titles].map(([number, title]) => ({
    number,
    title,
    verses: verses
      .filter((v) => v.sura === number)
      .map((v) => ({
        verse: v.verse,
        key: v.key,
        ...(v.subtitle ? { subtitle: v.subtitle } : {}),
        text: v.text,
        ...(v.footnote ? { footnote: v.footnote } : {}),
      })),
  }));
  return JSON.stringify({ language, suras }, null, 2);
}

/**
 * A language's whole text as a file, at `<language>/export/csv` or `/json`: every verse with its
 * subtitle and footnote, and each sura's title, as stored now. CSV is a row a verse for a
 * spreadsheet; JSON nests the verses under their suras. For anyone who opens Translations.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ language: string; format: string }> },
) {
  const { language, format } = await params;
  await requireTool("quran-translations", languageHref(language));
  const l = LANGUAGES.find((x) => x.id === language);
  if (!isLanguage(language) || !l || !isExport(format))
    return new Response("Not found", { status: 404 });
  const { verses, titles } = await languageText(language);
  const body = format === "csv" ? csv(verses, titles) : json(language, verses, titles);
  return new Response(body, {
    headers: {
      "content-type": EXPORTS[format].type,
      "content-disposition": fileDisposition(`Quran (${l.label}).${format}`, false),
      "cache-control": "private, no-store",
    },
  });
}
