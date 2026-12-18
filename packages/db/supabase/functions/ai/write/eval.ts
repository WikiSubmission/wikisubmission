// The questions SubmissionAI is tested on, asked of the chat's own path and scored: several runs a
// question, the checks code can make (eval-checks.ts), then a judge for what only reading can
// tell, one verdict per stated requirement (eval-report.ts). The questions are read from
// .written/eval/cases.json, which `--questions=<file>` copies in: they are kept out of the public
// tree, since a question a model was tuned on tests nothing. A run reads the database and writes
// none. Under .written/eval/<label>/ it keeps the answers (results.jsonl), each answer's trace
// (traces/), the verdicts (judged.jsonl), what gave no answer (errors.jsonl), the prompts in force
// (prompts.json) and the report (report.json, summary.md); held cases are kept apart under held/
// and enter the report as totals alone. `--plan` asks no model: it checks the cases against the
// Quran, writes the document an editor reviews them in, and says what a run would cost. Two more
// work over the answers a label already holds and write no new one: `--recheck` makes the code
// checks again from the kept traces, asking no model, and `--rejudge` gives again each verdict
// given under another brief or by another judge. Three more read kept answers and ask nothing
// (eval-compare.ts): `--against=<label>` sets this label beside an earlier one, question by
// question; `--sheet` writes the answers a person marks to check the judge; `--marks` reads the
// marked sheet and says where the two differ. `--prompts=<file>` answers under a draft of one or
// more prompts in place of the database's, so a change is measured before it is live. Either way
// the prompts are read once and held, so a run is one state of them from first answer to last.

import { AsyncLocalStorage } from "node:async_hooks";
import { type AiPromptId, VERSE_LANGUAGES, verseLanguageOf } from "../../_shared/contract/index.ts";
import type { Db } from "../../_shared/db.ts";
import { everyRow } from "../../_shared/db.ts";
import { AiError } from "../errors.ts";
import { chatModel, deepModel } from "../models.ts";
import { holdPrompts, loadPrompts, promptsNow } from "../prompts.ts";
import { answerFromLibrary, type Spent } from "../wikisubmission.ts";
import {
  appendLine,
  ask,
  CeilingReached,
  folder,
  pool,
  readDocuments,
  readJson,
  readLines,
  Tally,
  WRITER,
} from "./common.ts";
import {
  type Corpus,
  check,
  type EvalCase,
  kept,
  keysIn,
  plain,
  problemsIn,
  REPLY,
  readTrace,
  replyLine,
} from "./eval-checks.ts";
import {
  comparisonOf,
  comparisonPage,
  findingMarksOf,
  judgeCheckOf,
  type Kept,
  markerOf,
  marksOf,
  sheetOf,
  unreadOf,
} from "./eval-compare.ts";
import {
  JUDGE,
  JUDGE_BRIEF,
  judgeMessage,
  type Mode,
  type Report,
  type ReviewTexts,
  type Row,
  reportOf,
  reviewOf,
  scoreOf,
  summaryOf,
  VERDICT_SCHEMA,
  type Verdict,
} from "./eval-report.ts";

export interface EvalOptions {
  tally: Tally;
  /** Check the cases, write the review and the estimate, and ask no model. */
  plan: boolean;
  /** The run's folder: a baseline and the run after a change are two labels. */
  label: string;
  split: "open" | "held" | "all";
  ids?: string[];
  tags?: string[];
  /** Runs of each question on the fast chat, and of each marked question on the deeper one. */
  reps: number;
  deepReps: number;
  /** Whether the answers are judged, or left at what code checks. */
  judge: boolean;
  judgeModel?: string;
  /** One case by its id: answered once, checked, judged and printed, with nothing kept. */
  trial?: string;
  /** Check again the answers the label holds, from their kept traces: no model is asked. */
  recheck?: boolean;
  /** Judge again the answers the label holds whose verdict another brief or judge gave. */
  rejudge?: boolean;
  /** An earlier label this one is set against, question by question. */
  against?: string;
  /** Write the sheet a person marks to check the judge, of this many open answers. */
  sheet?: number;
  /** Read the marked sheet, and say where the judge and the person differ. */
  marks?: boolean;
  /** Answer under the draft in .written/eval/prompts-draft.json in place of the database's rows. */
  draft?: boolean;
}

