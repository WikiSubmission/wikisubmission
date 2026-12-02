import type { DocumentInput, MaterialPart, Source } from "./sources.ts";
import { decodeEntities, htmlBlocks, type Shape, windows } from "./text.ts";

const ROOT = "https://www.masjidtucson.org/publications/books/sp/";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The publisher's links, including bonus issues and issues available only as PDFs. */
export function newsletterIssues(html: string, pdfIndex: string) {
  const issues = new Map<
    string,
    { key: string; year: number; month: string; bonus: boolean; url?: string; pdf?: string }
  >();
  for (const [markup, pdf] of [
    [html, false],
    [pdfIndex, true],
  ] as const) {
    for (const match of markup.matchAll(/href=["']([^"']+)["']/gi)) {
      const href = match[1] ?? "";
      const m = pdf
        ? href.match(/(?:^|\/)SP(\d{4})([a-z]{3})(_special_issue|_bulletin)?\.pdf$/i)
        : href.match(/^(\d{4})\/([a-z]{3})(_2)?\/page1\.html$/i);
      if (!m || !MONTHS.includes(m[2]?.toLowerCase() ?? "")) continue;
      const year = Number(m[1]);
      const month = (m[2] ?? "").toLowerCase();
      const bonus = !!m[3];
      const key = `${year}-${month}${bonus ? "_2" : ""}`;
      const issue = issues.get(key) ?? { key, year, month, bonus };
      issue[pdf ? "pdf" : "url"] = new URL(decodeEntities(href), ROOT).toString();
      issues.set(key, issue);
    }
  }
  return [...issues.values()].sort(
    (a, b) =>
      a.year - b.year ||
      MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month) ||
      Number(a.bonus) - Number(b.bonus),
  );
}

/** A piece of an issue's page and what it was there: `continued` is a "Cont'd on page 2" line. */
/**
 * Whether a download is a whole PDF: it starts as one and ends with its %%EOF marker. The
 * publisher serves some files cut off at a round size, which no reader can open.
 */
export function completePdf(bytes: Uint8Array) {
  const text = (from: number, to?: number) =>
    new TextDecoder("latin1").decode(bytes.slice(from, to));
  return text(0, 5) === "%PDF-" && text(Math.max(0, bytes.length - 1024)).includes("%%EOF");
}

export interface NewsletterPiece {
  text: string;
  shape: Shape | "continued";
  level?: number | undefined;
}

/** Stands at the head of a continuation line's words until the piece is shaped. */
const CONTINUED = "\u0002";

/**
 * The publisher's own classes as the marks `htmlBlocks` reads: a centered verse paragraph is a
 * section's heading ("Righteousness Defined"), any other verse paragraph a quotation, and a
 * `contd` paragraph a continuation line. Each stays one block, so the pieces and their positions
 * are the ones `htmlParagraphs` gives (citations and passages point at positions).
 */
