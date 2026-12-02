// The line about a work that heads its page and its card (library_works.description), written
// ahead for the works that have text and no description: the recordings, whose transcripts say
// what they cover, and a book or two. Opus reads the start of the text through the Batch API and
// writes two or three sentences (the prompt is library/describe.ts, which the hourly run shares
// for the posts it imports). Kept in .written/descriptions: written.jsonl, batches.json,
// collected.json and descriptions.sql. `--sql` leaves the SQL from what is written so far,
// sending nothing and waiting on no batch, so the descriptions collected reach production while
// the rest are still processing; the next plain run carries on from the same batches.

import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { type Described, describeWork, keep, params, TEXT_CHARS } from "../library/describe.ts";
import { priceOf } from "../models.ts";
import { lit } from "../sql.ts";
import {
  appendLine,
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

const PER_BATCH = 50;

interface Written {
  work: string;
  description: string;
}

function mostDollars(p: ReturnType<typeof params>): number {
  const [input, output] = priceOf(p.model);
  const tokens = JSON.stringify(p).length / 4;
  return ((tokens * input + p.max_tokens * output) / 1e6) * 0.5;
}

async function readWorks(db: Db): Promise<Described[]> {
  const shelves = await everyRow((from, to) =>
    db.from("library_shelves").select("id,title,parent_id").range(from, to),
  );
  const shelfName = (id: string) => {
    const s = shelves.find((x) => x.id === id);
    const p = s?.parent_id ? shelves.find((x) => x.id === s.parent_id) : null;
    return p ? `${p.title}, ${s?.title}` : (s?.title ?? "");
  };
  const works = await everyRow((from, to) =>
    db
      .from("library_catalog")
      .select("id,title,author,format,description,shelf_id")
      .eq("status", "published")
      .eq("description", "")
      .order("id")
      .range(from, to),
  );
  const out: Described[] = [];
  for (const w of works) {
    if (!w.id) continue;
    const parts = await everyRow((from, to) =>
      db
        .from("library_text_parts")
        .select("body")
        .eq("work_id", w.id ?? "")
        .order("position")
        .range(from, to),
    );
    let text = "";
    for (const p of parts) {
      if (text.length >= TEXT_CHARS) break;
      text += `${p.body}\n`;
    }
    if (!text.trim()) continue;
    out.push({
      id: w.id,
      title: w.title ?? "",
      author: w.author ?? "",
      format: w.format ?? "",
      shelf: shelfName(w.shelf_id ?? ""),
      text: text.slice(0, TEXT_CHARS),
    });
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** With `trial`, a work's title (or the start of one): its description is written and printed. */
export async function writeDescriptions(
  db: Db,
  { trial, tally = new Tally() }: { trial?: string; tally?: Tally } = {},
) {
  const dir = await folder("descriptions");
  // `--sql` writes the SQL from what is already written, asking for nothing more, and so has no
  // need of the works' text.
  const sqlOnly = Deno.args.includes("--sql");
  const works = sqlOnly ? [] : await readWorks(db);
  if (!sqlOnly) {
    console.log(`${works.length} works with text and no description`);
  }
  if (trial) {
    const w = works.find((x) => x.title.toLowerCase().startsWith(trial.toLowerCase()));
    if (!w) throw new Error(`no such work without a description: ${trial}`);
    console.log((await describeWork(w, tally)) ?? "unfit");
    console.log(`spent ${tally}`);
    return;
  }

  const file = new URL("written.jsonl", dir);
  const written = await readLines<Written>(file);
  const done = new Set(written.map((w) => w.work));
  const pending = works.filter((w) => !done.has(w.id));
  if (!sqlOnly) console.log(`${pending.length} still to write`);
  const batchesFile = new URL("batches.json", dir);
  let batches: string[] = [];
  try {
    batches = JSON.parse(await Deno.readTextFile(batchesFile));
  } catch {
    // none sent yet
  }
  /** The works in batches of fifty, each batch's id kept as it goes. */
  const send = async (list: Described[]) => {
    let committed = 0;
    for (let i = 0; i < list.length; i += PER_BATCH) {
      const sent = list.slice(i, i + PER_BATCH).map((w) => ({
        w,
        params: params(w),
      }));
      const most = sent.reduce((sum, r) => sum + mostDollars(r.params), 0);
      if (!tally.affords(committed + most)) {
        throw new CeilingReached(tally, `the next batch could cost $${most.toFixed(2)}`);
      }
      committed += most;
      const requests: BatchRequest[] = sent.map((r) => ({
        custom_id: r.w.id,
        params: r.params,
      }));
      const id = await sendBatch(requests);
      batches.push(id);
      await Deno.writeTextFile(batchesFile, JSON.stringify(batches));
      console.log(`sent ${id}: ${requests.length} requests`);
    }
  };
  if (!sqlOnly) batches = await batchesOut(dir, batches, pending.length);
  if (!sqlOnly && !batches.length && pending.length) await send(pending);
  const collectedFile = new URL("collected.json", dir);
  let collected: string[] = [];
  try {
    collected = JSON.parse(await Deno.readTextFile(collectedFile));
  } catch {
    // none collected yet
  }
  /** The requests the service never answered: expired in its queue, errored, or canceled. */
  const missed = new Set<string>();
  /** How many times what was missed has been sent again: once, so a queue that never moves ends. */
  let resent = 0;
  while (!sqlOnly) {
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
          if (r.result.type !== "succeeded") {
            console.warn(`${r.custom_id}: ${r.result.type}`);
            missed.add(r.custom_id);
          }
          continue;
        }
        tally.add(message.model, message.usage, true);
        const text = message.content
          .filter((c) => c.type === "text")
          .map((c) => c.text ?? "")
          .join("");
        let description: string | null = null;
        try {
          description = keep(readJson<{ description: string }>(text).description);
        } catch {
          description = null;
        }
        if (!description) {
          console.warn(`${r.custom_id}: unfit`);
          continue;
        }
        const line: Written = { work: r.custom_id, description };
        written.push(line);
        done.add(r.custom_id);
        await appendLine(file, line);
      }
      collected.push(id);
      await Deno.writeTextFile(collectedFile, JSON.stringify(collected));
      console.log(`${id}: collected; spent ${tally}`);
    }
    if (waiting) {
      await sleep(60_000);
      continue;
    }
    // Every batch has ended. What the service never answered (a batch that sat in its queue
    // past the day it is given expires unanswered) is sent once more in fresh batches, so a run
    // left alone finishes the sweep rather than leaving a third of it for a hand to resend.
    const again = works.filter((w) => missed.has(w.id) && !done.has(w.id));
    if (!again.length || resent >= 1) break;
    resent += 1;
    missed.clear();
    console.log(`${again.length} never answered; sending them again`);
    batches = [];
    collected = [];
    await Deno.writeTextFile(batchesFile, JSON.stringify(batches));
    await Deno.writeTextFile(collectedFile, JSON.stringify(collected));
    await send(again);
  }

  // Only a work still without a description takes one: an editor's words are never written over.
  const statements = written.map(
    (w) =>
      `update public.library_works set description = ${lit(
        w.description,
      )}, revision = revision + 1, updated_at = now() where id = ${lit(
        w.work,
      )}::uuid and description = '';`,
  );
  const sql = new URL("descriptions.sql", dir);
  await writeSql(sql, `${written.length} work descriptions, written by ${WRITER}.`, statements);
  console.log(
    sqlOnly
      ? `${written.length} descriptions written so far; ${sql.pathname}`
      : `${written.length} of ${works.length} works have a description; ${sql.pathname}; spent this run ${tally}`,
  );
}