const WIDTH = 4;
/** Verdicts asked for at once: the judge is not the chat's model, so it waits on none of its limits. */
const JUDGE_WIDTH = 6;
/** What an answer and its judging are taken to cost before a run has measured them. */
const GUESS = { fast: 0.01, deep: 0.25, judge: 0.15 };
/** Requests lost to the provider in a row before a run stops: the limit is the live service's too. */
const LOST_IN_A_ROW = 4;

interface Texts {
  corpus: Corpus;
  review: ReviewTexts;
  appendices: Set<number>;
  /** A verse in one of the site's translations, empty where the translation lacks it. */
  translated: (key: string, language: string) => string;
}

interface CasesFile {
  status?: string;
  cases: EvalCase[];
}

const unmarked = (text: string | null | undefined) =>
  (text ?? "").replace(/±/g, "").replace(/\s+/g, " ").trim();

/** The Quran, its notes and its appendices: what a quotation is checked against and a review prints. */
async function readTexts(db: Db): Promise<Texts> {
  const [chapters, verses, footnotes, headings, documents] = await Promise.all([
    everyRow((a, b) => db.from("quran_chapters").select("chapter_number, verse_count").range(a, b)),
    everyRow((a, b) => db.from("quran_verses").select("*").order("verse_index").range(a, b)),
    everyRow((a, b) => db.from("quran_footnotes").select("*").range(a, b)),
    everyRow((a, b) => db.from("quran_subtitles").select("*").range(a, b)),
    readDocuments(db),
  ]);
  const counts = new Map(chapters.map((c) => [c.chapter_number, c.verse_count]));
  // Every translation the site has: a verse quoted in any of them is the site's own words.
  const languages = Object.keys(VERSE_LANGUAGES);
  const column = (row: Record<string, unknown>, name: string) =>
    typeof row[name] === "string" ? (row[name] as string) : "";
  const texts: string[] = [];
  const tables: Array<Array<Record<string, unknown>>> = [verses, footnotes, headings];
  for (const language of [...languages, "arabic"]) {
    for (const rows of tables) {
      const joined = rows.map((r) => column(r, language)).join(" ");
      if (joined.trim()) texts.push(plain(joined));
    }
  }
  texts.push(plain(documents.map((d) => `${d.title} ${d.text}`).join(" ")));
  const verse = new Map<string, string>();
  const english = new Map<string, string>();
  const rowOf = new Map<string, Record<string, unknown>>();
  for (const v of verses) {
    if (v.verse_number < 1) continue;
    english.set(v.verse_id, unmarked(v.english));
    rowOf.set(v.verse_id, v);
    verse.set(v.verse_id, plain([...languages, "arabic"].map((l) => column(v, l)).join(" ")));
  }
  const footnote = new Map(footnotes.map((f) => [f.verse_id, unmarked(f.english)]));
  const heading = new Map(headings.map((h) => [h.verse_id, unmarked(h.english)]));
  const titles = new Map(documents.map((d) => [d.number, d.title]));
  return {
    corpus: { texts, verse, verseCount: (chapter) => counts.get(chapter) ?? 0 },
    review: {
      verse: (key) => english.get(key) ?? "",
      heading: (key) => heading.get(key) ?? "",
      footnote: (key) => footnote.get(key) ?? "",
      appendix: (number) => titles.get(number) ?? "",
    },
    appendices: new Set(documents.map((d) => d.number).filter((n) => n > 0)),
    translated: (key, language) => unmarked(column(rowOf.get(key) ?? {}, language)),
  };
}

/** The request the chat's path last sent to Claude for the answer now being written, by its run. */
const running = new AsyncLocalStorage<{ body: unknown }>();
let watching = false;