function publisherMarks(html: string): string {
  return html
    .replace(
      /<p\b([^>]*\bclass=["'][^"']*\bverse\b[^"']*["'][^>]*)>([\s\S]*?)<\/p>/gi,
      (_, attrs: string, inner: string) =>
        /\balign=["']?center/i.test(attrs)
          ? `<h3>${inner}</h3>`
          : `<blockquote><p>${inner}</p></blockquote>`,
    )
    .replace(/<p\b[^>]*\bclass=["'][^"']*\bcontd\b[^"']*["'][^>]*>/gi, `<p>${CONTINUED}`);
}

/**
 * Only the article and headline regions, excluding navigation and subscription forms, each piece
 * with what it was on the page: the titles headings, the verses quotations, the continuation lines
 * marked so a reader that joins the pages can leave them out.
 */
export function newsletterPage(html: string): NewsletterPiece[] {
  const regions = [
    ...html.matchAll(
      /<!--\s*InstanceBeginEditable name="([^"]+)"\s*-->([\s\S]*?)<!--\s*InstanceEndEditable\s*-->/gi,
    ),
  ];
  const selected = regions
    .filter(
      (r) => /(?:article|title)/i.test(r[1] ?? "") && !/^(?:doc|edit)?title$/i.test(r[1] ?? ""),
    )
    .map((r) => r[2])
    .join("\n\n");
  const legacy =
    html.match(
      /<div[^>]+class=["'](?:title_sp|mid_body)["'][^>]*>([\s\S]*?)(?:<div[^>]+id=["']bot(?:tom)?_nav["']|<\/body>)/i,
    )?.[1] ?? "";
  return htmlBlocks(publisherMarks(selected || legacy))
    .map((p): NewsletterPiece => {
      const text = p.text.trim();
      return text.startsWith(CONTINUED)
        ? { text: text.slice(CONTINUED.length).trim(), shape: "continued" }
        : { text, shape: p.shape, ...(p.level ? { level: p.level } : {}) };
    })
    .filter((p) => p.text);
}

/** Walk the live archive rather than the incomplete newsletter transcription table. */
export async function* readNewsletters(
  source: Source,
  readPdf: (bytes: Uint8Array) => Promise<MaterialPart[]>,
  signal?: AbortSignal,
): AsyncIterable<DocumentInput> {
  const get = (url: string) =>
    fetch(url, {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
        : AbortSignal.timeout(30000),
    });
  const [html, pdfIndex] = await Promise.all(
    ["index.html", "tab_index.html"].map(async (name) => {
      const r = await get(ROOT + name);
      if (!r.ok) throw new Error(`Newsletter archive: ${r.status}`);
      return r.text();
    }),
  );
  for (const issue of newsletterIssues(html ?? "", pdfIndex ?? "")) {
    // Left before a page or a PDF is fetched: the hourly run wants only the issues it lacks.
    if (source.wanted && !source.wanted(issue.key)) continue;
    let bytes: Uint8Array | null = null;
    if (issue.pdf) {
      const response = await get(issue.pdf);
      if (response.ok) {
        const downloaded = new Uint8Array(await response.arrayBuffer());
        if (completePdf(downloaded)) bytes = downloaded;
      } else if (response.status !== 404) throw new Error(`${issue.pdf}: ${response.status}`);
    }
    const pages: MaterialPart[] = [];
    if (issue.url) {
      const first = await get(issue.url);
      if (first.status === 404 && !bytes) {
        source.unavailable?.push({
          key: issue.key,
          url: issue.url,
          reason: "The publisher lists this issue, but its file and first page are unavailable.",
        });
        continue;
      }
      if (first.status !== 404) {
        if (!first.ok) throw new Error(`${issue.url}: ${first.status}`);
        const markup = await first.text();
        const links = new Set([
          "page1.html",
          ...[...markup.matchAll(/href=["'](page\d+\.html)["']/gi)].map((m) => m[1] ?? ""),
        ]);
        for (const link of [...links].sort(
          (a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]),
        )) {
          const url = new URL(link, issue.url).toString();
          const response = link === "page1.html" ? null : await get(url);
          if (response && !response.ok) throw new Error(`${url}: ${response.status}`);
          const text = response ? await response.text() : markup;
          const pieces = newsletterPage(text);
          if (!pieces.length) throw new Error(`${url}: no article text found`);
          pages.push(
            ...pieces.map((p) => ({
              body: p.text,
              location_kind: "page" as const,
              page: link.match(/\d+/)?.[0],
              // What it was on the page, as a post's pieces keep it, so the work's page sets it so.
              meta: {
                url,
                ...(p.shape === "paragraph" ? {} : { shape: p.shape }),
                ...(p.level ? { level: p.level } : {}),
              },
            })),
          );
        }
      }
    }
    if (!bytes && !pages.length) {
      source.unavailable?.push({
        key: issue.key,
        url: issue.pdf ?? ROOT,
        reason: "The publisher's listed PDF is unavailable.",
      });
      continue;
    }
    const retained = bytes;
    const title = `Submitters Perspective, ${NAMES[MONTHS.indexOf(issue.month)]} ${issue.year}${issue.bonus ? " (bonus issue)" : ""}`;
    const editor =
      issue.year < 1990 || (issue.year === 1990 && MONTHS.indexOf(issue.month) <= 2)
        ? "Dr. Rashad Khalifa"
        : "";
    let material: Promise<MaterialPart[]> | null = null;
    const meta: Record<string, unknown> = {
      year: issue.year,
      month: issue.month,
      published: `${issue.year}-${String(MONTHS.indexOf(issue.month) + 1).padStart(2, "0")}-01`,
      publisher: "International Community of Submitters / Masjid Tucson",
      author: "International Community of Submitters",
      editor,
      // No note: an issue's description is written for readers (`ai:write descriptions`) or by
      // an editor; a stock sentence on every issue said nothing a card's byline did not.
      bonus_issue: issue.bonus,
    };
    const full = () =>
      (material ??= pages.length
        ? Promise.resolve(pages)
        : bytes
          ? readPdf(bytes).catch(() => {
              meta.text_error =
                "The PDF is available, but its text could not be extracted. Read the stored file.";
              return [];
            })
          : Promise.resolve([]));
    yield {
      key: issue.key,
      title,
      url: pages.length ? issue.url : issue.pdf,
      meta,
      ...(retained
        ? {
            artifact: () =>
              Promise.resolve({
                bytes: retained,
                name: `${issue.key}.pdf`,
                kind: "pdf",
                media_type: "application/pdf",
              }),
          }
        : {}),
      material: full,
      passages: async () =>
        windows((await full()).map((p) => ({ text: p.body, at: Number(p.page) }))).map((w) => ({
          body: w.text,
          locator: `Page ${w.at}`,
          context: title,
          meta: { page: w.at, editor },
        })),
    };
  }
}
