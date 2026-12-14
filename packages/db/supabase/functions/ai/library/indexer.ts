// The indexer: brings the library tables up to date with the sources. Each run walks every enabled
// source, and for each document compares a hash of everything it would write with the one
// stored. An unchanged document costs nothing but the read; a changed one has only the passages
// whose text changed embedded again, and the rest rewritten without a vector; a document its
// source no longer has is removed. So a run can happen as often as the schedule likes, and adding
// a file is followed by its passages at the next run.

import { type Db, everyRow, json } from "../../_shared/db.ts";
import { sha256Hex } from "../../_shared/hash.ts";
import { warn } from "../../_shared/log.ts";
import { catalogReader } from "./catalog-reader.ts";
import { asVector, EMBED_BATCH, EMBEDDING_MODEL, embed } from "./embed.ts";
import { indexPositions } from "./positions.ts";
import type { DocumentInput, PassageInput, Reader, Source } from "./sources.ts";

export interface IndexOptions {
  /** Source stand-in for isolated tests. Production reads the catalog's works as they stand. */
  reader?: Reader;
  /** Only these sources; every enabled one when empty. */
  sources?: string[];
  /** Embed every passage again, changed or not. */
  force?: boolean;
  /** Also embed the approved positions (positions.ts): the cron run does, a test of a source does not. */
  positions?: boolean;
  /** Progress lines, for the terminal. */
  log?: (line: string) => void;
  /**
   * The run's deadline. Once it passes, the document in hand finishes, and every source and
   * document after it is recorded as not reached rather than started. Only the decision to start
   * is held to it: a document's own requests keep their own timeouts.
   */
  signal?: AbortSignal;
}

export interface IndexResult {
  sources: string[];
  documentsSeen: number;
  documentsChanged: number;
  documentsRemoved: number;
  passagesEmbedded: number;
  /** The approved positions embedded for the search, new or changed since the last run. */
  positionsEmbedded: number;
  /** One line per document or source that failed; the run goes on without it. */
  failures: string[];
  /**
   * How many of the failures were single documents, so a run that indexed everything else is
   * told from one that stopped a source.
   */
  documentsFailed: number;
}

interface Stored {
  id: string;
  content_hash: string;
  meta: Record<string, unknown>;
  last_error: string | null;
}

interface StoredPassage {
  position: number;
  content_hash: string;
  embedding_model: string | null;
  locator: string;
  quality: number;
  meta: Record<string, unknown>;
  context: string;
}

/** What is said to the embedding model for a passage: its context, then its text. */
const embedText = (p: PassageInput) => (p.context ? `${p.context}\n\n${p.body}` : p.body);

const quality = (p: PassageInput) => p.quality ?? 1;

