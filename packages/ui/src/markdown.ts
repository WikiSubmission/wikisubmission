/*
 * A little Markdown, for copy an admin writes in the dashboard and the site shows (a notice): links,
 * bold, italic, line breaks, paragraphs and lists. Nothing else is read, and nothing is ever HTML,
 * so a body can only say words and link to the site, an https address or an email. The app reads
 * the same text with the system's own inline Markdown.
 */

/** Each part says where it began in its text (`at`), which keys it among its siblings. */
export type MarkdownSpan = { at: number } & (
  | { kind: "text"; text: string }
  | { kind: "strong"; children: MarkdownSpan[] }
  | { kind: "em"; children: MarkdownSpan[] }
  | { kind: "link"; href: string; children: MarkdownSpan[] }
  | { kind: "break" }
);

export interface MarkdownItem {
  at: number;
  spans: MarkdownSpan[];
}

export type MarkdownBlock = { at: number } & (
  | { kind: "paragraph"; spans: MarkdownSpan[] }
  | { kind: "list"; items: MarkdownItem[] }
);

/** A link Markdown may make: a page on the site, an https address, or an email. */
export const safeHref = (href: string): boolean =>
  /^(\/(?!\/)|https:\/\/|mailto:)/.test(href) && !/[\s"<>]/.test(href);

const LINK = /^\[([^\]\n]+)\]\(([^)\s]+)\)/;
const ESCAPED = /[\\*_[\]()]/;
const ITEM = /^[-*] +/;

/** The spans of a run of text: its links, bold and italic, and a line break where it breaks. */
export function markdownSpans(text: string): MarkdownSpan[] {
  const out: MarkdownSpan[] = [];
  let run = "";
  let from = 0;
  const flush = () => {
    if (run) out.push({ at: from, kind: "text", text: run });
    run = "";
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i] as string;
    const next = text[i + 1];
    if (!run) from = i;
    if (c === "\\" && next && ESCAPED.test(next)) {
      run += next;
      i += 2;
      continue;
    }
    if (c === "\n") {
      flush();
      out.push({ at: i, kind: "break" });
      i++;
      continue;
    }
    if (c === "[") {
      const m = LINK.exec(text.slice(i));
      if (m?.[1] && m[2] && safeHref(m[2])) {
        flush();
        out.push({ at: i, kind: "link", href: m[2], children: markdownSpans(m[1]) });
        i += m[0].length;
        continue;
      }
    }
    if (c === "*" && next === "*") {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2) {
        flush();
        out.push({ at: i, kind: "strong", children: markdownSpans(text.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    // An underscore inside a word (snake_case) is a letter, not emphasis.
    if ((c === "*" || (c === "_" && !/\w/.test(text[i - 1] ?? ""))) && next && !/\s/.test(next)) {
      const end = text.indexOf(c, i + 1);
      if (end > i + 1 && (c === "*" || !/\w/.test(text[end + 1] ?? ""))) {
        flush();
        out.push({ at: i, kind: "em", children: markdownSpans(text.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    run += c;
    i++;
  }
  flush();
  return out;
}

/** The blocks of a text: paragraphs apart at a blank line, and lists whose every line is an item. */
export function markdownBlocks(text: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const all = text.replace(/\r\n?/g, "\n");
  let at = 0;
  for (const part of all.split(/(\n[ \t]*\n)/)) {
    const chunk = part.trim();
    if (chunk && !/^\n[ \t]*\n$/.test(part)) {
      const lines = chunk.split("\n");
      blocks.push(
        lines.every((l) => ITEM.test(l))
          ? {
              at,
              kind: "list",
              items: lines.map((l, j) => ({ at: j, spans: markdownSpans(l.replace(ITEM, "")) })),
            }
          : { at, kind: "paragraph", spans: markdownSpans(chunk) },
      );
    }
    at += part.length;
  }
  return blocks;
}