/**
 * Keeps, for each answer, the last request its path sent to Claude: the system prompt and the
 * whole exchange before the reply that became the answer. Read off the wire here rather than
 * handed out by the service, so a test changes nothing a reader's answer runs through.
 */
function watchRequests() {
  if (watching) return;
  watching = true;
  const send = globalThis.fetch;
  globalThis.fetch = ((input: Request | URL | string, init?: RequestInit) => {
    const held = running.getStore();
    const url = input instanceof Request ? input.url : String(input);
    if (held && typeof init?.body === "string" && url.endsWith("/v1/messages")) {
      try {
        held.body = JSON.parse(init.body);
      } catch {
        // Not a request to keep.
      }
    }
    return send(input, init);
  }) as typeof fetch;
}

interface Item {
  c: EvalCase;
  mode: Mode;
  rep: number;
  id: string;
}

function itemsOf(cases: EvalCase[], reps: number, deepReps: number): Item[] {
  const out: Item[] = [];
  for (const c of cases) {
    for (let rep = 1; rep <= reps; rep++)
      out.push({ c, mode: "fast", rep, id: `${c.id}:fast:${rep}` });
    if (!c.deep) continue;
    for (let rep = 1; rep <= deepReps; rep++)
      out.push({ c, mode: "deep", rep, id: `${c.id}:deep:${rep}` });
  }
  return out;
}

const NO_USAGE = {
  input_tokens: 0,
  output_tokens: 0,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
};

/** What the model read before an answer: what it searched for, and what its prompt handed it. */
interface Read {
  evidence: string;
  given: string;
}
const readOf = (trace: { evidence: string; given: string }): Read => ({
  evidence: trace.evidence,
  given: trace.given,
});

/** One answer through the chat's own path, as a signed-out reader's client asks for it. */
async function answer(
  item: Item,
  texts: Texts,
  tally: Tally,
): Promise<{ row: Row; request: unknown; replied?: unknown; read: Read }> {
  const { c, mode, rep } = item;
  const own = new Tally(Number.POSITIVE_INFINITY);
  const seen: { spent: Spent | null } = { spent: null };
  const held: { body: unknown } = { body: null };
  const second: { body: unknown } = { body: null };
  const started = Date.now();
  let text = "";
  let sources: Row["sources"] = [];
  let truncated = false;
  let error = "";
  try {
    const got = await running.run(held, () =>
      answerFromLibrary(c.question, "chat", new AbortController().signal, c.turns ?? [], {
        deep: mode === "deep",
        cards: true,
        translation: verseLanguageOf(c.translation),
        // Watched, as a reader's is, so the time to the first words is measured.
        onText: () => {},
        onUsage: (s) => {
          seen.spent = s;
          tally.add(s.model, { ...s.usage });
          own.add(s.model, { ...s.usage });
        },
      }),
    );
    text = got.text;
    sources = got.sources;
    truncated = got.truncated === true;
    // A teaching question is an exchange: the reader says something back, and the reply to that
    // is asked for with the first reply as the conversation's last turn, as a client sends it.
    if (c.register === "teach" && text) {
      const back = c.reply ?? REPLY;
      const again = await running.run(second, () =>
        answerFromLibrary(
          back,
          "chat",
          new AbortController().signal,
          [...(c.turns ?? []), { role: "user", text: c.question }, { role: "assistant", text }],
          {
            deep: mode === "deep",
            cards: true,
            translation: verseLanguageOf(c.translation),
            onText: () => {},
            onUsage: (s) => {
              tally.add(s.model, { ...s.usage });
              own.add(s.model, { ...s.usage });
            },
          },
        ),
      );
      text = `${text}\n\n${replyLine(back)}\n\n${again.text}`;
      sources = [
        ...sources,
        ...again.sources.filter((s) => !sources.some((k) => k.label === s.label)),
      ];
      truncated = truncated || again.truncated === true;
    }
  } catch (failure) {
    // A decline or an empty reply is the answer a reader would have had; anything else is the
    // provider's or the network's, and the item is tried again.
    if (!(failure instanceof AiError) || (failure.kind !== "declined" && failure.kind !== "shape"))
      throw failure;
    error = `${failure.kind}: ${failure.message}`;
  }
  const trace = bothTraces(held.body, second.body);
  const shown: Record<string, number> = {};
  for (const s of trace.shown) {
    shown[s.kind] = (shown[s.kind] ?? 0) + 1;
    if (s.community) shown.community = (shown.community ?? 0) + 1;
  }
  const spent = seen.spent;
  const row: Row = {
    id: item.id,
    case: c.id,
    mode,
    rep,
    text,
    sources,
    truncated,
    ...(error ? { error } : {}),
    model: spent?.model ?? "",
    rounds: spent?.rounds ?? 0,
    usage: { ...(spent?.usage ?? NO_USAGE) },
    ms: Date.now() - started,
    found_ms: spent?.timing?.found_ms ?? 0,
    first_ms: spent?.timing?.first_ms ?? null,
    dollars: own.dollars(),
    tools: trace.tools.map((t) => t.name),
    shown,
    checks: error ? [] : check(c, { text, sources, truncated }, texts.corpus, trace),
  };
  return {
    row,
    request: kept(held.body),
    ...(second.body ? { replied: kept(second.body) } : {}),
    read: readOf(trace),
  };
}

