// What `pnpm db ai:write` shares: the Quran and the documents as one text, Claude asked once and
// in batches, a pool that tries a failed item again, and the SQL file a run leaves for pnpm db
// prod:run. A run only reads the database; what it writes goes into the files under
// packages/db/.written, which nothing reads until someone runs them. A run is held to a ceiling in
// dollars (`--max-dollars`): the Anthropic limit is the organization's, so a run that spent it
// would take the live SubmissionAI down with it.

import type { AiPromptId } from "../../_shared/contract/index.ts";
import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { env } from "../../_shared/env.ts";
import { blockText } from "../library/sources.ts";
import { priceOf } from "../models.ts";
import { holdPrompts, loadPrompts, promptsNow } from "../prompts.ts";
import { quiet, ReplyBuilder, sseEvents } from "../stream.ts";

/** Where a run keeps what it wrote: one folder a kind, outside git. */
export const OUT = new URL("../../../../.written/", import.meta.url);

export async function folder(name: string): Promise<URL> {
  const dir = new URL(`${name}/`, OUT);
  await Deno.mkdir(dir, { recursive: true });
  return dir;
}

/** The lines of a JSONL file already written, or none. */
export async function readLines<T>(file: URL): Promise<T[]> {
  try {
    return (await Deno.readTextFile(file))
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as T);
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return [];
    throw error;
  }
}

export const appendLine = (file: URL, value: unknown) =>
  Deno.writeTextFile(file, `${JSON.stringify(value)}\n`, { append: true });

export interface Sura {
  number: number;
  title: string;
  verses: number;
  /** The sura as Claude reads it: each verse by its key, its headings and its footnotes. */
  text: string;
}

/** The footnote marker the translation sets after a word; the footnote itself is listed apart. */
const MARK = /±/g;

/** Each verse of the translation by its key, as a page's quotations are checked against. */
export async function readVerses(db: Db): Promise<Map<string, string>> {
  const verses = await everyRow((a, b) =>
    db.from("quran_verses").select("verse_id, english").order("verse_index").range(a, b),
  );
  return new Map(verses.map((v) => [v.verse_id, v.english.replace(MARK, "")]));
}

/** The Quran in Dr. Khalifa's translation, sura by sura, with headings and footnotes. */
export async function readQuran(db: Db): Promise<Sura[]> {
  const [chapters, verses, headings, footnotes] = await Promise.all([
    everyRow((a, b) =>
      db
        .from("quran_chapters")
        .select("chapter_number, verse_count, title_english")
        .order("chapter_number")
        .range(a, b),
    ),
    everyRow((a, b) =>
      db
        .from("quran_verses")
        .select("verse_id, chapter_number, verse_number, english")
        .order("verse_index")
        .range(a, b),
    ),
    everyRow((a, b) => db.from("quran_subtitles").select("verse_id, english").range(a, b)),
    everyRow((a, b) => db.from("quran_footnotes").select("verse_id, english").range(a, b)),
  ]);
  const headingOf = new Map(headings.map((h) => [h.verse_id, h.english]));
  const noteOf = new Map(
    footnotes.map((f) => [
      f.verse_id,
      f.english.replace(MARK, "").replace(/^\d+:\d+(-\d+)?\s*/, ""),
    ]),
  );
  return chapters.map((c) => {
    const lines = [`Sura ${c.chapter_number}: ${c.title_english}`];
    for (const v of verses) {
      if (v.chapter_number !== c.chapter_number) continue;
      const heading = headingOf.get(v.verse_id);
      if (heading) lines.push(`[Heading: ${heading}]`);
      // The basmalah that opens a sura has no number of its own.
      lines.push(
        `${v.verse_number === 0 ? "(Basmalah)" : v.verse_id} ${v.english.replace(MARK, "")}`,
      );
      const note = noteOf.get(v.verse_id);
      if (note) lines.push(`[Footnote to ${v.verse_id}: ${note}]`);
    }
    return {
      number: c.chapter_number,
      title: c.title_english,
      verses: c.verse_count,
      text: lines.join("\n"),
    };
  });
}

