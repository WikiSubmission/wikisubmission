// A note on every verse (quran_verse_notes): what it says or asks of the reader in a sentence, the
// verses elsewhere that bear on it most, and its topics from one list. Claude reads the whole
// translation for each run of verses, so a related verse can come from anywhere in it; the
// translation is the cached head of every request, and the requests go as batches, at half the
// price. Three steps, each kept in .written/verses so a run picks up where the last one stopped:
// the topic list (topics.json), the batches (batches.json), and the notes (notes.jsonl), from
// which verse-notes.sql is written.

import type { Db } from "../../_shared/db.ts";
import { readSubjects } from "../../_shared/subjects.ts";
import { priceOf } from "../models.ts";
import { arrayLit, lit } from "../sql.ts";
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
  readQuran,
  type Sura,
  sendBatch,
  Tally,
  WRITER,
  writeSql,
} from "./common.ts";

interface Topic {
  name: string;
  description: string;
}

export interface Note {
  verse: string;
  gist: string;
  related: string[];
  topics: string[];
}

/** Verses a request asks notes for: enough to share the long head, few enough to answer well. */
const RUN = 40;
/** Requests a batch: each carries the whole translation, and a batch is held to 256 MB. */
const PER_BATCH = 40;

const TOPICS_PROMPT = (subjects: string[]) =>
  `Make the list of topics WikiSubmission's Quran reader will tag every verse with, from the whole of Dr. Rashad Khalifa's translation below. A reader browses the Quran by them, so each is a short name a reader would look for, in title case: a command or prohibition (Prayer, Fasting, Usury), a belief (God's Oneness, The Hereafter), a figure or people (Moses, Pharaoh, The Children of Israel), a story, a quality (Patience, Honesty), the natural world, and the subjects of Dr. Khalifa's work that the verses bear on (The Mathematical Miracle, The Messenger of the Covenant). Between 140 and 200 topics. Each must cover at least a few verses and be distinct from the others. These must be on the list exactly as written: ${subjects.join(", ")}. Give each a one-line description of what it covers.`;

const NOTES_PROMPT = (
  topics: Topic[],
) => `You are writing short notes on the verses of the Quran in Dr. Rashad Khalifa's authorized English translation, for WikiSubmission's Quran reader. The whole translation follows, sura by sura, with its section headings and Dr. Khalifa's footnotes. You will be asked for notes on a run of verses of one sura.

For each verse asked for, write:
- gist: one sentence of at most 25 words, in plain American English, saying what the verse says or asks of the reader. Its point, not a paraphrase of every clause. Do not begin with "This verse" or "The verse", and do not quote it. No dashes.
- related: up to five verse keys from elsewhere in the Quran that bear most directly on it: the same command or prohibition, the same story told elsewhere, a verse that explains, completes or qualifies it. Never the verse itself, and never one within three verses of it in the same sura. Only keys that exist in the translation below. Strongest first. An empty list when nothing stands out; most verses have two to four.
- topics: one to four topics from the list below, written exactly as there, that the verse is about. Choose by what the verse is about, not by a word it happens to use.

Read each verse in its context: the verses around it, its heading, its footnote. Where Dr. Khalifa's footnote says what a verse means, the gist follows it. Write a note for every verse asked for, in order.

Topics:
${topics.map((t) => `- ${t.name}: ${t.description}`).join("\n")}`;

const NOTES_SCHEMA = {
  type: "object",
  properties: {
    notes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          verse: { type: "string" },
          gist: { type: "string" },
          related: { type: "array", items: { type: "string" } },
          topics: { type: "array", items: { type: "string" } },
        },
        required: ["verse", "gist", "related", "topics"],
        additionalProperties: false,
      },
    },
  },
  required: ["notes"],
  additionalProperties: false,
};

const TOPICS_SCHEMA = {
  type: "object",
  properties: {
    topics: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, description: { type: "string" } },
        required: ["name", "description"],
        additionalProperties: false,
      },
    },
  },
  required: ["topics"],
  additionalProperties: false,
};

/** One request's run of verses: a sura and its first and last verse. */
interface Run {
  id: string;
  sura: number;
  from: number;
  to: number;
}

function runsOf(quran: Sura[]): Run[] {
  const out: Run[] = [];
  for (const s of quran) {
    // Even runs, so the last of a sura is not a stub of two verses.
    const count = Math.ceil(s.verses / RUN);
    const size = Math.ceil(s.verses / count);
    for (let from = 1; from <= s.verses; from += size) {
      const to = Math.min(s.verses, from + size - 1);
      out.push({ id: `v-${s.number}-${from}-${to}`, sura: s.number, from, to });
    }
  }
  return out;
}

const runRequest = (run: Run) => `Notes for ${run.sura}:${run.from} to ${run.sura}:${run.to}.`;

