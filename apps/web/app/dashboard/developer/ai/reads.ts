import "server-only";

import { authClient } from "../../../../lib/auth/server";
import { DOCUMENT_PAGE, type DocumentShow, documentPattern } from "./state";

/**
 * What every view of an index run reads, the overview's bars and a run's own page alike, so each
 * can tell a run that stopped from one whose only failures were documents (`stopped` in
 * `lib/dashboard/index-runs.ts`).
 */
const RUN_COLUMNS =
  "id, code, started_at, finished_at, ok, sources, documents_seen, documents_changed, documents_removed, documents_failed, passages_embedded, positions_embedded, error, detail" as const;

/** The indexer's latest runs, newest first. */
export async function indexRuns(limit: number) {
  const db = await authClient();
  const { data, error } = await db
    .from("ai_runs")
    .select(RUN_COLUMNS)
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`index runs: ${error.message}`);
  return data;
}

export type IndexRun = Awaited<ReturnType<typeof indexRuns>>[number];

/**
 * Every source with what the indexer holds of it, counted by the database: its documents, those
 * turned off, those that could not be indexed, and its passages.
 */
export async function librarySources() {
  const db = await authClient();
  const { data, error } = await db
    .from("ai_source_summary")
    .select(
      "id, kind, title, description, enabled, documents, documents_off, documents_failed, passages, last_indexed_at",
    )
    .order("title");
  if (error) throw new Error(`library sources: ${error.message}`);
  return (data ?? []).flatMap((s) => (s.id ? [{ ...s, id: s.id }] : []));
}

export type LibrarySource = Awaited<ReturnType<typeof librarySources>>[number];

const DOCUMENT_COLUMNS =
  "id, code, source_id, title, key, url, enabled, passage_count, indexed_at, last_error" as const;

/**
 * One page of a source's documents, those that match a search and, with `show`, only those turned
 * off or only those the indexer could not read, newest indexed first. The words find a title or a
 * key. Read on the server a page at a time, so no request carries a whole source.
 */
export async function documentPage(
  source: string,
  query: string,
  offset: number,
  show: DocumentShow | null = null,
) {
  const db = await authClient();
  let read = db
    .from("ai_documents")
    .select(DOCUMENT_COLUMNS, { count: "exact" })
    .eq("source_id", source);
  const pattern = documentPattern(query);
  if (pattern) read = read.or(`title.ilike.${pattern},key.ilike.${pattern}`);
  if (show === "off") read = read.eq("enabled", false);
  if (show === "failed") read = read.not("last_error", "is", null);
  const { data, error, count } = await read
    .order("indexed_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + DOCUMENT_PAGE - 1);
  if (error) throw new Error(`library documents: ${error.message}`);
  return { documents: data, total: count ?? data.length };
}

export type DocumentPage = Awaited<ReturnType<typeof documentPage>>;

/** The documents the indexer could not read, the latest failures first, with their source's name. */
export async function failedDocuments(limit: number) {
  const db = await authClient();
  const { data, error } = await db
    .from("ai_documents")
    .select("id, code, source_id, title, last_error, last_error_at, source:ai_sources(title)")
    .not("last_error", "is", null)
    .order("last_error_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw new Error(`failed documents: ${error.message}`);
  return data;
}

/** One index run, for its own page. */
export async function indexRun(id: string) {
  const db = await authClient();
  const { data, error } = await db.from("ai_runs").select(RUN_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`index run: ${error.message}`);
  return data;
}

/** What the AI library holds by the Library's sections: documents and passages, in the sections' order. */
export async function libraryMakeup() {
  const db = await authClient();
  const { data, error } = await db.rpc("ai_library_makeup");
  if (error) throw new Error(`ai library makeup: ${error.message}`);
  return data ?? [];
}

/**
 * Every shelf with what the AI library holds of it and how it answers: its switch and weight,
 * its indexed documents, passages and failures, in the shelves' order.
 */
export async function libraryShelvesAi() {
  const db = await authClient();
  const { data, error } = await db.rpc("ai_library_shelves");
  if (error) throw new Error(`ai library shelves: ${error.message}`);
  return data ?? [];
}

export type AiShelf = Awaited<ReturnType<typeof libraryShelvesAi>>[number];
