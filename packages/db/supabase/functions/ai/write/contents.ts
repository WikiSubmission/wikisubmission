// What each issue of the newsletter holds (library_works.meta.contents): its articles, each with
// its title, who signed it where anyone did, and the page it begins on, written ahead for every
// published issue that has its pages' text and no contents yet. Opus reads the issue's text,
// page by page, through the Batch API. Kept in .written/contents: written.jsonl and contents.sql.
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

/** The most of an issue's text a request reads, in characters: an issue is a few pages. */
const TEXT_CHARS = 120000;
const PER_BATCH = 50;
/** An em or en dash, which a title never keeps. */
const DASHES = /\s*[\u2014\u2013]\s*/g;

/** An article of an issue, as it is kept. */
export interface Article {
  title: string;
  /** Who signed it, as the issue shows; empty where no one did. */
  author: string;
  /** The page it begins on. */
  page: number;
}

interface Written {
  work: string;
  contents: Article[];
}

interface Issue {
  id: string;
  title: string;
  pages: number;
  text: string;
}

const PROMPT = `You read an issue of the Submitters Perspective, the monthly newsletter of the community that follows Dr. Rashad Khalifa's translation of the Quran, as its pages were read from the printed issue, each page marked [page N]. List the articles it holds, in the order they appear: each piece with a title of its own (an article, a column, a letter, a notice of its own), not the masthead, the subscription box or a continuation of a piece begun on an earlier page.
For each article give its title as printed (plain American English, no quotation marks around it, no trailing period), who signed it where the issue shows a name beneath or beside it (else an empty string; never guess, never credit Dr. Khalifa for an unsigned piece), and the number of the page it begins on. Leave out pieces of fewer than three sentences. Answer with JSON: {"articles": [{"title", "author", "page"}]}.`;

const SCHEMA = {
  type: "object",
  properties: {
    articles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          author: { type: "string" },
          page: { type: "integer" },
        },
        required: ["title", "author", "page"],
        additionalProperties: false,
      },
    },
  },
  required: ["articles"],
  additionalProperties: false,
};

const request = (issue: Issue) => `Issue: ${issue.title}\n\n${issue.text}`;

function params(issue: Issue) {
  return {
    model: WRITER,
    max_tokens: 1500,
    system: PROMPT,
    messages: [{ role: "user", content: request(issue) }],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
  };
}

function mostDollars(p: ReturnType<typeof params>): number {
  const [input, output] = priceOf(p.model);
  const tokens = JSON.stringify(p).length / 4;
  return ((tokens * input + p.max_tokens * output) / 1e6) * 0.5;
}

/** The articles as they are kept: titled, on a page the issue has, no dashes; none when unfit. */
export function keep(articles: Article[], pages: number): Article[] | null {
  const kept = articles
    .map((a) => ({
      title: a.title.replace(DASHES, ", ").replace(/\s+/g, " ").trim(),
      author: a.author.replace(/\s+/g, " ").trim(),
      page: Math.floor(a.page),
    }))
    .filter((a) => a.title.length >= 3 && a.title.length <= 200 && a.page >= 1)
    .filter((a) => !pages || a.page <= pages);
  return kept.length ? kept.slice(0, 40) : null;
}

async function readIssues(db: Db): Promise<Issue[]> {
  const works = await everyRow((from, to) =>
    db
      .from("library_works")
      .select("id,title,meta")
      .eq("status", "published")
      .eq("format", "newsletter")
      .order("id")
      .range(from, to),
  );
  const out: Issue[] = [];
  for (const w of works) {
    const meta =
      w.meta && typeof w.meta === "object" && !Array.isArray(w.meta)
        ? (w.meta as Record<string, unknown>)
        : {};
    if (Array.isArray(meta.contents) && meta.contents.length) continue;
    const parts = await everyRow((from, to) =>
      db
        .from("library_text_parts")
        .select("body,page")
        .eq("work_id", w.id)
        .order("position")
        .range(from, to),
    );
    let text = "";
    let page: string | null = null;
    let pages = 0;
    for (const p of parts) {
      if (text.length >= TEXT_CHARS) break;
      if (p.page !== null && p.page !== page) {
        page = p.page;
        pages = Math.max(pages, Number(p.page) || 0);
        text += `\n[page ${p.page}]\n`;
      }
      text += `${p.body}\n`;
    }
    if (!text.trim()) continue;
    out.push({ id: w.id, title: w.title, pages, text: text.slice(0, TEXT_CHARS) });
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** With `trial`, an issue's title (or the start of one): its contents are written and printed. */
export async function writeContents(
  db: Db,
  { trial, tally = new Tally() }: { trial?: string; tally?: Tally } = {},
) {
  const dir = await folder("contents");
  const issues = await readIssues(db);
  console.log(`${issues.length} issues with text and no contents`);
  if (trial) {
    const issue = issues.find((x) => x.title.toLowerCase().startsWith(trial.toLowerCase()));
    if (!issue) throw new Error(`no such issue without contents: ${trial}`);
    const { text } = await ask(params(issue), tally);
    const kept = keep(readJson<{ articles: Article[] }>(text).articles, issue.pages);
    console.log(kept ? JSON.stringify(kept, null, 2) : `unfit: ${text}`);
    console.log(`spent ${tally}`);
    return;
  }

  const file = new URL("written.jsonl", dir);
  const written = await readLines<Written>(file);
  const done = new Set(written.map((w) => w.work));
  const pending = issues.filter((w) => !done.has(w.id));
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
      const sent = pending.slice(i, i + PER_BATCH).map((w) => ({ w, params: params(w) }));
      const most = sent.reduce((sum, r) => sum + mostDollars(r.params), 0);
      if (!tally.affords(committed + most))
        throw new CeilingReached(tally, `the next batch could cost $${most.toFixed(2)}`);
      committed += most;
      const requests: BatchRequest[] = sent.map((r) => ({ custom_id: r.w.id, params: r.params }));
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
  const pagesOf = new Map(issues.map((i) => [i.id, i.pages]));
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
        let contents: Article[] | null = null;
        try {
          contents = keep(
            readJson<{ articles: Article[] }>(text).articles,
            pagesOf.get(r.custom_id) ?? 0,
          );
        } catch {
          contents = null;
        }
        if (!contents) {
          console.warn(`${r.custom_id}: unfit`);
          continue;
        }
        const line: Written = { work: r.custom_id, contents };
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

  // Only an issue still without contents takes them: an editor's list is never written over.
  const statements = written.map(
    (w) =>
      `update public.library_works set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('contents', ${lit(JSON.stringify(w.contents))}::jsonb), revision = revision + 1, updated_at = now() where id = ${lit(w.work)}::uuid and coalesce(jsonb_array_length(meta -> 'contents'), 0) = 0;`,
  );
  const sql = new URL("contents.sql", dir);
  await writeSql(sql, `${written.length} issues' contents, written by ${WRITER}.`, statements);
  console.log(
    `${written.length} of ${issues.length} issues have contents; ${sql.pathname}; spent this run ${tally}`,
  );
}