/**
 * What an answer's path read: the one request's trace, or an exchange's two as one, since the
 * second request carries the first reply and not the passages it was written from.
 */
function bothTraces(first: unknown, replied: unknown): ReturnType<typeof readTrace> {
  const a = readTrace(first);
  if (!replied) return a;
  const b = readTrace(replied);
  return {
    ...b,
    tools: [...a.tools, ...b.tools],
    shown: [...a.shown, ...b.shown],
    evidence: `${a.evidence}\n\n${b.evidence}`,
  };
}

/** What an answer was written from, as the run that wrote it kept its requests. */
async function keptTrace(dir: URL, c: EvalCase, id: string): Promise<ReturnType<typeof readTrace>> {
  const file = fileIn(dir, c, `traces/${id.replaceAll(":", "_")}.json`);
  const kept = JSON.parse(await Deno.readTextFile(file)) as {
    request?: unknown;
    replied?: unknown;
  };
  return bothTraces(kept.request, kept.replied);
}

/**
 * The words of every verse an answer cites, with its heading and footnote, for the judge: in
 * English, and in the reader's translation where that is another.
 */
function citedVerses(text: string, texts: Texts, translation: string): string {
  const { cited } = keysIn(text, texts.corpus.verseCount);
  return [...cited]
    .slice(0, 80)
    .flatMap((key) => {
      const verse = texts.review.verse(key);
      if (!verse) return [];
      const heading = texts.review.heading(key);
      const note = texts.review.footnote(key);
      const theirs = translation === "english" ? "" : texts.translated(key, translation);
      return [
        ...(heading ? [`[Heading before ${key}, not the verse's words: ${heading}]`] : []),
        `${key} ${verse}`,
        ...(theirs ? [`[${key} in the reader's translation, ${translation}: ${theirs}]`] : []),
        ...(note ? [`[Footnote to ${key}, not the verse's words: ${note}]`] : []),
      ];
    })
    .join("\n");
}

async function judge(
  c: EvalCase,
  row: Row,
  read: Read,
  texts: Texts,
  model: string,
  tally: Tally,
): Promise<Verdict> {
  const { text } = await ask(
    {
      model,
      // Room for the thinking as well as the verdict: a small bound is spent before a word is written.
      max_tokens: 12_000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: VERDICT_SCHEMA } },
      system: JUDGE,
      messages: [
        {
          role: "user",
          content: judgeMessage(
            c,
            row,
            citedVerses(row.text, texts, verseLanguageOf(c.translation)),
            read.evidence,
            read.given,
          ),
        },
      ],
    },
    tally,
  );
  return {
    ...readJson<Omit<Verdict, "id" | "model" | "brief">>(text),
    id: row.id,
    model,
    brief: JUDGE_BRIEF,
  };
}

