// AI positions (docs/Features/ai-positions.md) as the service reads them: the approved statements
// of what a Library work explicitly teaches, each with the quotes that still match the work's
// text, searched by meaning and by words as the passages are, and given to Claude as passages of
// their own, numbered first, so an answer starts from reviewed material and cites it as it cites
// anything else. The index run embeds the approved statements whose words changed since.
import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { sha256Hex } from "../../_shared/hash.ts";
import { AiError } from "../errors.ts";
import { serviceDb } from "./db.ts";
import { asVector, EMBED_BATCH, EMBEDDING_MODEL, embed } from "./embed.ts";
import { type LibraryPassage, vectorFor } from "./search.ts";

export interface PositionQuote {
  quote: string;
  location: string;
  part: number;
  voice: "khalifa" | "quran" | "other";
}

export interface PositionHit {
  id: string;
  statement: string;
  voice: string;
  work: {
    id: string;
    slug: string;
    title: string;
    format: string;
    author: string;
    /** The Quran document the work stands for, when it does: its key and number. */
    ref: { kind?: string; key?: string; number?: number } | null;
  };
  section: string | null;
  score: number;
  evidence: PositionQuote[];
}

export interface PositionSearchOptions {
  count?: number;
  sections?: string[];
  includePrivate?: boolean;
  work?: string;
  /** The question as a vector, when the caller has it; words alone without it. */
  vector?: string | null;
  signal?: AbortSignal;
}

interface Row {
  position_id: string;
  statement: string;
  voice: string;
  work_id: string;
  work_slug: string;
  work_title: string;
  work_format: string;
  work_author: string | null;
  section_slug: string | null;
  work_ref: Record<string, unknown> | null;
  score: number;
  evidence: PositionQuote[] | null;
}

/** The approved positions that bear on a question, best first. */
export async function searchPositions(
  query: string,
  options: PositionSearchOptions = {},
): Promise<PositionHit[]> {
  // The question's vector is the search's own unless the caller has it: a question the
  // passages were just searched for is remembered, so this costs no second embedding.
  const vector =
    options.vector === undefined ? await vectorFor(query, options.signal) : options.vector;
  const search = serviceDb().rpc("search_ai_positions", {
    p_query: query,
    ...(vector ? { p_query_embedding: vector } : {}),
    p_match_count: options.count ?? 6,
    ...(options.sections?.length ? { p_only_sections: options.sections } : {}),
    p_include_private: options.includePrivate ?? false,
    ...(options.work ? { p_only_work: options.work } : {}),
  });
  const { data, error } = await (options.signal ? search.abortSignal(options.signal) : search);
  if (error) throw new AiError("upstream", `positions search: ${error.message}`);
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.position_id,
    statement: r.statement,
    voice: r.voice,
    work: {
      id: r.work_id,
      slug: r.work_slug,
      title: r.work_title,
      format: r.work_format,
      author: r.work_author ?? "",
      ref: (r.work_ref as PositionHit["work"]["ref"]) ?? null,
    },
    section: r.section_slug,
    score: r.score,
    evidence: r.evidence ?? [],
  }));
}

/** Whose words a quote is, as the block says it. */
const VOICE: Record<PositionQuote["voice"], string> = {
  khalifa: "his words",
  quran: "a verse he cites",
  other: "another voice",
};

/**
 * Whose words a quote is in a work that is not his own: the newsletter's articles are his and
 * others', often unsigned, so a quote there is the newsletter's unless it is scripture, and an
 * answer credits the newsletter by its issue, never him, for it.
 */
const VOICE_IN_OTHERS: Record<PositionQuote["voice"], string> = {
  khalifa: "the newsletter's words, in his name",
  quran: "a verse it cites",
  other: "the newsletter's words",
};

/**
 * A position as a passage: the statement, then each quote with where it sits in the work and
 * whose words it is. Its citation resolves to the work and the first quote's place, as a
 * passage's does, through the same source shapes.
 */
export function positionPassage(p: PositionHit): LibraryPassage {
  const first = p.evidence[0];
  const his = p.work.format !== "newsletter";
  const quotes = p.evidence
    .map(
      (e) => `"${e.quote}" (${e.location}, ${(his ? VOICE : VOICE_IN_OTHERS)[e.voice] ?? e.voice})`,
    )
    .join("\n");
  return {
    id: `position:${p.id}`,
    source: "positions",
    kind: "positions",
    public: true,
    documentKey: p.work.slug,
    title: p.work.title,
    url: null,
    locator: first?.location ?? "",
    body: quotes ? `${p.statement}\n\nThe words that establish it:\n${quotes}` : p.statement,
    meta: { position: first?.part ?? 0, voice: p.voice },
    documentMeta: {
      library_work: p.work.id,
      slug: p.work.slug,
      author: p.work.author,
      format: p.work.format,
      ...(p.work.ref?.kind === "document" ? { number: p.work.ref.number ?? 0 } : {}),
    },
    score: p.score,
    section: p.section,
  };
}

/**
 * Embeds the approved positions whose statement is new or changed since it was last embedded, or
 * every one with `force`, so the search finds them by meaning. Answers how many were embedded.
 */
export async function indexPositions(
  db: Db,
  options: { force?: boolean; signal?: AbortSignal; log?: (line: string) => void } = {},
): Promise<number> {
  const rows = await everyRow(
    (from, to) =>
      db
        .from("ai_positions")
        .select("id,statement,ai_position_vectors(statement_hash,embedding_model)")
        .eq("state", "approved")
        .order("id")
        .range(from, to),
    "approved positions",
  );
  const stale: Array<{ id: string; statement: string; hash: string }> = [];
  for (const r of rows) {
    const h = await sha256Hex(r.statement);
    const v = r.ai_position_vectors as { statement_hash: string; embedding_model: string } | null;
    if (!options.force && v && v.statement_hash === h && v.embedding_model === EMBEDDING_MODEL)
      continue;
    stale.push({ id: r.id, statement: r.statement, hash: h });
  }
  let embedded = 0;
  for (let i = 0; i < stale.length; i += EMBED_BATCH) {
    if (options.signal?.aborted) break;
    const batch = stale.slice(i, i + EMBED_BATCH);
    const vectors = await embed(
      batch.map((p) => p.statement),
      options.signal,
    );
    const { error } = await db.from("ai_position_vectors").upsert(
      batch.map((p, j) => ({
        position_id: p.id,
        statement_hash: p.hash,
        embedding: asVector(vectors[j] ?? []),
        embedding_model: EMBEDDING_MODEL,
        embedded_at: new Date().toISOString(),
      })),
      { onConflict: "position_id" },
    );
    if (error) throw new Error(`positions: ${error.message}`);
    embedded += batch.length;
    options.log?.(`positions: ${embedded} of ${stale.length} embedded`);
  }
  return embedded;
}
