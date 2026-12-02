// What the Library teaches on each topic (ai_topic_entries), written ahead from the topic's
// approved positions and their quotes: a few paragraphs that head the topic's page, by Opus
// through the Batch API, kept in .written/entries as written.jsonl and entries.sql, which loads
// them approved, seen at once; an admin holds back one brought to their attention. A topic with
// too few positions gets none.
import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { priceOf } from "../models.ts";
import { lit } from "../sql.ts";
import {
  appendLine,
  ask,
  type BatchRequest,
  batchesOut,
  batchResults,
  batchStatus,
  CeilingReached,
  folder,
  readJson,
  readLines,
  sendBatch,
  Tally,
  WRITER,
  writeSql,
} from "./common.ts";

/** The fewest approved positions a topic needs before an entry says anything. */
const LEAST = 3;
/** The most positions one entry reads, the works most represented first. */
const MOST = 80;
const PER_BATCH = 50;

interface Written {
  topic: string;
  entry: string;
  positions: number;
}

interface Position {
  statement: string;
  work: string;
  author: string;
  authority: string;
  quotes: Array<{ quote: string; voice: string }>;
}

interface Topic {
  id: string;
  title: string;
  positions: Position[];
}

const PROMPT = `You write the entry on a topic for WikiSubmission's Library, which gathers the works of Dr. Rashad Khalifa and the community that follows his translation of the Quran. The entry heads the topic's page, above the positions it is written from: each a statement a work of the Library explicitly supports, with the quotes that establish it and whose voice each quote is (khalifa: Dr. Khalifa's own words; quran: a verse he or a writer cites; other: another writer or speaker).
Write two to four short paragraphs, at most 320 words in all, in plain American English, present tense, saying what the Library teaches on the topic. Lead with the teaching itself, stated as what is so, commanded or taught ("God alone is to be worshiped", "The contact prayers are five a day"), with the verses it rests on where the positions give them; the message is the point, not the person. Never open the entry or a paragraph with Dr. Khalifa's name, and never frame a point as his teaching ("Dr. Khalifa teaches", "According to Dr. Khalifa"). Credit a point to the work that sets it out where that helps the reader ("Appendix 19 sets out", "the newsletter reports", "a 1987 sermon adds"), name him only where a quote's words must be his, and then rarely. Give what his own works set out before what the community's writing adds, then where the works qualify or differ. Rest on the positions given and nothing else: do not add teachings, verses or reasons they do not hold, and do not present a writer's words as his. Never give a position's number. Keep the terms the works use (God, the Quran, submission, the contact prayer, the messenger of the covenant). No dashes of any kind, no exclamation marks, no headings, no lists, no praise, and nothing about the Library or this entry itself. Answer with JSON: {"entry": "..."}.`;

const SCHEMA = {
  type: "object",
  properties: { entry: { type: "string" } },
  required: ["entry"],
  additionalProperties: false,
};

function request(t: Topic) {
  const lines = t.positions.map((p, i) => {
    const quotes = p.quotes.map((q) => `  [${q.voice}] ${q.quote}`).join("\n");
    const by =
      p.authority === "primary"
        ? "his own work"
        : `${p.authority}, by ${p.author || "the community"}`;
    return `${i + 1}. ${p.statement}\n  (${p.work}; ${by})\n${quotes}`;
  });
  return `Topic: ${t.title}\n\nPositions (${t.positions.length}):\n\n${lines.join("\n\n")}`;
}

function params(t: Topic) {
  return {
    model: WRITER,
    // The writer always thinks, and its thinking spends from this before the entry: at 900 most
    // answers stopped before their JSON closed and were dropped as unfit (147 of 176, 2026-11-17).
    max_tokens: 6000,
    system: PROMPT,
    messages: [{ role: "user", content: request(t) }],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
  };
}

function mostDollars(p: ReturnType<typeof params>): number {
  const [input, output] = priceOf(p.model);
  const tokens = JSON.stringify(p).length / 4;
  return ((tokens * input + p.max_tokens * output) / 1e6) * 0.5;
}