/** JSON with its keys in order at every depth, so two equal objects read the same however built. */
function canon(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canon).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value as Record<string, unknown>).sort();
    return `{${keys
      .map((k) => `${JSON.stringify(k)}:${canon((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const sameQuality = (a: number, b: number) => Math.abs(a - b) < 1e-6;

const WRITE_BATCH = 200;

/** The rows a read or a returning write gave, or its error as a thrown one saying what failed. */
async function must<T>(
  q: PromiseLike<{ data: T[] | null; error: { message: string } | null; status?: number }>,
  what: string,
): Promise<T[]> {
  const { data, error, status } = await q;
  // A proxy's error page has no body, so the message is empty; the status still says something.
  if (error)
    throw new Error(`${what}: ${error.message || `HTTP ${status ?? "error"} with no body`}`);
  return data ?? [];
}

/**
 * A passage's hash is of what the embedding model was told, and nothing else: it says whether the
 * vector is still right. Its locator, quality and meta are compared with the stored row directly,
 * so correcting a link or a score rewrites the row without buying a vector.
 */
const passageHash = (p: PassageInput) => sha256Hex(embedText(p));

/**
 * A document's hash is of everything a run would write for it: its title, address and meta, and
 * each passage's locator, quality, meta and text. A change to any of them is a changed document;
 * which passages then need a vector is decided passage by passage.
 */
/**
 * How a run cuts and writes passages: bumped when a column joins the row (the context,
 * once) or a reader cuts its material anew (a verse and its footnote apart, the same day),
 * so every document is read once more, past its fingerprint, and what changed is rewritten or
 * embedded again.
 */
const ROW_VERSION = 3;

const documentHash = (input: DocumentInput, passages: PassageInput[]) =>
  sha256Hex(
    canon({
      version: ROW_VERSION,
      title: input.title,
      url: input.url ?? null,
      meta: input.meta ?? {},
      passages: passages.map((p) => [p.locator, quality(p), p.meta ?? {}, embedText(p)]),
    }),
  );

/** Writes one document that changed: embeds what has new text, rewrites what has new details. */
async function writeDocument(
  db: Db,
  source: Source,
  input: DocumentInput,
  passages: PassageInput[],
  contentHash: string,
  stored: Stored | undefined,
  options: IndexOptions,
): Promise<number> {
  // The row exists before its passages do, so a failure has somewhere to be recorded. Its hash is
  // cleared as the rewrite begins and written again last, with the passages all in: a document
  // with no hash is being written or was left unfinished, which the searches leave out, so a run
  // that dies halfway never serves old passages beside new ones, and the next run, finding no
  // hash, writes it again, embedding only what the dead run had not.
  const [doc] = await must(
    db
      .from("ai_documents")
      .upsert(
        {
          source_id: source.id,
          key: input.key,
          title: input.title,
          url: input.url ?? null,
          meta: json(stored?.meta ?? input.meta ?? {}),
          content_hash: "",
        },
        { onConflict: "source_id,key" },
      )
      .select("id"),
    `document ${input.key}`,
  );
  const id = (doc as { id: string }).id;

  const hashes = await Promise.all(passages.map(passageHash));
  const existing = new Map(
    (
      await everyRow(
        (from, to) =>
          db
            .from("ai_passages")
            .select("position,content_hash,embedding_model,locator,quality,meta,context")
            .eq("document_id", id)
            .order("position")
            .range(from, to),
        `passages of ${input.key}`,
      )
    ).map((r) => [r.position, r as unknown as StoredPassage]),
  );

  const rowOf = (p: PassageInput, position: number, h: string) => ({
    document_id: id,
    position,
    body: p.body,
    context: p.context ?? "",
    locator: p.locator,
    meta: json(p.meta ?? {}),
    quality: quality(p),
    content_hash: h,
  });

  // Every passage is one of three: its text is new, so it is embedded and written whole; only its
  // details changed, so it is written without a vector; or it is as stored, and left alone.
  const toEmbed: Array<{ p: PassageInput; position: number; h: string }> = [];
  const toRewrite: Array<ReturnType<typeof rowOf>> = [];
  passages.forEach((p, position) => {
    const h = hashes[position] ?? "";
    const e = existing.get(position);
    const embedded = e && e.embedding_model === EMBEDDING_MODEL && e.content_hash === h;
    if (options.force || !e || !embedded) {
      toEmbed.push({ p, position, h });
      return;
    }
    const same =
      e.content_hash === h &&
      e.locator === p.locator &&
      (e.context ?? "") === (p.context ?? "") &&
      sameQuality(Number(e.quality), quality(p)) &&
      canon(e.meta ?? {}) === canon(p.meta ?? {});
    if (!same) toRewrite.push(rowOf(p, position, h));
  });

  for (let i = 0; i < toEmbed.length; i += EMBED_BATCH) {
    const batch = toEmbed.slice(i, i + EMBED_BATCH);
    const vectors = await embed(batch.map(({ p }) => embedText(p)));
    const rows = batch.map(({ p, position, h }, j) => ({
      ...rowOf(p, position, h),
      embedding: asVector(vectors[j] ?? []),
      embedding_model: EMBEDDING_MODEL,
    }));
    for (let k = 0; k < rows.length; k += WRITE_BATCH) {
      await must(
        db
          .from("ai_passages")
          .upsert(rows.slice(k, k + WRITE_BATCH), { onConflict: "document_id,position" }),
        `passages of ${input.key}`,
      );
    }
  }
  // An upsert sets the columns it carries and no other, so the vector stays.
  for (let k = 0; k < toRewrite.length; k += WRITE_BATCH) {
    await must(
      db
        .from("ai_passages")
        .upsert(toRewrite.slice(k, k + WRITE_BATCH), { onConflict: "document_id,position" }),
      `passages of ${input.key}`,
    );
  }
  await must(
    db.from("ai_passages").delete().eq("document_id", id).gte("position", passages.length),
    `trimming ${input.key}`,
  );
  await must(
    db
      .from("ai_documents")
      .update({
        ...(typeof input.meta?.library_work === "string"
          ? { library_work_id: input.meta.library_work }
          : {}),
        title: input.title,
        url: input.url ?? null,
        meta: json({
          ...(input.meta ?? {}),
          embedding_model: EMBEDDING_MODEL,
          row_version: ROW_VERSION,
          ...(input.fingerprint ? { fingerprint: input.fingerprint } : {}),
        }),
        content_hash: contentHash,
        passage_count: passages.length,
        indexed_at: new Date().toISOString(),
        last_error: null,
        last_error_at: null,
      })
      .eq("id", id),
    `document ${input.key}`,
  );
  return toEmbed.length;
}

/**
 * Keeps a document's failure on its row, where the dashboard shows it. A document never written
 * gets a row with no passages and no hash, so the failure is visible and the next run tries again.
 * The hash is left as the row has it: whole passages under their own hash when the failure came
 * before any was rewritten, none when a rewrite had begun, so a half-written document is never
 * marked finished again.
 */
async function noteFailure(
  db: Db,
  source: Source,
  input: DocumentInput,
  stored: Stored | undefined,
  message: string,
) {
  const failure = {
    title: input.title,
    url: input.url ?? null,
    meta: json(stored?.meta ?? input.meta ?? {}),
    last_error: message.slice(0, 2000),
    last_error_at: new Date().toISOString(),
  };
  const updated = await db
    .from("ai_documents")
    .update(failure)
    .eq("source_id", source.id)
    .eq("key", input.key)
    .select("id");
  if (!updated.error && updated.data?.length) return;
  const { error } = await db
    .from("ai_documents")
    .upsert(
      { ...failure, source_id: source.id, key: input.key, content_hash: "" },
      { onConflict: "source_id,key" },
    );
  if (error) warn("ai index: the failure was not recorded", `${input.key}: ${error.message}`);
}

/** A document skipped as unchanged still loses an error a past run left on it. */
async function clearFailure(db: Db, stored: Stored) {
  const { error } = await db
    .from("ai_documents")
    .update({ last_error: null, last_error_at: null })
    .eq("id", stored.id);
  if (error) warn("ai index: the cleared failure was not recorded", error.message);
}

const DEADLINE = "the run's deadline passed";

/** Indexes one source. Throws only when the source itself cannot be walked. */
async function indexSource(db: Db, source: Source, options: IndexOptions, result: IndexResult) {
  const read = options.reader ?? catalogReader;
  const log = options.log ?? (() => {});
  const stored = new Map<string, Stored>(
    (
      await everyRow(
        (from, to) =>
          db
            .from("ai_documents")
            .select("id,key,content_hash,meta,last_error")
            .eq("source_id", source.id)
            .order("id")
            .range(from, to),
        `documents of ${source.id}`,
      )
    ).map((d) => [d.key, d as unknown as Stored]),
  );
  const seen = new Set<string>();
  let changed = 0;
  let embedded = 0;
  for await (const input of read(db, source, options.signal)) {
    // Past the deadline nothing more is started; the source's removals wait for a run that saw
    // every document, so a document not reached is never taken for one that is gone.
    if (options.signal?.aborted) throw new Error(`${DEADLINE} at ${input.key}`);
    seen.add(input.key);
    result.documentsSeen++;
    const before = stored.get(input.key);
    const current = before?.meta?.embedding_model === EMBEDDING_MODEL;
    try {
      // A fingerprint is written with the hash once a document is whole, so one that matches
      // means the last run finished it and nothing it depends on has changed since.
      if (
        !options.force &&
        current &&
        input.fingerprint &&
        before?.meta?.fingerprint === input.fingerprint &&
        before.meta?.row_version === ROW_VERSION &&
        before.content_hash
      ) {
        if (before.last_error) await clearFailure(db, before);
        continue;
      }
      const passages = await input.passages();
      const contentHash = await documentHash(input, passages);
      if (!options.force && current && before?.content_hash === contentHash) {
        if (before.last_error) await clearFailure(db, before);
        continue;
      }
      const n = await writeDocument(db, source, input, passages, contentHash, before, options);
      changed++;
      embedded += n;
      log(`  ${source.id}: ${input.title} (${n} of ${passages.length} passages embedded)`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.failures.push(`${source.id}/${input.key}: ${message}`);
      result.documentsFailed++;
      log(`  ${source.id}: ${input.key} failed: ${message}`);
      await noteFailure(db, source, input, before, message);
    }
  }
  const gone = [...stored.entries()].filter(([key]) => !seen.has(key)).map(([, d]) => d.id);
  for (let i = 0; i < gone.length; i += WRITE_BATCH) {
    await must(
      db
        .from("ai_documents")
        .delete()
        .in("id", gone.slice(i, i + WRITE_BATCH)),
      `removing from ${source.id}`,
    );
  }
  result.documentsChanged += changed;
  result.documentsRemoved += gone.length;
  result.passagesEmbedded += embedded;
  log(
    `${source.id}: ${seen.size} documents, ${changed} changed, ${gone.length} removed, ${embedded} passages embedded`,
  );
}

/** Runs the indexer over the enabled sources, or the ones asked for. */
export async function indexLibrary(db: Db, options: IndexOptions = {}): Promise<IndexResult> {
  const all = await must(
    db.from("ai_sources").select("id,kind,settings,enabled").order("id"),
    "sources",
  );
  const asked = options.sources?.length ? new Set(options.sources) : null;
  const unknown = asked ? [...asked].filter((id) => !all.some((s) => s.id === id)) : [];
  if (unknown.length) throw new Error(`unknown source: ${unknown.join(", ")}`);
  const sources = (all as unknown as Array<Source & { enabled: boolean }>).filter((s) =>
    asked ? asked.has(s.id) : s.enabled,
  );
  const result: IndexResult = {
    sources: sources.map((s) => s.id),
    documentsSeen: 0,
    documentsChanged: 0,
    documentsRemoved: 0,
    passagesEmbedded: 0,
    positionsEmbedded: 0,
    failures: [],
    documentsFailed: 0,
  };
  for (const source of sources) {
    if (options.signal?.aborted) {
      result.failures.push(`${source.id}: not reached, ${DEADLINE}`);
      continue;
    }
    try {
      await indexSource(db, source, options, result);
    } catch (error) {
      result.failures.push(
        `${source.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      options.log?.(`${source.id} failed: ${String(error)}`);
    }
  }
  // The reviewed positions, after the sources: a run that reaches its deadline leaves them for
  // the next one, as it leaves a source.
  if (options.positions && !asked && !options.signal?.aborted) {
    try {
      result.positionsEmbedded = await indexPositions(db, {
        ...(options.force ? { force: true } : {}),
        ...(options.signal ? { signal: options.signal } : {}),
        ...(options.log ? { log: options.log } : {}),
      });
    } catch (error) {
      result.failures.push(`positions: ${error instanceof Error ? error.message : String(error)}`);
      options.log?.(`positions failed: ${String(error)}`);
    }
  }
  return result;
}
