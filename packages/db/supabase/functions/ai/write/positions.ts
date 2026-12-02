// AI positions (docs/Features/ai-positions.md), as drafts only: from a set of works, the
// statements their text explicitly supports, each with the quotes that support it, where each
// quote sits (the text part, its typed location, a hash of the part as it was read) and whether
// the quote is Dr. Khalifa's teaching, scripture he cites, or another voice. `--set=` names the
// works: `pilot` (the two books, appendices 1 and 19, the six longest sermons and
// programs), `primary` (every book, every appendix and the introduction, every sermon, program
// and recording of his) or `newsletters` (every issue of the community's newsletter, whose
// articles are his and others', so a quote is his voice only where the text shows it). Nothing is
// loaded or served: the drafts wait under .written/positions (drafts.jsonl, one position a line;
// raw/, every answer as it came; report-<set>.json) for the schema and review tool of phase 2,
// and are redone rather than forced to fit if the prompts change before then. A quote that is
// not word for word in its part is dropped and counted, never kept. A work read once is not read
// again (done.json), whichever set names it. `--sql` reads the drafts and leaves positions.sql,
// which loads them as proposed positions with their quotes checked again against production's
// text (a quote the text no longer holds loads as invalid), each filed under its topics, for
// pnpm db prod:run; a statement already loaded for its work is left as it is.

import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { sha256Hex } from "../../_shared/hash.ts";
import { blockText } from "../library/sources.ts";
import { lit } from "../sql.ts";
import {
  appendLine,
  ask,
  CeilingReached,
  folder,
  pool,
  readJson,
  readLines,
  Tally,
  WRITER,
  writeSql,
} from "./common.ts";

/** The most characters of a work one request reads; a longer work is split at its parts. */
const CHUNK_CHARS = 300000;
const WIDTH = 6;

/** The pilot's works: the two books, two appendices, and the longest sermons and programs. */
const PILOT = { appendices: [1, 19], sermons: 4, programs: 2 };

/** The shelves of his own recordings. */
const PRIMARY_SHELVES = ["Sermons", "Programs", "Audio"];

export type PositionSet = "pilot" | "primary" | "newsletters" | "blog";
export const POSITION_SETS: PositionSet[] = ["pilot", "primary", "newsletters", "blog"];

interface Part {
  position: number;
  body: string;
  location: string;
  hash: string;
}

interface Source {
  key: string;
  title: string;
  author: string;
  kind: "book" | "appendix" | "recording" | "newsletter" | "post";
  parts: Part[];
}

interface Quote {
  part: number;
  text: string;
  voice: "khalifa" | "quran" | "other";
}

interface Position {
  statement: string;
  topics: string[];
  quotes: Quote[];
}

interface Draft {
  work: string;
  title: string;
  chunk: number;
  model: string;
  statement: string;
  topics: string[];
  voice: Quote["voice"];
  evidence: Array<{
    part: number;
    location: string;
    hash: string;
    text: string;
    voice: Quote["voice"];
  }>;
}

/** What the reader is told it reads: his own work, or an issue of the community's newsletter. */
const FRAMING: Record<PositionSet, string> = {
  pilot:
    "You read a work of Dr. Rashad Khalifa, the messenger of the covenant, for WikiSubmission's record of his teachings.",
  primary:
    "You read a work of Dr. Rashad Khalifa, the messenger of the covenant, for WikiSubmission's record of his teachings. A recording may hold other speakers too: a question, a reading, a guest.",
  newsletters:
    "You read an issue of the Submitters Perspective, the newsletter of the community Dr. Rashad Khalifa led, for WikiSubmission's record of his teachings. Its articles are his and others', often unsigned: a quote is his voice only where the text itself shows he says it (signed by him, or spoken in his name), else it is another's.",
  blog: "You read a post from Quran Talk, a blog written by members of the community that follows Dr. Rashad Khalifa's translation of the Quran, for WikiSubmission's record of what the community teaches. The writer is not Dr. Khalifa: a quote is his voice only where the post quotes him by name, a verse's where it cites the Quran, and the writer's own (other) everywhere else.",
};

