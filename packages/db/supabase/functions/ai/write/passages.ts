// The passages a theme's or a figure's page opens with (library_topic_passages), chosen ahead by
// Claude from the verses the verse notes tag with the subject, a few in reading order, and checked
// here against those verses. Kept in .written/passages as written.jsonl and passages.sql, which
// replaces each subject's passages. A subject that has passages is left alone.
import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { readSubjects, type Subject } from "../../_shared/subjects.ts";
import { lit } from "../sql.ts";
import {
  appendLine,
  ask,
  folder,
  pool,
  readJson,
  readLines,
  Tally,
  WRITER,
  writeSql,
} from "./common.ts";

const LEAST = 3;
/** Fewer for a subject named in fewer places: Elisha's verses are 6:86 and 38:48. */
const leastFor = (runs: unknown[]) => Math.min(LEAST, runs.length);
const MOST = 8;
/** The most verses one passage runs: a theme is read in short passages, a story at length. */
const LONGEST = { theme: 12, figure: 40 } as const;
const WIDTH = 4;

interface Written {
  topic: string;
  title: string;
  passages: string[];
}

/** Verses the notes tag with a subject, in runs of consecutive verses within one sura. */
interface Run {
  chapter: number;
  from: number;
  to: number;
  verses: Array<{ verse: number; english: string }>;
}

const PROMPT = (s: Subject, least: number) =>
  `You choose the passages a page on WikiSubmission's Quran reader opens with, for ${s.kind === "figure" ? s.title : `the theme ${s.title}`}, in Dr. Rashad Khalifa's translation, Quran: The Final Testament. A reader new to the subject reads them in the order given, one after another, so choose the passages that show it best and order them as they read best: ${
    s.kind === "figure"
      ? `the story's main episodes in the order they happen, each passage telling ${s.title}'s own story, never another's.`
      : `the plainest statement of the theme first, then what deepens it, each passage speaking to ${s.title.toLowerCase()} directly.`
  }
Choose ${least} to ${MOST} passages from the verses given, which are those the reader's notes tag with the subject, in runs of consecutive verses. A passage is one verse or a range of consecutive verses within one run, at most ${LONGEST[s.kind]} verses, written "chapter:verse" or "chapter:from-to". No two passages overlap. Answer with JSON: {"passages": ["2:153", "12:4-6"]}.`;

const SCHEMA = {
  type: "object",
  properties: { passages: { type: "array", items: { type: "string" } } },
  required: ["passages"],
  additionalProperties: false,
};

/** The verses tagged with the subject, read with their text and gathered into runs. */
async function readRuns(db: Db, title: string): Promise<Run[]> {
  const notes = await everyRow(
    (from, to) =>
      db
        .from("quran_verse_notes")
        .select("chapter_number, verse_number")
        .contains("topics", [title])
        .order("chapter_number")
        .order("verse_number")
        .range(from, to),
    `verse notes for ${title}`,
  );
  const verses = await everyRow(
    (from, to) =>
      db
        .from("quran_verses")
        .select("chapter_number, verse_number, english")
        .in(
          "verse_id",
          notes.map((n) => `${n.chapter_number}:${n.verse_number}`),
        )
        .order("chapter_number")
        .order("verse_number")
        .range(from, to),
    `verses for ${title}`,
  );
  const runs: Run[] = [];
  for (const v of verses) {
    const last = runs.at(-1);
    if (last && last.chapter === v.chapter_number && last.to === v.verse_number - 1) {
      last.to = v.verse_number;
      last.verses.push({ verse: v.verse_number, english: v.english });
    } else
      runs.push({
        chapter: v.chapter_number,
        from: v.verse_number,
        to: v.verse_number,
        verses: [{ verse: v.verse_number, english: v.english }],
      });
  }
  return runs;
}

/**
 * The passages as kept: each a verse or a range inside one run and within the subject's length,
 * none overlapping another, as many as the page takes, or one a run where there are fewer runs.
 * Throws with what is wrong.
 */