export interface Document {
  key: string;
  /** 0 for the introduction. */
  number: number;
  title: string;
  text: string;
}

/** The introduction and the appendices, each as one text in reading order. */
export async function readDocuments(db: Db): Promise<Document[]> {
  const { data: docs, error } = await db
    .from("quran_documents")
    .select("key, appendix_number, title")
    .order("position");
  if (error) throw new Error(error.message);
  const out: Document[] = [];
  for (const d of docs ?? []) {
    const blocks = await everyRow((a, b) =>
      db
        .from("quran_document_blocks")
        .select("kind, content")
        .eq("document", d.key)
        .order("position")
        .range(a, b),
    );
    const number = d.appendix_number ?? 0;
    out.push({
      key: d.key,
      number,
      title: number === 0 ? "Introduction" : `Appendix ${number}, ${d.title}`,
      text: blocks
        .map((b) => blockText({ kind: b.kind, ...(b.content as Record<string, unknown>) }))
        .filter((t) => t.trim())
        .join("\n\n"),
    });
  }
  return out;
}

/** A run's ceiling unless `--max-dollars` names another. */
export const DEFAULT_MAX_DOLLARS = 5;

/**
 * What a run spent, in tokens, by model, and what that comes to at the list price, held to a
 * ceiling: once past it, no new request starts (`ask` refuses and `pool` starts no new item).
 * Requests already under way finish, so a run can end a little past it.
 */
export class Tally {
  private readonly by = new Map<
    string,
    { input: number; output: number; read: number; write: number }
  >();

  constructor(readonly maxDollars = DEFAULT_MAX_DOLLARS) {}

  /** Whether the run has spent its ceiling. */
  spent(): boolean {
    return this.dollars() >= this.maxDollars;
  }

  /** Whether `dollars` more stays within the ceiling. */
  affords(dollars: number): boolean {
    return this.dollars() + dollars <= this.maxDollars;
  }

  /** Throws once the ceiling is spent, before a request that would add to it. */
  hold() {
    if (this.spent()) throw new CeilingReached(this);
  }

  add(model: string, usage: Record<string, unknown> | undefined, batch = false) {
    const t = this.by.get(model) ?? { input: 0, output: 0, read: 0, write: 0 };
    const n = (k: string) => (typeof usage?.[k] === "number" ? (usage[k] as number) : 0);
    // A batch costs half, counted here as half the tokens so one price list serves both.
    const f = batch ? 0.5 : 1;
    t.input += n("input_tokens") * f;
    t.output += n("output_tokens") * f;
    t.read += n("cache_read_input_tokens") * f;
    t.write += n("cache_creation_input_tokens") * f;
    this.by.set(model, t);
  }

  /** Dollars at the list price per million tokens. */
  dollars(): number {
    let sum = 0;
    for (const [model, t] of this.by) {
      const [inp, out] = priceOf(model);
      sum += (t.input * inp + t.output * out + t.read * inp * 0.1 + t.write * inp * 1.25) / 1e6;
    }
    return sum;
  }

  toString() {
    return `$${this.dollars().toFixed(2)} (${[...this.by]
      .map(
        ([m, t]) =>
          `${m}: ${Math.round(t.input / 1000)}k in, ${Math.round(t.output / 1000)}k out, ${Math.round(t.read / 1000)}k cached`,
      )
      .join("; ")})`;
  }
}

/** A run stopped at its ceiling: not a failure of the item that met it. */
export class CeilingReached extends Error {
  constructor(tally: Tally, detail?: string) {
    super(
      `stopped at the ceiling of $${tally.maxDollars.toFixed(2)} (--max-dollars): spent ${tally}${detail ? `; ${detail}` : ""}`,
    );
  }
}

export { WRITER } from "../models.ts";

const headers = (beta?: string) => ({
  "x-api-key": env("ANTHROPIC_API_KEY"),
  "anthropic-version": "2023-06-01",
  "content-type": "application/json",
  ...(beta ? { "anthropic-beta": beta } : {}),
});

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * How long a request may wait for Claude to begin or, once its reply streams, go without a word.
 * A run is left unattended for hours; a connection that stalls would otherwise hold it for good.
 */