const PROMPT = (topics: string[], set: PositionSet) =>
  `${
    FRAMING[set]
  } From the text given, and only from it, list the positions it explicitly supports: statements, in plain American English, of what the work says is so, commands, or teaches. A position must be stated in the text, not inferred from it, not an application of a principle the text does not draw itself.

For each position give:
- statement: one sentence of at most 40 words, in the present tense, in plain words, as a reader would say it. No dashes, no quotation marks.
- topics: one to three from the list below, written exactly as there.
- quotes: one to four passages that support it, each word for word as the text has it (at most 60 words each, nothing changed, nothing joined from two places), with the number of the part it comes from, and its voice: "khalifa" where Dr. Khalifa says it in his own words, "quran" where it is a verse of the Quran he cites, "other" where another speaker or writer says it.

Keep scripture he cites and his own words apart: a position supported only by a cited verse is his reading of that verse, and the quote says so by its voice. Where the text records a question from someone else and his answer, the answer is his voice and the question is other. Where the text qualifies a position, keep the qualification in the statement. Do not merge positions that differ. List nothing the text does not support word for word.

The parts are numbered in brackets, each with where it sits (a page, or a moment of a recording).

Topics:
${topics.map((t) => `- ${t}`).join("\n")}

Answer with JSON: {"positions": [{"statement", "topics", "quotes": [{"part", "text", "voice"}]}]}.`;

const SCHEMA = {
  type: "object",
  properties: {
    positions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          statement: { type: "string" },
          topics: { type: "array", items: { type: "string" } },
          quotes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                part: { type: "integer" },
                text: { type: "string" },
                voice: { type: "string", enum: ["khalifa", "quran", "other"] },
              },
              required: ["part", "text", "voice"],
              additionalProperties: false,
            },
          },
        },
        required: ["statement", "topics", "quotes"],
        additionalProperties: false,
      },
    },
  },
  required: ["positions"],
  additionalProperties: false,
};

const stamp = (seconds: number) => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** Words only, one space, lower case: how a quote is matched to its part. */
const flat = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A work's text parts with their typed locations and hashes. */
async function readParts(db: Db, work: string): Promise<Part[]> {
  const rows = await everyRow((from, to) =>
    db
      .from("library_text_parts")
      .select("position,body,page,start_seconds,location_kind")
      .eq("work_id", work)
      .order("position")
      .range(from, to),
  );
  const parts: Part[] = [];
  for (const r of rows) {
    parts.push({
      position: r.position,
      body: r.body,
      location:
        r.location_kind === "time" ? stamp(Number(r.start_seconds ?? 0)) : `page ${r.page ?? "?"}`,
      hash: await sha256Hex(r.body),
    });
  }
  return parts;
}

/** A document of the Quran (the introduction, an appendix) as the Library holds it, with its blocks. */
interface DocumentWork {
  key: string;
  number: number;
  work: string;
  title: string;
  blocks: Array<{ position: number; body: string; page: string }>;
}

/** The introduction and the appendices: the Library work each is, and its blocks as text. */
async function readDocumentWorks(db: Db): Promise<DocumentWork[]> {
  const works = await everyRow((from, to) =>
    db.from("library_works").select("id,title,domain_ref").eq("format", "document").range(from, to),
  );
  const out: DocumentWork[] = [];
  for (const w of works) {
    const ref = (w.domain_ref ?? {}) as {
      kind?: string;
      key?: string;
      number?: number;
    };
    if (ref.kind !== "document" || !ref.key) continue;
    const rows = await everyRow((from, to) =>
      db
        .from("quran_document_blocks")
        .select("position,kind,content,page")
        .eq("document", ref.key ?? "")
        .order("position")
        .range(from, to),
    );
    out.push({
      key: ref.key,
      number: ref.number ?? 0,
      work: w.id,
      title: w.title,
      blocks: rows
        .map((b) => ({
          position: b.position,
          body: blockText({
            kind: b.kind,
            ...(b.content as Record<string, unknown>),
          }),
          page: b.page,
        }))
        .filter((b) => b.body.trim()),
    });
  }
  return out.sort((a, b) => a.number - b.number);
}

/**
 * The Quran's documents as sources, by their number: each part is one block of the document,
 * numbered as the block is, so a quote's part is where the Library can find it again.
 */