export function checkPassages(
  passages: string[],
  runs: Array<Pick<Run, "chapter" | "from" | "to">>,
  longest: number,
): string[] {
  const least = leastFor(runs);
  if (passages.length < least || passages.length > MOST)
    throw new Error(`${passages.length} passages; a page opens with ${least} to ${MOST}`);
  const taken: Array<{ chapter: number; from: number; to: number }> = [];
  return passages.map((p) => {
    const m = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(p.trim());
    if (!m) throw new Error(`"${p}" is not a reference`);
    const chapter = Number(m[1]);
    const from = Number(m[2]);
    const to = m[3] ? Number(m[3]) : from;
    if (to < from) throw new Error(`"${p}" runs backward`);
    if (to - from + 1 > longest) throw new Error(`"${p}" is longer than ${longest} verses`);
    if (!runs.some((r) => r.chapter === chapter && r.from <= from && to <= r.to))
      throw new Error(`"${p}" is not within the verses tagged with the subject`);
    if (taken.some((t) => t.chapter === chapter && t.from <= to && from <= t.to))
      throw new Error(`"${p}" overlaps another passage`);
    taken.push({ chapter, from, to });
    return to === from ? `${chapter}:${from}` : `${chapter}:${from}-${to}`;
  });
}

async function choose(db: Db, s: Subject, tally: Tally): Promise<string[]> {
  const runs = await readRuns(db, s.title);
  if (!runs.length) throw new Error("no verse is tagged with it");
  const given = runs
    .map(
      (r) =>
        `<run ${r.chapter}:${r.from === r.to ? r.from : `${r.from}-${r.to}`}>\n${r.verses
          .map((v) => `[${r.chapter}:${v.verse}] ${v.english}`)
          .join("\n")}\n</run>`,
    )
    .join("\n");
  const { text } = await ask(
    {
      model: WRITER,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: PROMPT(s, leastFor(runs)),
      messages: [{ role: "user", content: `The ${s.kind}: ${s.title}\n\n${given}` }],
    },
    tally,
  );
  return checkPassages(readJson<{ passages: string[] }>(text).passages, runs, LONGEST[s.kind]);
}

/** With `trial`, a subject's title: its passages are chosen and printed, nothing kept. */
export async function writePassages(
  db: Db,
  { trial, tally = new Tally() }: { trial?: string; tally?: Tally } = {},
) {
  const dir = await folder("passages");
  const subjects = await readSubjects(db);
  if (!subjects.length)
    throw new Error("no topic is a theme or a figure; set the topics' kind first");
  if (trial) {
    const s = subjects.find((x) => x.title.toLowerCase() === trial.toLowerCase());
    if (!s) throw new Error(`no theme or figure named ${trial}`);
    console.log(`${(await choose(db, s, tally)).join(", ")}\nspent ${tally}`);
    return;
  }

  const file = new URL("written.jsonl", dir);
  const written = await readLines<Written>(file);
  const done = new Set(written.map((w) => w.topic));
  const pending = subjects.filter((s) => !s.passages.length && !done.has(s.id));
  console.log(`${subjects.length} themes and figures; ${pending.length} still to choose`);
  const failed = await pool(
    pending,
    WIDTH,
    async (s) => {
      const line: Written = { topic: s.id, title: s.title, passages: await choose(db, s, tally) };
      written.push(line);
      await appendLine(file, line);
      console.log(`${s.title}: ${line.passages.join(", ")}; spent ${tally}`);
    },
    (s) => s.title,
    tally,
  );

  // Each subject's passages replaced whole, so a second run of the file changes nothing.
  const statements = written.flatMap((w) => [
    `delete from public.library_topic_passages where topic_id = ${lit(w.topic)};`,
    `insert into public.library_topic_passages (topic_id, position, ref) values ${w.passages
      .map((ref, i) => `(${lit(w.topic)}, ${i + 1}, ${lit(ref)})`)
      .join(", ")};`,
  ]);
  const sql = new URL("passages.sql", dir);
  await writeSql(
    sql,
    `The passages of ${written.length} themes and figures, chosen by ${WRITER}.`,
    statements,
  );
  console.log(
    `${written.length} subjects in ${sql.pathname}; spent this run ${tally}${failed.length ? `; failed: ${failed.join(", ")}` : ""}`,
  );
}
