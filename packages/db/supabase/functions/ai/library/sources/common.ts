// What every reader shares: the shapes a reader hands the indexer, the request deadlines, the
// paged reads of a table, the PDF and file parsing, and the words of a stored block. A reader
// (`sources/<kind>.ts`) imports from here; sources.ts gathers the readers and re-exports what the
// indexer and the dashboard take from this module.

import { extractText, getDocumentProxy } from "unpdf";
import type { Db, TableName } from "../../../_shared/db.ts";
import { PAGE } from "../../../_shared/db.ts";
import { captions, type Piece, paragraphs, windows } from "../text.ts";

export interface PassageInput {
  body: string;
  /** Where it is in its document: "2:255", "12:34", "Page 3". */
  locator: string;
  meta?: Record<string, unknown>;
  /** Said to the embedding model with the body, never shown: the title, a heading. */
  context?: string;
  /**
   * How much of what the passage spans is usable text, from 0 to 1; search multiplies its score
   * by it. Only a machine transcript has less than 1: a stretch of music or a stuck loop.
   */
  quality?: number;
}

export interface DocumentInput {
  key: string;
  /** Read after `passages()`, which may improve it (a Markdown file's first heading). */
  title: string;
  url?: string | null;
  meta?: Record<string, unknown>;
  /**
   * For material that is costly to fetch (a PDF on the CDN, a file in the bucket): a cheap sign
   * of its version, such as an ETag. An unchanged fingerprint skips the fetch entirely.
   */
  fingerprint?: string;
  /** Complete material before overlapping search windows are made. */
  material?: () => Promise<MaterialPart[]>;
  /** File bytes retained under their hash before the candidate is imported. */
  artifact?: () => Promise<{ bytes: Uint8Array; name: string; kind: string; media_type: string }>;
  passages: () => Promise<PassageInput[]>;
}

export interface MaterialPart {
  body: string;
  location_kind: "paragraph" | "page" | "time" | "verse" | "footnote" | "block";
  page?: string;
  block?: number;
  chapter?: number;
  verse?: number;
  start_seconds?: number;
  end_seconds?: number;
  speaker?: string;
  authority?: "scripture" | "primary" | "secondary" | "unresolved";
  meta?: Record<string, unknown>;
}

export interface Source {
  id: string;
  kind: string;
  settings: Record<string, unknown>;
  unavailable?: Array<{ key: string; url: string; reason: string }>;
  /** Only what was published after this time, ISO 8601, where the host can be asked (a blog). */
  after?: string;
  /**
   * Only the documents this keeps, decided by key before they are read, where the host lists them
   * first (the newsletter's issues): the hourly run reads only the issues the Library lacks.
   */
  wanted?: (key: string) => boolean;
}

/**
 * Walks a source's material. The signal is the run's deadline, for the requests that walk it: past
 * it, none is made. A document's own `passages()` keeps to its requests' timeouts alone, so the
 * document in hand when the deadline passes is finished rather than cut off.
 */
export type Reader = (db: Db, source: Source, signal?: AbortSignal) => AsyncIterable<DocumentInput>;

/** How long one request to a remote host may take: a check, a page of posts, a whole PDF. */
export const HEAD_MS = 15_000;
export const PAGE_MS = 30_000;
export const PDF_MS = 5 * 60_000;

/**
 * A request's own deadline, and the run's when it has one, so a host that accepts the connection
 * and never answers holds up this request alone rather than every source after it.
 */
export const within = (ms: number, signal?: AbortSignal) =>
  signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);

/** Every row of a table in key order, a page at a time, so a large table never loads at once. */
export async function* rows<T extends Record<string, unknown>>(
  db: Db,
  table: TableName,
  columns: string,
  key: string,
): AsyncIterable<T> {
  let after: unknown = null;
  for (;;) {
    let q = db.from(table).select(columns).order(key).limit(PAGE);
    if (after !== null) q = q.gt(key, after);
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    const page = (data ?? []) as unknown as T[];
    for (const row of page) yield row;
    if (page.length < PAGE) return;
    after = page.at(-1)?.[key];
  }
}

export async function all<T extends Record<string, unknown>>(
  db: Db,
  table: TableName,
  columns: string,
  key: string,
): Promise<T[]> {
  const out: T[] = [];
  for await (const row of rows<T>(db, table, columns, key)) out.push(row);
  return out;
}