async function readAppendices(db: Db, keep: (number: number) => boolean): Promise<Source[]> {
  const out: Source[] = [];
  for (const d of await readDocumentWorks(db)) {
    if (!keep(d.number)) continue;
    const parts: Part[] = [];
    for (const b of d.blocks) {
      parts.push({
        position: b.position,
        body: b.body,
        location: `page ${b.page}`,
        hash: await sha256Hex(b.body),
      });
    }
    out.push({
      key: d.work,
      title: d.title,
      author: "Dr. Rashad Khalifa",
      kind: "appendix",
      parts,
    });
  }
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The drafts as SQL for pnpm db prod:run: each a proposed position for its work, with its quotes
 * checked again against production's text as the load runs, filed under its topics by name. A
 * draft of the first runs names a document by its key and a paragraph of its joined text; it is
 * placed on the Library work that document is, and each quote on the block that holds it.
 */
async function writeLoad(db: Db, dir: URL) {
  const drafts = await readLines<Draft>(new URL("drafts.jsonl", dir));
  const documents = new Map((await readDocumentWorks(db)).map((d) => [d.key, d]));
  const statements: string[] = [];
  let skipped = 0;
  let dropped = 0;
  for (const d of drafts) {
    const document = UUID.test(d.work) ? null : documents.get(d.work);
    const work = document ? document.work : UUID.test(d.work) ? d.work : null;
    if (!work) {
      skipped++;
      continue;
    }
    const evidence: Array<{ part: number; hash: string; text: string; voice: string }> = [];
    for (const e of d.evidence) {
      if (!document) {
        evidence.push(e);
        continue;
      }
      const block = document.blocks.find((b) => flat(b.body).includes(flat(e.text)));
      if (!block) {
        dropped++;
        continue;
      }
      evidence.push({ ...e, part: block.position });
    }
    if (!evidence.length) {
      skipped++;
      continue;
    }
    const w = `${lit(work)}::uuid`;
    const rows = evidence
      .map((e) => `(${e.part}, ${lit(e.hash)}, ${lit(e.text)}, ${lit(e.voice)})`)
      .join(", ");
    const topics = d.topics.map((t) => `public.library_slug(${lit(t)})`).join(", ");
    statements.push(
      [
        `with p as (insert into public.ai_positions (work_id, statement, voice, model) values (${w}, ${lit(
          d.statement,
        )}, ${lit(d.voice)}, ${lit(
          d.model,
        )}) on conflict (work_id, md5(lower(btrim(statement)))) do nothing returning id),`,
        `e as (insert into public.ai_position_evidence (position_id, part, location, part_hash, quote, voice, state) select p.id, v.part, public.ai_part_location(${w}, v.part), v.hash, v.quote, v.voice, case when public.ai_quote_found(v.quote, public.ai_part_body(${w}, v.part)) then 'valid' else 'invalid' end from p, (values ${rows}) as v(part, hash, quote, voice))`,
        topics
          ? `, t as (insert into public.ai_position_topics (position_id, topic_id) select p.id, t.id from p, public.library_topics t where t.slug in (${topics}))`
          : "",
        "select count(*) from p;",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  const sql = new URL("positions.sql", dir);
  await writeSql(
    sql,
    `${statements.length} AI positions with their quotes and topics, drafted by ${WRITER}, loaded as proposed.`,
    statements,
  );
  console.log(
    `${statements.length} positions in ${sql.pathname}; ${skipped} drafts skipped (no work or no quote placed), ${dropped} quotes not placed in a document`,
  );
}

/** The works a set names, each with its text. */
async function readSet(db: Db, set: PositionSet): Promise<Source[]> {
  const works = await everyRow((from, to) =>
    db
      .from("library_catalog")
      .select("id,title,author,format,shelf_title")
      .eq("status", "published")
      .in(
        "format",
        set === "newsletters"
          ? ["newsletter"]
          : set === "blog"
            ? ["article"]
            : ["book", "recording"],
      )
      .range(from, to),
  );
  const kindOf = (format: string | null): Source["kind"] =>
    format === "book"
      ? "book"
      : format === "newsletter"
        ? "newsletter"
        : format === "article"
          ? "post"
          : "recording";
  const out: Source[] = [];
  // Every issue, or every post of the blog, with its text: the community's writing, whole.
  if (set === "newsletters" || set === "blog") {
    for (const w of works) {
      const parts = await readParts(db, w.id ?? "");
      if (!parts.length) continue;
      out.push({
        key: w.id ?? "",
        title: w.title ?? "",
        author: w.author ?? "",
        kind: kindOf(w.format),
        parts,
      });
    }
    return out;
  }
  const primary = works.filter((w) => /khalifa/i.test(w.author ?? ""));
  if (set === "primary") {
    for (const w of primary) {
      if (w.format === "recording" && !PRIMARY_SHELVES.includes(w.shelf_title ?? "")) continue;
      const parts = await readParts(db, w.id ?? "");
      if (!parts.length) continue;
      out.push({
        key: w.id ?? "",
        title: w.title ?? "",
        author: w.author ?? "",
        kind: kindOf(w.format),
        parts,
      });
    }
    out.push(...(await readAppendices(db, () => true)));
    return out;
  }
  // The pilot: the two books, the longest sermons and programs, appendices 1 and 19.
  const sized = new Map<string, Part[]>();
  for (const w of primary) {
    sized.set(w.id ?? "", await readParts(db, w.id ?? ""));
  }
  const size = (id: string) => (sized.get(id) ?? []).reduce((n, p) => n + p.body.length, 0);
  const pick = (format: string, shelf: string, n: number) =>
    primary
      .filter((w) => w.format === format && (!shelf || w.shelf_title === shelf))
      .sort((a, b) => size(b.id ?? "") - size(a.id ?? ""))
      .slice(0, n);
  const chosen = [
    ...pick("book", "", 2),
    ...pick("recording", "Sermons", PILOT.sermons),
    ...pick("recording", "Programs", PILOT.programs),
  ];
  for (const w of chosen) {
    out.push({
      key: w.id ?? "",
      title: w.title ?? "",
      author: w.author ?? "",
      kind: kindOf(w.format),
      parts: sized.get(w.id ?? "") ?? [],
    });
  }
  out.push(...(await readAppendices(db, (n) => PILOT.appendices.includes(n))));
  return out;
}

/** A source's parts in runs that fit one request, split only between parts. */
function chunks(source: Source): Part[][] {
  const out: Part[][] = [];
  let run: Part[] = [];
  let size = 0;
  for (const p of source.parts) {
    if (size + p.body.length > CHUNK_CHARS && run.length) {
      out.push(run);
      run = [];
      size = 0;
    }
    run.push(p);
    size += p.body.length;
  }
  if (run.length) out.push(run);
  return out;
}

const text = (parts: Part[]) =>
  parts.map((p) => `[part ${p.position}, ${p.location}]\n${p.body}`).join("\n\n");

/**
 * With `trial`, the start of a work's title: its first run is read and the positions printed,
 * nothing kept.
 */
export async function writePositions(
  db: Db,
  {
    trial,
    set = "primary",
    tally = new Tally(),
  }: { trial?: string; set?: PositionSet; tally?: Tally } = {},
) {
  const dir = await folder("positions");
  await Deno.mkdir(new URL("raw/", dir), { recursive: true });
  // `--sql` loads what is drafted, asking for nothing more.
  if (Deno.args.includes("--sql")) {
    await writeLoad(db, dir);
    return;
  }
  let topics: string[] = [];
  try {
    const list = JSON.parse(await Deno.readTextFile(new URL("../topics/topics.json", dir)));
    topics = (list as Array<{ name: string }>).map((t) => t.name);
  } catch {
    throw new Error("write the topic list first: pnpm db ai:write topics --list");
  }
  const sources = await readSet(db, set);
  console.log(
    `${sources.length} works in the ${set} set, ${sources.reduce(
      (n, s) => n + s.parts.reduce((m, p) => m + p.body.length, 0),
      0,
    )} characters`,
  );
  const system = PROMPT(topics, set);
  const topicNames = new Map(topics.map((t) => [t.toLowerCase(), t]));
  const params = (parts: Part[]) => ({
    model: WRITER,
    max_tokens: 32000,
    thinking: { type: "adaptive" },
    output_config: {
      effort: "high",
      format: { type: "json_schema", schema: SCHEMA },
    },
    system,
    messages: [{ role: "user", content: text(parts) }],
  });

  /** The positions kept from one answer: each with its quotes found word for word in their parts. */
  const check = (source: Source, chunk: number, positions: Position[]) => {
    const byPos = new Map(source.parts.map((p) => [p.position, p]));
    const drafts: Draft[] = [];
    let quotes = 0;
    let invalid = 0;
    for (const p of positions) {
      const evidence: Draft["evidence"] = [];
      for (const q of p.quotes) {
        quotes++;
        const part = byPos.get(q.part);
        if (!part || !flat(part.body).includes(flat(q.text)) || !flat(q.text)) {
          invalid++;
          continue;
        }
        evidence.push({
          part: part.position,
          location: part.location,
          hash: part.hash,
          text: q.text,
          voice: q.voice,
        });
      }
      if (!evidence.length) continue;
      const names: string[] = [];
      for (const t of p.topics) {
        const name = topicNames.get(t.trim().toLowerCase());
        if (name && !names.includes(name)) names.push(name);
      }
      const statement = p.statement
        .replace(/\s*[\u2014\u2013]\s*/g, ", ")
        .replace(/\s+/g, " ")
        .trim();
      if (!statement) continue;
      const voice = evidence.some((e) => e.voice === "khalifa")
        ? "khalifa"
        : evidence.some((e) => e.voice === "quran")
          ? "quran"
          : "other";
      drafts.push({
        work: source.key,
        title: source.title,
        chunk,
        model: WRITER,
        statement,
        topics: names,
        voice,
        evidence,
      });
    }
    return { drafts, quotes, invalid };
  };

  if (trial) {
    const source = sources.find((s) => s.title.toLowerCase().startsWith(trial.toLowerCase()));
    if (!source) throw new Error(`no ${set} work titled ${trial}`);
    const parts = chunks(source)[0] ?? [];
    const { text: answer, stop } = await ask(params(parts), tally);
    const { drafts, quotes, invalid } = check(
      source,
      0,
      readJson<{ positions: Position[] }>(answer).positions,
    );
    for (const d of drafts) console.log(JSON.stringify(d));
    console.log(
      `${drafts.length} positions, ${quotes} quotes of which ${invalid} not word for word, stop ${stop}; spent ${tally}`,
    );
    return;
  }

  const draftsFile = new URL("drafts.jsonl", dir);
  const have = await readLines<Draft>(draftsFile);
  const doneFile = new URL("done.json", dir);
  let done: string[] = [];
  try {
    done = JSON.parse(await Deno.readTextFile(doneFile));
  } catch {
    // none yet
  }
  const report: Record<string, unknown>[] = [];
  const items = sources.flatMap((source) =>
    chunks(source).map((parts, chunk) => ({
      source,
      parts,
      chunk,
      id: `${source.key}:${chunk}`,
    })),
  );
  const todo = items.filter((i) => !done.includes(i.id));
  console.log(`${items.length} requests in all, ${todo.length} still to make`);
  const failed = await pool(
    todo,
    WIDTH,
    async ({ source, parts, chunk, id }) => {
      const { text: answer, stop } = await ask(params(parts), tally);
      await Deno.writeTextFile(
        new URL(`raw/${id.replace(/[^a-z0-9]+/gi, "-")}.json`, dir),
        JSON.stringify({ id, model: WRITER, stop, answer }, null, 2),
      );
      let positions: Position[] = [];
      try {
        positions = readJson<{ positions: Position[] }>(answer).positions;
      } catch {
        throw new Error("not JSON");
      }
      const { drafts, quotes, invalid } = check(source, chunk, positions);
      for (const d of drafts) {
        have.push(d);
        await appendLine(draftsFile, d);
      }
      report.push({
        work: source.key,
        title: source.title,
        chunk,
        parts: parts.length,
        chars: parts.reduce((n, p) => n + p.body.length, 0),
        positions: drafts.length,
        quotes,
        invalid,
        truncated: stop === "max_tokens",
      });
      done.push(id);
      await Deno.writeTextFile(doneFile, JSON.stringify(done));
      console.log(
        `${source.title} ${chunk}: ${drafts.length} positions, ${invalid} of ${quotes} quotes not word for word`,
      );
    },
    (i) => i.id,
    tally,
  );
  await Deno.writeTextFile(
    new URL(`report-${set}.json`, dir),
    JSON.stringify(
      {
        written: new Date().toISOString(),
        set,
        model: WRITER,
        spent: tally.toString(),
        requests: report,
        failed,
      },
      null,
      2,
    ),
  );
  console.log(
    `${have.length} draft positions in ${draftsFile.pathname}; spent this run ${tally}${
      failed.length ? `; failed: ${failed.length}` : ""
    }`,
  );
  if (tally.spent()) throw new CeilingReached(tally);
}