const IDLE_MS = 120_000;

/**
 * One request to Claude, streamed so a long think is bounded by its silences rather than by its
 * length, and its text. A busy or failing API is tried again a few times; a decline is an error.
 */
export async function ask(
  body: Record<string, unknown>,
  tally: Tally,
): Promise<{ text: string; stop: string | null }> {
  for (let attempt = 0; ; attempt++) {
    tally.hold();
    const idle = quiet(IDLE_MS);
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ ...body, stream: true }),
        signal: idle.signal,
      });
      if ((res.status === 429 || res.status >= 500) && attempt < 5) {
        await res.body?.cancel();
        // The wait before the next attempt is not a silence of Claude's.
        idle.stop();
        await pause(
          Math.max(Number(res.headers.get("retry-after")) * 1000 || 0, 5000 * 2 ** attempt),
        );
        continue;
      }
      if (!res.ok || !res.body)
        throw new Error(`Claude answered ${res.status}: ${await res.text()}`);
      const built = new ReplyBuilder();
      let usage: Record<string, unknown> = {};
      for await (const event of sseEvents(res.body)) {
        idle.touch();
        built.add(event);
        if (event.type === "message_start")
          usage = { ...usage, ...((event.message as { usage?: object })?.usage ?? {}) };
        if (event.type === "message_delta")
          usage = { ...usage, ...((event.usage as object) ?? {}) };
      }
      tally.add(String(body.model), usage);
      if (built.stopReason === "refusal") throw new Error("Claude declined");
      const text = built.content
        .filter((b) => b.type === "text")
        .map((b) => String(b.text ?? ""))
        .join("")
        .trim();
      return { text, stop: built.stopReason };
    } finally {
      idle.stop();
    }
  }
}

/** JSON a model wrote as its whole answer, read past a code fence it may have put around it. */
export function readJson<T>(text: string): T {
  const bare = text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  return JSON.parse(bare) as T;
}

export interface BatchRequest {
  custom_id: string;
  params: Record<string, unknown>;
}

/** Sends a batch and answers its id. */
/**
 * The batches a writer still has out. A sweep whose every batch is collected is over, so when
 * work is still pending (a work, a verse or a topic added since), its record is cleared and that
 * work goes as a new sweep. A writer sent only while it had no batches on record, so a finished
 * sweep left every later item unwritten and wrote the old SQL again (2026-10-29).
 */
export async function batchesOut(
  dir: URL,
  batches: string[],
  pending: number,
  files: {
    read: (file: URL) => Promise<string>;
    write: (file: URL, text: string) => Promise<void>;
  } = { read: Deno.readTextFile, write: Deno.writeTextFile },
): Promise<string[]> {
  if (!batches.length || !pending) return batches;
  let collected: string[] = [];
  try {
    collected = JSON.parse(await files.read(new URL("collected.json", dir)));
  } catch {
    // none collected yet
  }
  if (batches.some((id) => !collected.includes(id))) return batches;
  await files.write(new URL("batches.json", dir), "[]");
  await files.write(new URL("collected.json", dir), "[]");
  return [];
}

export async function sendBatch(requests: BatchRequest[]): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages/batches", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ requests }),
  });
  if (!res.ok) throw new Error(`batch not sent: ${res.status}: ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

export interface BatchStatus {
  id: string;
  processing_status: "in_progress" | "canceling" | "ended";
  request_counts: Record<string, number>;
  results_url: string | null;
}

export async function batchStatus(id: string): Promise<BatchStatus> {
  const res = await fetch(`https://api.anthropic.com/v1/messages/batches/${id}`, {
    headers: headers(),
  });
  if (!res.ok) throw new Error(`batch ${id}: ${res.status}: ${await res.text()}`);
  return (await res.json()) as BatchStatus;
}

export interface BatchResult {
  custom_id: string;
  result: {
    type: "succeeded" | "errored" | "canceled" | "expired";
    message?: {
      model: string;
      content: Array<{ type: string; text?: string }>;
      stop_reason: string | null;
      usage: Record<string, unknown>;
    };
    error?: unknown;
  };
}

