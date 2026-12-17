// The text of the work a chat was begun on, as the passages its answer is given. The reader has the
// work open and asks about it ("Explain it simply"), so its words are handed over rather than
// searched for: a question that names no subject finds nothing, and a search returns only the
// passages nearest the question, never the work.

import type { Row } from "../../_shared/db.ts";
import { AiError } from "../errors.ts";
import { creditLine, documentMeta, textPassages } from "./catalog-reader.ts";
import { serviceDb } from "./db.ts";
import type { LibraryPassage } from "./search.ts";

/**
 * The most of a work an answer is given, in characters: about fifteen thousand tokens, which holds
 * every issue of the newsletter, nearly every article and most recordings whole.
 */
const WHOLE = 60_000;
/** How much of a longer work's opening is given, which says what it is about; the rest is searched. */
const OPENING = 12_000;

export interface WorkText {
  title: string;
  /** Its passages in the work's own order. */
  passages: LibraryPassage[];
  /** Whether they are all of it. */
  whole: boolean;
}

type WorkRow = Row<"library_works"> & {
  library_work_authors: Parameters<typeof creditLine>[0];
  ai_sources: { kind: string; enabled: boolean } | null;
  library_shelves: {
    slug: string;
    ai_enabled: boolean;
    parent: { slug: string; ai_enabled: boolean } | null;
  } | null;
};

/**
 * A work's text, or null where it has none to give or an editor has turned its source, shelf or
 * document off. The caller has settled that the reader may read the work (`chatContext`). Read from
 * the index where the work is in it, and from the Library itself where it is not yet: an article
 * published within the hour is one a reader may already have open.
 */
export async function workText(id: string, signal: AbortSignal): Promise<WorkText | null> {
  const db = serviceDb();
  const [found, indexed] = await Promise.all([
    db
      .from("library_works")
      .select(
        "*, library_work_authors(position, role, library_authors(name)), ai_sources(kind, enabled), library_shelves(slug, ai_enabled, parent:parent_id(slug, ai_enabled))",
      )
      .eq("id", id)
      .eq("status", "published")
      .eq("ai_allowed", true)
      .abortSignal(signal)
      .maybeSingle(),
    db
      .from("ai_documents")
      .select("id, key, title, url, meta, enabled, content_hash")
      .eq("library_work_id", id)
      .limit(1)
      .abortSignal(signal)
      .maybeSingle(),
  ]);
  if (found.error) throw new AiError("upstream", `work: ${found.error.message}`);
  if (indexed.error) throw new AiError("upstream", `work document: ${indexed.error.message}`);
  const work = found.data as unknown as WorkRow | null;
  const document = indexed.data;
  const shelf = work?.library_shelves;
  if (!work || !work.ai_sources?.enabled || document?.enabled === false) return null;
  if (shelf && !(shelf.ai_enabled && (shelf.parent?.ai_enabled ?? true))) return null;

  const author = creditLine(work.library_work_authors);
  const shared = {
    source: work.source_id,
    kind: work.ai_sources.kind,
    public: work.access === "public",
    documentKey: document?.key ?? work.source_key,
    title: document?.title ?? work.title,
    url: document?.url ?? `/library/work/${work.slug}`,
    documentMeta: (document?.meta as Record<string, unknown>) ?? documentMeta(work, author),
    score: 1,
    section: shelf?.parent?.slug ?? shelf?.slug ?? null,
  };
  const passages: LibraryPassage[] = [];
  let room = WHOLE;
  let whole = true;
  /** Takes the next passage while there is room for it. */
  const take = (p: Pick<LibraryPassage, "id" | "locator" | "body" | "meta">) => {
    room -= p.body.length;
    if (room < 0) whole = false;
    else passages.push({ ...shared, ...p });
    return whole;
  };
  if (document?.content_hash) {
    // A page of rows at a time, so a book of two million characters is not read to be set aside.
    for (let after = -1; whole; ) {
      const { data, error } = await db
        .from("ai_passages")
        .select("id, position, locator, body, meta")
        .eq("document_id", document.id)
        .gt("position", after)
        .order("position")
        .limit(100)
        .abortSignal(signal);
      if (error) throw new AiError("upstream", `work passages: ${error.message}`);
      for (const p of data ?? [])
        if (!take({ ...p, meta: (p.meta as Record<string, unknown>) ?? {} })) break;
      if ((data ?? []).length < 100) break;
      after = data?.at(-1)?.position ?? after;
    }
  } else if (!work.domain_ref) {
    for (const [i, p] of (await textPassages(db, work, author, signal)).entries())
      if (
        !take({ id: `${work.id}:${i}`, locator: p.locator ?? "", body: p.body, meta: p.meta ?? {} })
      )
        break;
  }
  if (!passages.length) return null;
  if (!whole) {
    let given = 0;
    const end = passages.findIndex((p) => {
      given += p.body.length;
      return given > OPENING;
    });
    if (end > 0) passages.length = end;
  }
  // The editors' note is for the work, so it stands once, at its head.
  const [first] = passages;
  if (first && work.ai_preface) first.preface = work.ai_preface;
  return { title: work.title, passages, whole };
}