const DASHES = new RegExp(`\\s*[${String.fromCharCode(0x2014, 0x2013)}]\\s*`, "g");

/** An entry as it is kept: paragraphs apart, no dashes, within the column's room; null when unfit. */
export function keep(text: string): string | null {
  const e = text
    .replace(DASHES, ", ")
    .replace(/!/g, ".")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (e.length < 200 || e.length > 4000) return null;
  return e;
}

/**
 * Every topic with enough approved positions, each with its positions and their quotes: those
 * with no entry, or with `rewrite`, those whose entry the writer made too (an editor's is kept).
 */
async function readTopics(db: Db, rewrite = false): Promise<Topic[]> {
  const topics = await everyRow((from, to) =>
    db.from("library_topics").select("id,title").order("title").range(from, to),
  );
  const held = await everyRow((from, to) =>
    db.from("ai_topic_entries").select("topic_id,model").range(from, to),
  );
  const has = new Set(held.filter((h) => !rewrite || h.model === "editor").map((h) => h.topic_id));
  const filed = await everyRow((from, to) =>
    db
      .from("ai_position_topics")
      .select(
        "topic_id,ai_positions!inner(id,statement,state,library_works!inner(title,authority,status,access,library_work_authors(library_authors(name))),ai_position_evidence(quote,voice,state))",
      )
      .eq("ai_positions.state", "approved")
      .eq("ai_positions.library_works.status", "published")
      .eq("ai_positions.library_works.access", "public")
      .range(from, to),
  );
  const byTopic = new Map<string, Position[]>();
  for (const row of filed) {
    const p = row.ai_positions;
    if (!p) continue;
    const w = p.library_works;
    const quotes = (p.ai_position_evidence ?? [])
      .filter((e) => e.state === "valid")
      .map((e) => ({ quote: e.quote, voice: e.voice }));
    if (!quotes.length) continue;
    const authors = (w?.library_work_authors ?? [])
      .map((a) => a.library_authors?.name ?? "")
      .filter(Boolean)
      .join(", ");
    const list = byTopic.get(row.topic_id) ?? [];
    list.push({
      statement: p.statement,
      work: w?.title ?? "",
      author: authors,
      authority: w?.authority ?? "unresolved",
      quotes: quotes.slice(0, 3),
    });
    byTopic.set(row.topic_id, list);
  }
  const rank = (p: Position) =>
    p.authority === "scripture" ? 0 : p.authority === "primary" ? 1 : 2;
  const out: Topic[] = [];
  for (const t of topics) {
    if (has.has(t.id)) continue;
    const positions = (byTopic.get(t.id) ?? []).sort((a, b) => rank(a) - rank(b)).slice(0, MOST);
    if (positions.length < LEAST) continue;
    out.push({ id: t.id, title: t.title, positions });
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** With `trial`, a topic's title (or the start of one): its entry is written and printed. */
export async function writeEntries(
  db: Db,
  {
    trial,
    tally = new Tally(),
    rewrite = false,
  }: { trial?: string; tally?: Tally; rewrite?: boolean } = {},
) {
  // A rewrite keeps its own record, so the first sweep's never reads as already written.
  const dir = await folder(rewrite ? "entries-rewrite" : "entries");
  const topics = await readTopics(db, rewrite);
  console.log(`${topics.length} topics with ${LEAST} or more approved positions and no entry`);
  if (trial) {
    const t = topics.find((x) => x.title.toLowerCase().startsWith(trial.toLowerCase()));
    if (!t) throw new Error(`no such topic without an entry: ${trial}`);
    const { text } = await ask(params(t), tally);
    console.log(keep(readJson<{ entry: string }>(text).entry) ?? `unfit: ${text}`);
    console.log(`spent ${tally}`);
    return;
  }

  const file = new URL("written.jsonl", dir);
  const written = await readLines<Written>(file);
  const done = new Set(written.map((w) => w.topic));
  const pending = topics.filter((t) => !done.has(t.id));
  console.log(`${pending.length} still to write`);
  const batchesFile = new URL("batches.json", dir);
  let batches: string[] = [];
  try {
    batches = JSON.parse(await Deno.readTextFile(batchesFile));
  } catch {
    // none sent yet
  }
  batches = await batchesOut(dir, batches, pending.length);
  if (!batches.length && pending.length) {
    let committed = 0;
    for (let i = 0; i < pending.length; i += PER_BATCH) {
      const sent = pending.slice(i, i + PER_BATCH).map((t) => ({ t, params: params(t) }));
      const most = sent.reduce((sum, r) => sum + mostDollars(r.params), 0);
      if (!tally.affords(committed + most))
        throw new CeilingReached(tally, `the next batch could cost $${most.toFixed(2)}`);
      committed += most;
      const requests: BatchRequest[] = sent.map((r) => ({ custom_id: r.t.id, params: r.params }));
      const id = await sendBatch(requests);
      batches.push(id);
      await Deno.writeTextFile(batchesFile, JSON.stringify(batches));
      console.log(`sent ${id}: ${requests.length} requests`);
    }
  }
  const collectedFile = new URL("collected.json", dir);
  let collected: string[] = [];
  try {
    collected = JSON.parse(await Deno.readTextFile(collectedFile));
  } catch {
    // none collected yet
  }
  const counts = new Map(topics.map((t) => [t.id, t.positions.length]));
  for (;;) {
    let waiting = 0;
    for (const id of batches) {
      if (collected.includes(id)) continue;
      const status = await batchStatus(id);
      if (status.processing_status !== "ended") {
        waiting++;
        console.log(`${id}: ${JSON.stringify(status.request_counts)}`);
        continue;
      }
      for (const r of await batchResults(status)) {
        const message = r.result.message;
        if (r.result.type !== "succeeded" || !message || done.has(r.custom_id)) {
          if (r.result.type !== "succeeded") console.warn(`${r.custom_id}: ${r.result.type}`);
          continue;
        }
        tally.add(message.model, message.usage, true);
        const text = message.content
          .filter((c) => c.type === "text")
          .map((c) => c.text ?? "")
          .join("");
        let entry: string | null = null;
        try {
          entry = keep(readJson<{ entry: string }>(text).entry);
        } catch {
          entry = null;
        }
        if (!entry) {
          // Why, so a run that drops many says whether the answer was cut short or ill-formed.
          console.warn(`${r.custom_id}: unfit (${message.stop_reason ?? "no stop reason"})`);
          continue;
        }
        const line: Written = {
          topic: r.custom_id,
          entry,
          positions: counts.get(r.custom_id) ?? 0,
        };
        written.push(line);
        done.add(r.custom_id);
        await appendLine(file, line);
      }
      collected.push(id);
      await Deno.writeTextFile(collectedFile, JSON.stringify(collected));
      console.log(`${id}: collected; spent ${tally}`);
    }
    if (!waiting) break;
    await sleep(60_000);
  }

  // Approved, seen at once, as every entry is written; a topic that has an entry keeps it, unless
  // this is a rewrite, which replaces the writer's own and never an editor's.
  const statements = written.map(
    (w) =>
      `insert into public.ai_topic_entries (topic_id, entry, state, model, positions) values (${lit(w.topic)}::uuid, ${lit(w.entry)}, 'approved', ${lit(WRITER)}, ${w.positions}) on conflict (topic_id) ${rewrite ? "do update set entry = excluded.entry, model = excluded.model, positions = excluded.positions, revision = public.ai_topic_entries.revision + 1, written_at = now(), updated_at = now() where public.ai_topic_entries.model <> 'editor'" : "do nothing"};`,
  );
  const sql = new URL("entries.sql", dir);
  await writeSql(
    sql,
    `${written.length} topic entries, written by ${WRITER}, approved.`,
    statements,
  );
  console.log(
    `${written.length} of ${topics.length} topics have an entry; ${sql.pathname}; spent this run ${tally}`,
  );
}