/** The text of a PDF, page by page, as pieces that carry their page number. */
export async function pdfPieces(bytes: Uint8Array): Promise<Piece[]> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  return (text as string[]).flatMap((page, i) =>
    paragraphs(page.replace(/\n(?!\s*\n)/g, "\n")).map((p) => ({ text: p.text, at: i + 1 })),
  );
}

export const pdfMaterial = async (bytes: Uint8Array): Promise<MaterialPart[]> =>
  (await pdfPieces(bytes)).map((p) => ({
    body: p.text,
    location_kind: "page",
    page: String(p.at),
  }));

/** Plain parsing for a file a contributor keeps. No model or embedding call. */
export async function fileMaterial(bytes: Uint8Array, name: string): Promise<MaterialPart[]> {
  const ext = name.split(".").at(-1)?.toLowerCase();
  if (ext === "pdf") return pdfMaterial(bytes);
  const text = new TextDecoder().decode(bytes);
  if (ext === "srt" || ext === "vtt")
    return captions(text).map((p) => ({
      body: p.text,
      location_kind: "time",
      start_seconds: p.at ?? 0,
    }));
  if (ext === "txt" || ext === "md")
    return paragraphs(text.replace(/^#+\s+/gm, "")).map((p) => ({
      body: p.text,
      location_kind: "paragraph",
    }));
  throw new Error("Choose a PDF, text, Markdown or subtitle file");
}

export const pagePassages = (pieces: Piece[], context: string): PassageInput[] =>
  windows(pieces).map((w) => ({
    body: w.text,
    locator: w.at ? `Page ${w.at}` : "",
    meta: w.at ? { page: w.at } : {},
    context,
  }));

/**
 * Each block's start in a window, as [offset, block] pairs in order, one pair for a block however
 * many pieces it was cut into.
 */
export function blockStarts(
  parts: Array<{ at: number | undefined; offset: number }>,
  pieces: Array<{ block: number }>,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const part of parts) {
    const block = part.at !== undefined ? pieces[part.at]?.block : undefined;
    if (block !== undefined && out.at(-1)?.[1] !== block) out.push([part.offset, block]);
  }
  return out;
}

export type StoredBlock = {
  position: number;
  kind: string;
  page: string;
  content: Record<string, unknown>;
};

/** A stored block's words, in reading order: a list item by item, a table with its caption and notes. */
export function blockText(b: { kind?: string } & Record<string, unknown>): string {
  const runs = (r: unknown) =>
    Array.isArray(r)
      ? r.map((x) => (x && typeof x === "object" && "t" in x ? String(x.t) : " ")).join("")
      : "";
  if (Array.isArray(b.items))
    return (b.items as Array<Record<string, unknown>>)
      .map((it) => `${it.marker} ${runs(it.runs)} ${runs(it.value)}`.trim())
      .join("\n");
  if (Array.isArray(b.rows))
    return [
      runs(b.caption),
      ...(b.rows as unknown[][]).map((row) => row.map((c) => runs(c)).join("  ")),
      ...((b.notes as unknown[] | undefined) ?? []).map((n) => runs(n)),
    ]
      .filter(Boolean)
      .join("\n");
  if (Array.isArray(b.blocks))
    return (b.blocks as Array<Record<string, unknown>>).map(blockText).join("\n");
  if (b.runs) return runs(b.runs);
  return typeof b.alt === "string" ? b.alt : "";
}

export const LIBRARY_BUCKET = "library";
export const FILE_TYPES = ["txt", "md", "srt", "vtt", "pdf"] as const;

/** A file's name as a title: "the-computer-speaks_1985.md" is "The computer speaks 1985". */
export function titleFromName(name: string): string {
  const base = (name.split("/").at(-1) ?? name).replace(/\.[^.]+$/, "");
  const text = base.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Every file in the bucket, folders included, with its path. */
export async function* bucketFiles(
  db: Db,
  prefix = "",
): AsyncIterable<{ path: string; etag: string; size: number }> {
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage
      .from(LIBRARY_BUCKET)
      .list(prefix, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`library bucket: ${error.message}`);
    for (const item of data ?? []) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (!item.id) yield* bucketFiles(db, path);
      else if (!item.name.startsWith("."))
        yield {
          path,
          etag: String(item.metadata?.eTag ?? item.updated_at ?? ""),
          size: Number(item.metadata?.size ?? 0),
        };
    }
    if ((data ?? []).length < PAGE) return;
  }
}
