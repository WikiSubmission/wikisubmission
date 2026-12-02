// The Library's topics and which works are filed under them (library_topics,
// library_work_topics), written ahead so a reader can browse the Library by subject. Two steps,
// each kept in .written/topics so a run picks up where the last one stopped: the topic list
// (topics.json: the topics the Library has, the verse topics, and what Claude adds from the
// catalog, bounded so a browse stays a browse), then every work filed under one to six of them
// by Sonnet through the Batch API (filed.jsonl), with a topic a work wanted and the list lacked
// written down (proposed.jsonl). A proposal several works share becomes a topic of its own, so
// the list grows from the works, not from a guess, and never past a cap. topics.sql holds it all.

import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { priceOf } from "../models.ts";
import { lit } from "../sql.ts";
import {
  appendLine,
  ask,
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

/** The model that files: the catalog's thousands of works, each a short read. */
const FILER = "claude-sonnet-5-5";
/** Requests a batch: a work's request is short, so a batch is many. */
const PER_BATCH = 500;
/** The most of a work's text a request reads, in characters: the start says what it is about. */
const TEXT_CHARS = 6000;
/** How many works must ask for the same missing topic before it is made. */
const PROPOSAL_VOTES = 5;
/** The most topics a filing run adds from proposals: the list grows, never floods. */
const PROPOSAL_CAP = 40;

interface Topic {
  name: string;
  description: string;
}

interface Filed {
  work: string;
  topics: string[];
  proposed: string[];
}

interface Work {
  id: string;
  title: string;
  author: string;
  format: string;
  description: string;
  shelf: string;
  text: string;
}

const LIST_PROMPT = (
  existing: Topic[],
  verseTopics: Topic[],
  shelves: string[],
  sample: string[],
) => `WikiSubmission's Library holds the works of Dr. Rashad Khalifa and the community around his translation of the Quran: his books, his sermons and recordings, the Submitters Perspective newsletter since 1985, articles from the Quran Talk Blog, and the Quran with its appendices. Readers browse the Library by topic. Make the list of topics every work will be filed under.

The Library already has these topics, which stay as they are, named exactly so:
${existing.map((t) => `- ${t.name}: ${t.description}`).join("\n")}

The Quran reader tags verses with these topics; reuse the ones the Library's works are about, named exactly so:
${verseTopics.map((t) => `- ${t.name}: ${t.description}`).join("\n")}

The shelves: ${shelves.join("; ")}.

A sample of the works, one a line, as title, by author, then what it is about:
${sample.join("\n")}

Write the whole list: the existing topics, the verse topics worth keeping, and what the works need that neither has (the subjects of the newsletter and the blog: the mathematical miracle and the code of nineteen, the contact prayer and how it is observed, the community's history, the hadith and sunna, Ramadan, zakat, hajj, marriage and family life, death and the Hereafter, science and the Quran, idol worship, the messenger of the covenant, and whatever else the sample shows). Between 150 and 220 topics in all. One subject a topic, broad enough that many works share it, specific enough that a reader knows what they will find. A name is two to four words in title case, plain American English, no dashes; a description one sentence a reader scans. Do not make a topic for a shelf, a format, an author or a person who is not a prophet. Answer with JSON: {"topics": [{"name", "description"}, ...]}.`;

const LIST_SCHEMA = {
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

const FILE_PROMPT = (
  topics: Topic[],
) => `You file the works of WikiSubmission's Library under its topics, so readers can browse by subject. The topics, named exactly as a work must name them:
${topics.map((t) => `- ${t.name}: ${t.description}`).join("\n")}

For the work given, answer with JSON: {"topics": [...], "proposed": [...]}.
- topics: one to six topics from the list, written exactly as there, that the work is about. Choose by what the work is about as a whole, most central first; a passing mention is not a topic. A newsletter issue or a sermon with several subjects takes each subject that has real weight in it.
- proposed: up to two topics the list lacks that the work is plainly about and a reader would browse for, as a two to four word name in title case, or none. Propose only where no listed topic fits; never a shelf, a format, a date, an author, or a name of a person who is not a prophet.`;

const FILE_SCHEMA = {
  type: "object",
  properties: {
    topics: { type: "array", items: { type: "string" } },
    proposed: { type: "array", items: { type: "string" } },
  },
  required: ["topics", "proposed"],
  additionalProperties: false,
};

const workRequest = (w: Work) =>
  `Title: ${w.title}\nBy: ${w.author || "not credited"}\nKind: ${w.format}\nShelf: ${w.shelf}\nAbout: ${w.description || "no description"}\n\nThe text, from its start:\n${w.text || "(no text; file it by its title and description)"}`;

function params(system: string, w: Work) {
  return {
    model: FILER,
    max_tokens: 400,
    output_config: { format: { type: "json_schema", schema: FILE_SCHEMA } },
    system,
    messages: [{ role: "user", content: workRequest(w) }],
  };
}

/** The most a batched request can cost: its input at full price and its whole room written, halved. */
function mostDollars(request: ReturnType<typeof params>): number {
  const [input, output] = priceOf(request.model);
  const tokens = JSON.stringify(request).length / 4;
  return ((tokens * input + request.max_tokens * output) / 1e6) * 0.5;
}

/** A topic name as proposals are matched: lower case, one space, no punctuation. */
const norm = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The works, with the start of each one's text, as the filer reads them. */
async function readWorks(db: Db): Promise<Work[]> {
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
      .order("id")
      .range(from, to),
  );
  const out: Work[] = [];
  for (const w of works) {
    if (!w.id) continue;
    const { data: parts, error } = await db
      .from("library_text_parts")
      .select("body")
      .eq("work_id", w.id)
      .order("position")
      .limit(12);
    if (error) throw new Error(error.message);
    let text = "";
    for (const p of parts ?? []) {
      if (text.length >= TEXT_CHARS) break;
      text += `${p.body}\n`;
    }
    out.push({
      id: w.id,
      title: w.title ?? "",
      author: w.author ?? "",
      format: w.format ?? "",
      description: w.description ?? "",
      shelf: shelfName(w.shelf_id ?? ""),
      text: text.slice(0, TEXT_CHARS),
    });
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * With `trial`, a work's title (or the start of one): the list is read or written, that work is
 * filed once and printed, nothing kept and no batch sent.
 */
export async function writeTopics(
  db: Db,
  { trial, tally = new Tally() }: { trial?: string; tally?: Tally } = {},
) {
  const dir = await folder("topics");
  const existing = await everyRow((from, to) =>
    db.from("library_topics").select("title").order("title").range(from, to),
  );
  const works = await readWorks(db);
  console.log(`${works.length} works, ${existing.length} topics in the Library`);

  // 1. The list, once: the Library's own topics, the verse topics, and what the catalog needs.
  const listFile = new URL("topics.json", dir);
  let topics: Topic[];
  try {
    topics = JSON.parse(await Deno.readTextFile(listFile));
  } catch {
    console.log("writing the topic list");
    let verseTopics: Topic[] = [];
    try {
      verseTopics = JSON.parse(await Deno.readTextFile(new URL("../verses/topics.json", dir)));
    } catch {
      // the verse topics are added when they have been written
    }
    const have = existing.map((t) => ({ name: t.title, description: t.title }));
    const shelves = [...new Set(works.map((w) => w.shelf))];
    // A sample across the shelves: every book and recording, then a share of the rest.
    const sample: string[] = [];
    for (const shelf of shelves) {
      const mine = works.filter((w) => w.shelf === shelf);
      const take =
        mine.length <= 60 ? mine : mine.filter((_, i) => i % Math.ceil(mine.length / 60) === 0);
      for (const w of take)
        sample.push(
          `${w.title}, by ${w.author || "not credited"}: ${(w.description || w.text).replace(/\s+/g, " ").slice(0, 160)}`,
        );
    }
    const { text } = await ask(
      {
        model: WRITER,
        max_tokens: 32000,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: { type: "json_schema", schema: LIST_SCHEMA } },
        messages: [{ role: "user", content: LIST_PROMPT(have, verseTopics, shelves, sample) }],
      },
      tally,
    );
    topics = readJson<{ topics: Topic[] }>(text).topics;
    // The Library's own topics stay whatever the model made of them.
    for (const t of have) if (!topics.some((x) => norm(x.name) === norm(t.name))) topics.push(t);
    await Deno.writeTextFile(listFile, JSON.stringify(topics, null, 2));
    console.log(`${topics.length} topics in ${listFile.pathname}; spent ${tally}`);
  }
  if (Deno.args.includes("--list")) return;
  const names = new Map(topics.map((t) => [norm(t.name), t.name]));
  const system = FILE_PROMPT(topics);

  const keep = (answer: { topics: string[]; proposed: string[] }): Filed["topics"] => {
    const out: string[] = [];
    for (const t of answer.topics) {
      const name = names.get(norm(t));
      if (name && !out.includes(name)) out.push(name);
      if (out.length === 6) break;
    }
    return out;
  };

  if (trial) {
    const w = works.find((x) => x.title.toLowerCase().startsWith(trial.toLowerCase()));
    if (!w) throw new Error(`no work titled ${trial}`);
    const { text } = await ask(params(system, w), tally);
    const answer = readJson<{ topics: string[]; proposed: string[] }>(text);
    console.log(JSON.stringify({ work: w.title, topics: keep(answer), proposed: answer.proposed }));
    console.log(`spent ${tally}`);
    return;
  }

  // 2. Every work not yet filed, in batches sent once.
  const filedFile = new URL("filed.jsonl", dir);
  const filed = await readLines<Filed>(filedFile);
  const done = new Set(filed.map((f) => f.work));
  const pending = works.filter((w) => !done.has(w.id));
  console.log(`${pending.length} works still to file`);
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
      const sent = pending.slice(i, i + PER_BATCH).map((w) => ({ w, params: params(system, w) }));
      const most = sent.reduce((sum, r) => sum + mostDollars(r.params), 0);
      if (!tally.affords(committed + most))
        throw new CeilingReached(tally, `the next batch could cost $${most.toFixed(2)}`);
      committed += most;
      const id = await sendBatch(sent.map((r) => ({ custom_id: r.w.id, params: r.params })));
      batches.push(id);
      await Deno.writeTextFile(batchesFile, JSON.stringify(batches));
      console.log(`sent ${id}: ${sent.length} requests`);
    }
  }

  // 3. The results as each batch ends.
  const collectedFile = new URL("collected.json", dir);
  let collected: string[] = [];
  try {
    collected = JSON.parse(await Deno.readTextFile(collectedFile));
  } catch {
    // none collected yet
  }
  const byId = new Map(works.map((w) => [w.id, w]));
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
        const w = byId.get(r.custom_id);
        const message = r.result.message;
        if (!w || r.result.type !== "succeeded" || !message || done.has(w.id)) {
          if (r.result.type !== "succeeded") console.warn(`${r.custom_id}: ${r.result.type}`);
          continue;
        }
        tally.add(message.model, message.usage, true);
        const text = message.content
          .filter((c) => c.type === "text")
          .map((c) => c.text ?? "")
          .join("");
        let answer: { topics: string[]; proposed: string[] };
        try {
          answer = readJson(text);
        } catch {
          console.warn(`${w.title}: not JSON`);
          continue;
        }
        const line: Filed = {
          work: w.id,
          topics: keep(answer),
          proposed: (answer.proposed ?? [])
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, 2),
        };
        filed.push(line);
        done.add(w.id);
        await appendLine(filedFile, line);
      }
      collected.push(id);
      await Deno.writeTextFile(collectedFile, JSON.stringify(collected));
      console.log(`${id}: collected; spent ${tally}`);
    }
    if (!waiting) break;
    await sleep(60_000);
  }

  // 4. Proposals several works share become topics, up to the cap; the rest are kept to read.
  const votes = new Map<string, { name: string; works: string[] }>();
  for (const f of filed)
    for (const p of f.proposed) {
      const key = norm(p);
      if (!key || names.has(key)) continue;
      const v = votes.get(key) ?? { name: p, works: [] };
      v.works.push(f.work);
      votes.set(key, v);
    }
  const proposals = [...votes.values()].sort((a, b) => b.works.length - a.works.length);
  await Deno.writeTextFile(
    new URL("proposed.json", dir),
    JSON.stringify(
      proposals.map((p) => ({ name: p.name, works: p.works.length })),
      null,
      2,
    ),
  );
  const grown = proposals.filter((p) => p.works.length >= PROPOSAL_VOTES).slice(0, PROPOSAL_CAP);
  console.log(
    `${proposals.length} topics proposed, ${grown.length} shared by ${PROPOSAL_VOTES} works or more and made`,
  );

  // 5. The SQL: the topics the Library lacks, then every work's filing.
  const made = new Set(existing.map((t) => norm(t.title)));
  const statements: string[] = [];
  for (const t of [...topics, ...grown.map((g) => ({ name: g.name, description: "" }))]) {
    if (made.has(norm(t.name))) continue;
    made.add(norm(t.name));
    statements.push(
      `insert into public.library_topics (title, slug) values (${lit(t.name)}, public.library_slug(${lit(t.name)})) on conflict (slug) do nothing;`,
    );
  }
  const grownNames = new Map(grown.map((g) => [norm(g.name), g.name]));
  for (const f of filed) {
    const mine = [...f.topics];
    for (const p of f.proposed) {
      const g = grownNames.get(norm(p));
      if (g && !mine.includes(g)) mine.push(g);
    }
    if (!mine.length) continue;
    statements.push(
      `insert into public.library_work_topics (work_id, topic_id) select ${lit(f.work)}::uuid, id from public.library_topics where slug in (${mine.map((n) => `public.library_slug(${lit(n)})`).join(", ")}) on conflict do nothing;`,
    );
  }
  const sql = new URL("topics.sql", dir);
  await writeSql(
    sql,
    `${topics.length + grown.length} Library topics and the filing of ${filed.length} works, written by ${WRITER} and ${FILER}.`,
    statements,
  );
  const under = filed.filter((f) => f.topics.length).length;
  console.log(
    `${under} of ${works.length} works filed under a topic; ${sql.pathname}; spent this run ${tally}`,
  );
}