/** An ended batch's results, one a request, in no particular order. */
export async function batchResults(status: BatchStatus): Promise<BatchResult[]> {
  if (!status.results_url) throw new Error(`batch ${status.id} has no results yet`);
  const res = await fetch(status.results_url, { headers: headers() });
  if (!res.ok) throw new Error(`results of ${status.id}: ${res.status}: ${await res.text()}`);
  return (await res.text())
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as BatchResult);
}

/**
 * Runs `work` over the items, `width` at a time, trying an item that fails twice more after a
 * wait. An item that still fails is reported and left for the next run, which skips the done.
 * Once the tally passes its ceiling no item starts and none is tried again: what is left waits
 * for the next run.
 */
export async function pool<T>(
  items: T[],
  width: number,
  work: (item: T) => Promise<void>,
  name: (item: T) => string,
  tally: Tally,
): Promise<string[]> {
  const failed: string[] = [];
  let next = 0;
  let done = 0;
  let stopped = false;
  const lane = async () => {
    for (;;) {
      if (tally.spent()) stopped = true;
      if (stopped) return;
      const at = next++;
      if (at >= items.length) return;
      const item = items[at] as T;
      for (let attempt = 0; ; attempt++) {
        try {
          await work(item);
          break;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          // Stopped at the ceiling, the item is left undone for the next run, not failed.
          if (error instanceof CeilingReached || tally.spent()) {
            stopped = true;
            return;
          }
          if (attempt >= 2) {
            console.error(`${name(item)}: failed: ${message.slice(0, 300)}`);
            failed.push(name(item));
            break;
          }
          console.warn(`${name(item)}: ${message.slice(0, 200)}; trying again`);
          await pause(20_000 * (attempt + 1));
        }
      }
      done++;
      if (done % 10 === 0 || done === items.length) console.log(`${done} of ${items.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, lane));
  if (stopped)
    console.warn(
      `stopped at the ceiling: spent ${tally}; ${items.length - done} of ${items.length} left for the next run`,
    );
  return failed;
}

/**
 * The SQL file a run leaves: one statement a row, as one content edit named for the change log.
 * pnpm db prod:run runs it in one transaction, so `set local` names every row it touches.
 */
export async function writeSql(file: URL, about: string, statements: string[]) {
  await Deno.writeTextFile(
    file,
    [
      `-- ${about}`,
      "-- Written by pnpm db ai:write. Run with pnpm db prod:run, then pnpm db prod:revalidate.",
      "set local ws.actor = 'pnpm db ai:write';",
      ...statements,
      "",
    ].join("\n"),
  );
}

/**
 * Prompt bodies to write under in place of the database's: a change tried before it is live. The
 * file is the one `--prompts=<file>` named, which ai-write.sh copies in.
 */
export async function readDraft(): Promise<Partial<Record<AiPromptId, string>>> {
  const file = new URL("prompts-draft.json", await folder("eval"));
  const draft = JSON.parse(await Deno.readTextFile(file)) as Record<string, unknown>;
  const known = Object.keys(promptsNow());
  const wrong = Object.entries(draft)
    .filter(([id, body]) => !known.includes(id) || typeof body !== "string" || !body.trim())
    .map(([id]) => id);
  if (wrong.length || !Object.keys(draft).length)
    throw new Error(
      `The draft must give text for prompts of ours and nothing else${wrong.length ? `: not ${wrong.join(", ")}` : ""}. The prompts are ${known.join(", ")}.`,
    );
  return draft as Partial<Record<AiPromptId, string>>;
}

/**
 * Holds the prompts for the whole run: the database's rows as they are now, with the draft's
 * bodies over them when one was asked for. An edit on the dashboard while a run is under way
 * would otherwise reach its later answers. Returns the prompts the draft changed.
 */
export async function holdPromptsFor(draft: boolean): Promise<string[]> {
  await loadPrompts(new AbortController().signal);
  const bodies = draft ? await readDraft() : {};
  holdPrompts({ ...promptsNow(), ...bodies });
  return Object.keys(bodies).sort();
}