const fileIn = (dir: URL, c: EvalCase, name: string) =>
  new URL(c.set === "held" ? `held/${name}` : name, dir);

async function readCases(): Promise<CasesFile> {
  const file = new URL("cases.json", await folder("eval"));
  try {
    return JSON.parse(await Deno.readTextFile(file)) as CasesFile;
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) throw error;
    throw new Error(
      "No questions to ask: pass --questions=<file> to copy a cases file into .written/eval/cases.json.",
    );
  }
}

async function readReport(label: string): Promise<Report | null> {
  try {
    return JSON.parse(
      await Deno.readTextFile(new URL(`${label}/report.json`, await folder("eval"))),
    ) as Report;
  } catch {
    return null;
  }
}

/** Prompt bodies to answer under in place of the database's: a change tried before it is live. */
async function readDraft(): Promise<Partial<Record<AiPromptId, string>>> {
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

/** Every answer and verdict a label holds, the last verdict given for an answer standing. */
async function keptOf(label: string): Promise<Kept> {
  const dir = new URL(`${label}/`, await folder("eval"));
  const rows = new Map<string, Row>();
  const verdicts = new Map<string, Verdict>();
  for (const name of ["results.jsonl", "held/results.jsonl"])
    for (const row of await readLines<Row>(new URL(name, dir))) rows.set(row.id, row);
  for (const name of ["judged.jsonl", "held/judged.jsonl"])
    for (const v of await readLines<Verdict>(new URL(name, dir))) verdicts.set(v.id, v);
  if (!rows.size) throw new Error(`${label} holds no answers.`);
  return { label, rows: [...rows.values()], verdicts: [...verdicts.values()] };
}

/** What is read from kept answers alone: a comparison, the sheet to mark, the marks read back. */
async function readKept(db: Db, cases: EvalCase[], options: EvalOptions) {
  const kept = await keptOf(options.label);
  const dir = await folder(`eval/${options.label}`);
  const write = async (name: string, page: string) => {
    await Deno.writeTextFile(new URL(name, dir), page);
    return new URL(name, dir).pathname;
  };
  if (options.against) {
    const page = comparisonPage(comparisonOf(cases, await keptOf(options.against), kept));
    console.log(page);
    console.log(`comparison in ${await write(`against-${options.against}.md`, page)}`);
  }
  if (options.sheet) {
    const file = new URL("marking.md", dir);
    // A sheet already marked is a person's work: it is never written over, whatever its marks.
    const old = await Deno.readTextFile(file).catch(() => "");
    const marked = marksOf(old).length + findingMarksOf(old).length + unreadOf(old).length;
    if (marked)
      throw new Error(`${file.pathname} holds marks: move it aside before writing another.`);
    // The words of the verses a finding names are printed with it, for the person to judge by.
    const { review } = await readTexts(db);
    const sheet = sheetOf(cases, kept, options.sheet, review.verse);
    console.log(`sheet to mark in ${await write("marking.md", sheet)}`);
  }
  if (options.marks) {
    const sheet = await Deno.readTextFile(new URL("marking.md", dir)).catch(() => "");
    // A mark the sheet did not ask for is sent back to whoever made it, never guessed at.
    const unread = unreadOf(sheet);
    if (unread.length)
      throw new Error(
        `${new URL("marking.md", dir).pathname} holds ${unread.length} marks it does not ask for:\n${unread.map((u) => `- ${u}`).join("\n")}`,
      );
    const marks = marksOf(sheet);
    const findings = findingMarksOf(sheet);
    if (!marks.length && !findings.length)
      throw new Error(`No marks in ${new URL("marking.md", dir).pathname}: --sheet writes it.`);
    const page = judgeCheckOf(cases, kept, marks, findings, markerOf(sheet));
    console.log(page);
    console.log(`the judge's check in ${await write("judge-check.md", page)}`);
  }
}

/** Asks the test questions, checks and judges the answers, and writes the report. */
export async function writeEval(db: Db, options: EvalOptions) {
  const { tally, label } = options;
  const file = await readCases();
  if (options.against || options.sheet || options.marks)
    return await readKept(db, file.cases, options);
  const texts = await readTexts(db);
  const problems = problemsIn(
    file.cases,
    texts.corpus.verseCount,
    texts.appendices,
    new Set(Object.keys(VERSE_LANGUAGES)),
  );
  if (problems.length) throw new Error(`The cases need correcting:\n${problems.join("\n")}`);

  const chosen = file.cases.filter(
    (c) =>
      (options.split === "all" || c.set === options.split) &&
      (!options.ids?.length || options.ids.includes(c.id)) &&
      (!options.tags?.length || options.tags.some((t) => c.tags.includes(t))),
  );
  const judgeModel = options.judgeModel ?? WRITER;

  if (options.plan) {
    const root = await folder("eval");
    await Deno.writeTextFile(
      new URL("review.md", root),
      reviewOf(file.status ?? "", file.cases, texts.review),
    );
    const items = itemsOf(chosen, options.reps, options.deepReps);
    // A run already made says what an answer costs; before one, a guess stands in.
    const measured = (await readReport(label)) ?? (await readReport("pilot"));
    const each = measured?.perAnswer ?? GUESS;
    // A teaching question is answered twice, the second time to what the reader says back.
    const replies = (mode: Mode) =>
      items
        .filter((i) => i.mode === mode)
        .reduce((n, i) => n + (i.c.register === "teach" ? 2 : 1), 0);
    const fast = replies("fast");
    const deep = replies("deep");
    const cost =
      fast * each.fast + deep * each.deep + (options.judge ? items.length * each.judge : 0);
    console.log(
      [
        `${file.cases.length} cases, every reference a real verse, footnote or appendix: ${file.cases.filter((c) => c.set === "held").length} held back.`,
        `This run: ${chosen.length} cases, ${fast} fast replies and ${deep} deeper in ${items.length} answers${options.judge ? `, each answer judged by ${judgeModel}` : ", not judged"}.`,
        `About $${cost.toFixed(2)} at the list price (${measured ? `measured in ${measured.label}` : "a guess until a pilot measures it"}: $${each.fast.toFixed(4)} a fast answer, $${each.deep.toFixed(3)} a deeper one, $${each.judge.toFixed(3)} a verdict).`,
        `The review document is ${new URL("review.md", root).pathname}`,
      ].join("\n"),
    );
    return;
  }

  // A run over kept answers writes none, so it reads no prompt and watches no request.
  const overKept = options.recheck === true || options.rejudge === true;
  let drafts: string[] = [];
  if (!overKept || options.trial) {
    watchRequests();
    await loadPrompts(new AbortController().signal);
    // Read once and held: an edit on the dashboard while a run is under way would otherwise
    // reach its later answers, and one label would hold two states of the prompts.
    const draft = options.draft ? await readDraft() : {};
    drafts = Object.keys(draft).sort();
    holdPrompts({ ...promptsNow(), ...draft });
    if (drafts.length)
      console.log(`Answering under a draft of ${drafts.join(", ")}: not what production runs.`);
  }

  if (options.trial) {
    const c = file.cases.find((x) => x.id === options.trial);
    if (!c) throw new Error(`no case named ${options.trial}`);
    const mode: Mode = options.reps > 0 ? "fast" : "deep";
    const got = await answer({ c, mode, rep: 1, id: `${c.id}:trial:1` }, texts, tally);
    const verdict =
      options.judge && !got.row.error
        ? await judge(c, got.row, got.read, texts, judgeModel, tally)
        : undefined;
    console.log(got.row.text || got.row.error);
    console.log(
      JSON.stringify(
        { ...got.row, text: undefined, verdict, score: scoreOf(c, got.row, verdict) },
        null,
        2,
      ),
    );
    console.log(`spent ${tally}`);
    return;
  }

  const dir = await folder(`eval/${label}`);
  await folder(`eval/${label}/traces`);
  await folder(`eval/${label}/held/traces`);
  const earlier = await readReport(label);
  // Kept answers were written under the models and from the database their own run names.
  const models =
    overKept && earlier
      ? { ...earlier.models, judge: options.rejudge ? judgeModel : earlier.models.judge }
      : { fast: chatModel(), deep: deepModel(), judge: judgeModel };
  const database =
    overKept && earlier
      ? earlier.database
      : new URL(Deno.env.get("SUPABASE_URL") ?? "http://unknown").hostname;
  if (!overKept) {
    // One label is one state of the prompts: answers under two would average two systems.
    const inForce = JSON.stringify({
      models: { fast: models.fast, deep: models.deep },
      prompts: promptsNow(),
    });
    const promptsFile = new URL("prompts.json", dir);
    const before = await Deno.readTextFile(promptsFile).catch(() => null);
    if (before !== null && before !== inForce)
      throw new Error(
        `The prompts or the models changed since ${label} began: its answers were written under others. Give this run another --label.`,
      );
    await Deno.writeTextFile(promptsFile, inForce);
  }

  const byId = new Map(file.cases.map((c) => [c.id, c]));
  const chosenIds = new Set(chosen.map((c) => c.id));
  const rows = new Map<string, Row>();
  for (const name of ["results.jsonl", "held/results.jsonl"]) {
    const lines = await readLines<Row>(new URL(name, dir));
    if (!options.recheck) {
      for (const row of lines) rows.set(row.id, row);
      continue;
    }
    // The checks again, as the code now makes them, from what each answer's run kept of it.
    const again: Row[] = [];
    for (const row of lines) {
      const c = byId.get(row.case);
      const trace =
        c && chosenIds.has(c.id) && !row.error
          ? await keptTrace(dir, c, row.id).catch(() => null)
          : null;
      again.push(c && trace ? { ...row, checks: check(c, row, texts.corpus, trace) } : row);
    }
    if (again.length)
      await Deno.writeTextFile(
        new URL(name, dir),
        again.map((row) => `${JSON.stringify(row)}\n`).join(""),
      );
    for (const row of again) rows.set(row.id, row);
  }
  // Kept answers are taken as they stand, however many runs of each their own run asked for.
  const items = overKept
    ? [...rows.values()].flatMap((row): Item[] => {
        const c = byId.get(row.case);
        return c && chosenIds.has(c.id) ? [{ c, mode: row.mode, rep: row.rep, id: row.id }] : [];
      })
    : itemsOf(chosen, options.reps, options.deepReps);
  if (overKept && !items.length)
    throw new Error(
      `${label} holds no answer to the cases named: a run without the flag writes them.`,
    );
  const todo = overKept ? [] : items.filter((i) => !rows.has(i.id));
  console.log(
    overKept
      ? `${items.length} kept answers${options.recheck ? ", checked again" : ""}`
      : `${items.length} answers in all, ${todo.length} still to write`,
  );
  const readBy = new Map<string, Read>();
  let lost = 0;
  const failed = await pool(
    todo,
    WIDTH,
    async (item) => {
      if (lost >= LOST_IN_A_ROW) {
        const why = `${lost} requests in a row were lost to the provider, so the run stopped rather than press on the organization's limit`;
        console.error(why);
        throw new CeilingReached(tally, why);
      }
      let got: Awaited<ReturnType<typeof answer>>;
      try {
        got = await answer(item, texts, tally);
        lost = 0;
      } catch (error) {
        lost++;
        throw error;
      }
      rows.set(item.id, got.row);
      readBy.set(item.id, got.read);
      await appendLine(fileIn(dir, item.c, "results.jsonl"), got.row);
      if (got.row.error)
        await appendLine(fileIn(dir, item.c, "errors.jsonl"), {
          id: item.id,
          error: got.row.error,
        });
      await Deno.writeTextFile(
        fileIn(dir, item.c, `traces/${item.id.replaceAll(":", "_")}.json`),
        JSON.stringify(
          {
            id: item.id,
            question: item.c.question,
            answer: got.row.text,
            request: got.request,
            ...(got.replied ? { replied: got.replied } : {}),
          },
          null,
          2,
        ),
      );
    },
    (item) => item.id,
    tally,
  );

  const verdicts = new Map<string, Verdict>();
  for (const name of ["judged.jsonl", "held/judged.jsonl"])
    for (const v of await readLines<Verdict>(new URL(name, dir))) verdicts.set(v.id, v);
  const beforeJudging = tally.dollars();
  let judgeFailed: string[] = [];
  let judgedNow = 0;
  // A check made again asks no model, unless the verdicts are asked for again with it.
  if (options.judge && (!options.recheck || options.rejudge)) {
    const due = (verdict: Verdict | undefined) =>
      !verdict ||
      (options.rejudge === true && (verdict.brief !== JUDGE_BRIEF || verdict.model !== judgeModel));
    const toJudge = items.flatMap((item) => {
      const row = rows.get(item.id);
      return row && !row.error && due(verdicts.get(item.id)) ? [{ item, row }] : [];
    });
    console.log(`${toJudge.length} answers to judge`);
    let refused = 0;
    let toldNothing = 0;
    judgeFailed = await pool(
      toJudge,
      JUDGE_WIDTH,
      async ({ item, row }) => {
        const c = byId.get(row.case);
        if (!c) return;
        if (refused >= LOST_IN_A_ROW) {
          const why = `${refused} verdicts in a row failed, so the judging stopped rather than press on the organization's limit`;
          console.error(why);
          throw new CeilingReached(tally, why);
        }
        // An answer written by an earlier run is judged from its kept trace.
        const read = readBy.get(item.id) ?? readOf(await keptTrace(dir, c, item.id));
        if (!read.given) toldNothing++;
        let verdict: Verdict;
        try {
          verdict = await judge(c, row, read, texts, judgeModel, tally);
          refused = 0;
        } catch (error) {
          refused++;
          throw error;
        }
        judgedNow++;
        verdicts.set(item.id, verdict);
        await appendLine(fileIn(dir, c, "judged.jsonl"), verdict);
      },
      ({ item }) => `judge ${item.id}`,
      tally,
    );
    // A prompt whose practices the judge cannot find has its own figures counted against it.
    if (toldNothing)
      console.log(
        `${toldNothing} answers were judged with nothing told as already shown: their system prompt names no practices, in <practices> tags or as numbered rulings.`,
      );
  }

  const wanted = new Set(items.map((i) => i.id));
  const report = reportOf(
    file.cases,
    [...rows.values()].filter((r) => wanted.has(r.id)),
    [...verdicts.values()].filter((v) => wanted.has(v.id)),
    {
      label,
      written: new Date().toISOString(),
      database,
      models,
      drafts: overKept && earlier ? (earlier.drafts ?? []) : drafts,
      // A run that asked no model keeps what the one before it spent.
      spent: tally.dollars() > 0 || !earlier ? tally.toString() : earlier.spent,
      failed: [...failed, ...judgeFailed],
      judgeDollars: tally.dollars() - beforeJudging,
      judgedNow,
    },
  );
  // A run that judged nothing new keeps the cost an earlier one measured.
  if (!report.perAnswer.judge && earlier?.perAnswer.judge)
    report.perAnswer.judge = earlier.perAnswer.judge;
  await Deno.writeTextFile(new URL("report.json", dir), JSON.stringify(report, null, 2));
  const summary = summaryOf(report);
  await Deno.writeTextFile(new URL("summary.md", dir), summary);
  console.log(summary);
  console.log(`report in ${new URL("summary.md", dir).pathname}; spent this run ${tally}`);
  if (tally.spent()) throw new CeilingReached(tally);
}