function params(system: unknown[], run: Run) {
  return {
    model: WRITER,
    max_tokens: 32000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: { type: "json_schema", schema: NOTES_SCHEMA } },
    system,
    messages: [{ role: "user", content: runRequest(run) }],
  };
}

/**
 * The most a batched request can cost: the translation read from the cache, the rest of its input
 * at full price (about four characters a token), its whole room written, and half of that for the
 * batch.
 */
function mostDollars(request: ReturnType<typeof params>): number {
  const [input, output] = priceOf(request.model);
  const tokens = JSON.stringify(request).length / 4;
  return ((tokens * input * 0.1 + request.max_tokens * output) / 1e6) * 0.5;
}

/**
 * A note as it is kept: a verse of the run, a gist without dashes, related verses that exist and
 * are not its neighbors, and topics from the list as the list spells them. Null for a note on a
 * verse the run did not ask for.
 */
export function keep(
  note: Note,
  run: { sura: number; from: number; to: number },
  verseCount: (sura: number) => number,
  topicNames: Map<string, string>,
): Note | null {
  const m = note.verse.trim().match(/^(\d{1,3}):(\d{1,3})$/);
  if (!m) return null;
  const sura = Number(m[1]);
  const verse = Number(m[2]);
  if (sura !== run.sura || verse < run.from || verse > run.to) return null;
  const gist = note.gist
    .replace(/\s*[\u2014\u2013]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  if (!gist || gist.length > 400) return null;
  const related: string[] = [];
  for (const raw of note.related) {
    const r = raw.trim().match(/^(\d{1,3}):(\d{1,3})$/);
    if (!r) continue;
    const s = Number(r[1]);
    const v = Number(r[2]);
    if (v < 1 || v > verseCount(s)) continue;
    if (s === sura && Math.abs(v - verse) <= 3) continue;
    const key = `${s}:${v}`;
    if (!related.includes(key)) related.push(key);
    if (related.length === 5) break;
  }
  const topics: string[] = [];
  for (const t of note.topics) {
    const name = topicNames.get(t.trim().toLowerCase());
    if (name && !topics.includes(name)) topics.push(name);
    if (topics.length === 4) break;
  }
  return { verse: `${sura}:${verse}`, gist, related, topics };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * With `trial`, a sura's number: its first run is written as one request and printed, nothing
 * kept and no batch sent, to read the notes before paying for all of them.
 */
export async function writeVerseNotes(
  db: Db,
  { trial, tally = new Tally() }: { trial?: number; tally?: Tally } = {},
) {
  const dir = await folder("verses");
  const quran = await readQuran(db);
  const counts = new Map(quran.map((s) => [s.number, s.verses]));
  const verseCount = (s: number) => counts.get(s) ?? 0;
  const translation = quran.map((s) => s.text).join("\n\n");
  console.log(`the translation: ${translation.length} characters, ${quran.length} suras`);

  // 1. The topics, from the whole translation, once, every theme and prophet among them.
  const subjects = (await readSubjects(db)).map((s) => s.title);
  const topicsFile = new URL("topics.json", dir);
  let topics: Topic[];
  try {
    topics = JSON.parse(await Deno.readTextFile(topicsFile));
  } catch {
    console.log("writing the topic list");
    const { text } = await ask(
      {
        model: WRITER,
        max_tokens: 64000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: TOPICS_SCHEMA } },
        messages: [
          {
            role: "user",
            content: `${TOPICS_PROMPT(subjects)}\n\n<translation>\n${translation}\n</translation>`,
          },
        ],
      },
      tally,
    );
    topics = readJson<{ topics: Topic[] }>(text).topics;
    const missing = subjects.filter((n) => !topics.some((t) => t.name === n));
    for (const name of missing) topics.push({ name, description: name });
    await Deno.writeTextFile(topicsFile, JSON.stringify(topics, null, 2));
    console.log(`${topics.length} topics; spent ${tally}`);
  }
  const topicNames = new Map(topics.map((t) => [t.name.toLowerCase(), t.name]));

  // The head every request shares, cached for the hour a batch may take to reach them all.
  const system = [
    { type: "text", text: NOTES_PROMPT(topics) },
    {
      type: "text",
      text: `<translation>\n${translation}\n</translation>`,
      cache_control: { type: "ephemeral", ttl: "1h" },
    },
  ];
  const runs = runsOf(quran);
  if (trial) {
    const run = runs.find((r) => r.sura === trial);
    if (!run) throw new Error(`no sura ${trial}`);
    const { text } = await ask(params(system, run), tally);
    const notes = readJson<{ notes: Note[] }>(text).notes;
    for (const n of notes) {
      const note = keep(n, run, verseCount, topicNames);
      console.log(note ? JSON.stringify(note) : `dropped: ${JSON.stringify(n)}`);
    }
    console.log(`trial of ${run.id}: ${notes.length} notes; spent ${tally}`);
    return;
  }
  const notesFile = new URL("notes.jsonl", dir);
  const done = new Set((await readLines<Note>(notesFile)).map((n) => n.verse));
  const pending = runs.filter((r) => {
    for (let v = r.from; v <= r.to; v++) if (!done.has(`${r.sura}:${v}`)) return true;
    return false;
  });
  console.log(`${runs.length} runs of verses, ${pending.length} still to write`);

  // 2. The batches, sent once; a run already sent is not sent again.
  const batchesFile = new URL("batches.json", dir);
  let batches: string[] = [];
  try {
    batches = JSON.parse(await Deno.readTextFile(batchesFile));
  } catch {
    // none sent yet
  }
  batches = await batchesOut(dir, batches, pending.length);
  if (!batches.length && pending.length) {
    // A batch is paid for once it is sent, so each is held to the ceiling by what it could cost
    // at most, before it goes.
    let committed = 0;
    for (let i = 0; i < pending.length; i += PER_BATCH) {
      const sent = pending
        .slice(i, i + PER_BATCH)
        .map((run) => ({ run, params: params(system, run) }));
      const most = sent.reduce((sum, r) => sum + mostDollars(r.params), 0);
      const requests: BatchRequest[] = sent.map((r) => ({ custom_id: r.run.id, params: r.params }));
      if (!tally.affords(committed + most)) {
        throw new CeilingReached(tally, `the next batch could cost $${most.toFixed(2)}`);
      }
      committed += most;
      const id = await sendBatch(requests);
      batches.push(id);
      await Deno.writeTextFile(batchesFile, JSON.stringify(batches));
      console.log(`sent ${id}: ${requests.length} requests`);
    }
  }

  // 3. The results, as each batch ends; the runs that failed or came back short go again live.
  const byId = new Map(runs.map((r) => [r.id, r]));
  const collectedFile = new URL("collected.json", dir);
  let collected: string[] = [];
  try {
    collected = JSON.parse(await Deno.readTextFile(collectedFile));
  } catch {
    // none collected yet
  }
  const take = async (run: Run, text: string) => {
    let notes: Note[] = [];
    try {
      notes = readJson<{ notes: Note[] }>(text).notes;
    } catch {
      return 0;
    }
    let kept = 0;
    for (const n of notes) {
      const note = keep(n, run, verseCount, topicNames);
      if (!note || done.has(note.verse)) continue;
      done.add(note.verse);
      await appendLine(notesFile, note);
      kept++;
    }
    return kept;
  };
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
        const run = byId.get(r.custom_id);
        const message = r.result.message;
        if (!run || r.result.type !== "succeeded" || !message) {
          console.warn(`${r.custom_id}: ${r.result.type}`);
          continue;
        }
        tally.add(message.model, message.usage, true);
        const text = message.content
          .filter((c) => c.type === "text")
          .map((c) => c.text ?? "")
          .join("");
        await take(run, text);
      }
      collected.push(id);
      await Deno.writeTextFile(collectedFile, JSON.stringify(collected));
      console.log(`${id}: collected; spent ${tally}`);
    }
    if (!waiting) break;
    await sleep(60_000);
  }

  // Whatever is still missing goes again as single requests, at the full price.
  const missing = runs.filter((r) => {
    for (let v = r.from; v <= r.to; v++) if (!done.has(`${r.sura}:${v}`)) return true;
    return false;
  });
  for (const run of missing) {
    console.log(`${run.id}: writing again`);
    try {
      const { text } = await ask(params(system, run), tally);
      await take(run, text);
    } catch (error) {
      console.error(`${run.id}: ${error instanceof Error ? error.message : String(error)}`);
      if (error instanceof CeilingReached) break;
    }
  }

  // The SQL, from every note written.
  const notes = await readLines<Note>(notesFile);
  const rows = notes.map((n) => {
    const [s, v] = n.verse.split(":").map(Number);
    return `(${lit(n.verse)}, ${s}, ${v}, ${lit(n.gist)}, ${arrayLit(n.related)}, ${arrayLit(n.topics)}, ${lit(WRITER)})`;
  });
  const statements: string[] = [];
  for (let i = 0; i < rows.length; i += 500) {
    statements.push(
      `insert into public.quran_verse_notes (verse_id, chapter_number, verse_number, gist, related, topics, model) values\n${rows
        .slice(i, i + 500)
        .join(
          ",\n",
        )}\non conflict (verse_id) do update set gist = excluded.gist, related = excluded.related, topics = excluded.topics, model = excluded.model, generated_at = now();`,
    );
  }
  const sql = new URL("verse-notes.sql", dir);
  await writeSql(sql, `Notes on ${notes.length} verses, written by ${WRITER}.`, statements);
  const total = quran.reduce((n, s) => n + s.verses, 0);
  console.log(
    `${notes.length} of ${total} verses have a note; ${sql.pathname}; spent this run ${tally}`,
  );
}
