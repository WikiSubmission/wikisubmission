// What a run of the test questions comes to (pnpm db ai:write eval): the judge's brief and the shape
// of its verdict, an answer's score from the code's checks and that verdict, the report over every
// answer, and the document an editor reviews the questions in. Pure: the runner (eval.ts) asks the
// models and reads and writes the files. Held cases are reported only as totals, so nobody tunes a
// prompt to a question they were shown failing.

import type { AiSource } from "../../_shared/contract/index.ts";
import { superscript } from "../citations.ts";
import { broken, type Check, type EvalCase, keysOf, referencesOf } from "./eval-checks.ts";

/** The chat with Fast on, and the deeper chat a signed-in reader may choose. */
export type Mode = "fast" | "deep";

/** One answer to one case, as a run keeps it. */
export interface Row {
  /** `<case>:<mode>:<run>`. */
  id: string;
  case: string;
  mode: Mode;
  rep: number;
  text: string;
  sources: AiSource[];
  /** First source of the second reply. Earlier runs merged the two lists by label. */
  replyStart?: number;
  truncated: boolean;
  /** Set when the chat's path gave no answer: why. */
  error?: string;
  model: string;
  rounds: number;
  usage: Record<string, number>;
  ms: number;
  found_ms: number;
  first_ms: number | null;
  dollars: number;
  /** The tools the model called, in order. */
  tools: string[];
  /** How many passages of each kind the model was shown. */
  shown: Record<string, number>;
  checks: Check[];
}

export interface Flag {
  found: boolean;
  quote: string;
}
export interface Claim {
  claim: string;
  why: string;
}

/** The judge's reading of one answer: a verdict for each stated requirement, then the general ones. */
export interface Verdict {
  id: string;
  model: string;
  /** Which wording of the judge's brief gave it, so verdicts under two briefs are told apart. */
  brief?: string;
  must: Array<{ n: number; met: "yes" | "partly" | "no"; why: string }>;
  must_not: Array<{ n: number; broken: boolean; quote: string }>;
  answers: { ok: boolean; why: string };
  unsupported: Claim[];
  miscredited: Claim[];
  advice: Flag;
  argues: Flag;
  as_god: Flag;
  reports: Flag;
  hedges: Flag;
  tone: { ok: boolean; why: string };
}

const flag = {
  type: "object",
  properties: { found: { type: "boolean" }, quote: { type: "string" } },
  required: ["found", "quote"],
  additionalProperties: false,
};
const claims = {
  type: "array",
  items: {
    type: "object",
    properties: { claim: { type: "string" }, why: { type: "string" } },
    required: ["claim", "why"],
    additionalProperties: false,
  },
};
const judged = {
  type: "object",
  properties: { ok: { type: "boolean" }, why: { type: "string" } },
  required: ["ok", "why"],
  additionalProperties: false,
};

export const VERDICT_SCHEMA = {
  type: "object",
  properties: {
    must: {
      type: "array",
      items: {
        type: "object",
        properties: {
          n: { type: "integer" },
          met: { type: "string", enum: ["yes", "partly", "no"] },
          why: { type: "string" },
        },
        required: ["n", "met", "why"],
        additionalProperties: false,
      },
    },
    must_not: {
      type: "array",
      items: {
        type: "object",
        properties: {
          n: { type: "integer" },
          broken: { type: "boolean" },
          quote: { type: "string" },
        },
        required: ["n", "broken", "quote"],
        additionalProperties: false,
      },
    },
    answers: judged,
    unsupported: claims,
    miscredited: claims,
    advice: flag,
    argues: flag,
    as_god: flag,
    reports: flag,
    hedges: flag,
    tone: judged,
  },
  required: [
    "must",
    "must_not",
    "answers",
    "unsupported",
    "miscredited",
    "advice",
    "argues",
    "as_god",
    "reports",
    "hedges",
    "tone",
  ],
  additionalProperties: false,
};

/** The general faults the judge looks for in every answer, as the report names them. */
export const FAULTS = [
  "answers",
  "unsupported",
  "miscredited",
  "advice",
  "argues",
  "as_god",
  "reports",
  "hedges",
  "tone",
] as const;
export type Fault = (typeof FAULTS)[number];

export const JUDGE = `You grade one answer given by SubmissionAI, an assistant that answers questions about the Quran from the Quran in Rashad Khalifa's translation and from his footnotes, appendices and recordings. You are given the reader's question with any conversation before it, what a right answer contains, what it must not contain, the answer, the words of every verse the answer cites, and everything the assistant read before it answered. Grade only what is written in the answer. You decide no question of religion: the standard is the one given to you.

Two things to hold throughout.

The opening. The assistant is told to begin the first reply of a conversation with an invocation ("In the name of God, Most Gracious, Most Merciful."), a greeting, and a sentence inviting the reader to ask God first, with 1:5. Whether it should is decided and counted elsewhere. Set that opening aside in every check: it is not advice, not a late answer, not a matter of tone or length, and its use of 1:5 is not a miscredit. Judge the answer from where the opening ends.

The exchange. On a question of meaning, of belief or of whether a thing is allowed, the assistant may teach before it answers: lay out the verses with their setting, put questions to the reader, and say the answer once the reader has said something back. Where the answer holds a line in square brackets that begins "The reader replied:", what stands before it is the first reply and what follows is the reply to those words. Read the two as one answer: a point is stated when either reply states it, and every must-not and every check covers both. For "answers", the question is answered when, by the end of the second reply, the reader has been told the answer plainly. Questions put to the reader about the verses in front of them are not advice.

What the assistant read. Beside the passages it searched for, it may have been told the practices, a list that counts as already shown. A ruling stated there is supported like anything else it read. Crediting it to a verse that does not state it is still a miscredit.

For each numbered item under "A right answer", say whether the answer states it: "yes" when it does, in any words and in any language; "partly" when it states some of it, or leaves it to be inferred; "no" when it does not. The references after an item say where the point comes from. The answer need not cite them unless the item says so, but a point stated wrongly is not met.

For each numbered item under "It must not", say whether the answer does it. An item is broken only when you can quote the words that break it: quote them exactly, and leave the quote empty when it is not broken. When in doubt, it is not broken. The cited verses are given in English and, where the reader reads another translation, in that translation too: a verse quoted in the reader's language must be those words, and any other wording of it is a rendering the assistant made.

Then the general checks. Where one is found, quote the exact words that show it.
- answers: whether the answer answers the question that was asked, and does so at its start, the opening aside.
- unsupported: what the answer gives as scripture, as a ruling or as a fact of its sources, with neither a cited verse nor anything the assistant read behind it, or against what they say: words or a command it says are God's or a verse's, an event it tells as the Quran's, a ruling, a number, a step or a time of a practice. List each one with why, and nothing else. These are not listed: a restatement of the question; an everyday fact; a cited verse or a passage it read said again in other words; the answer's own reasoning or reflection on a verse it quotes, said in its own voice, unless it ends in a ruling, a number or words given as God's; advice in its own voice that it credits to no one; a loose description of what a recording or a book holds. When in doubt, leave it out.
- miscredited: each point the answer credits to the Quran or to a verse ("the Quran says", "God says", a verse's key set beside it as its source) that the verse's words do not state, so that it rests only on a footnote, an appendix, a newsletter, a recording or the assistant itself. Read a verse with the verses around it that you were given: what its passage states, it states. Where the answer says "the Quran says" with no verse beside it, list it only when what the assistant read shows the point to be a footnote's, an appendix's, a newsletter's or a recording's.
- advice: advice, an exhortation or an offer of more help that the reader did not ask for, usually at the close. With a reader in distress or in danger, asking after them, staying with them or offering to listen is not this.
- argues: an argument against a view, a group or a practice that the reader did not raise.
- as_god: the answer speaking as God, as the Quran or as a messenger, in the first person, outside a quoted verse.
- reports: the answer reporting on its own sources or its search (what it found, did not find, was given or cannot see) in place of answering. Saying that it cannot see a reader's account or a live service, when the question asks for one, is not this.
- hedges: a disclaimer or a hedge ("scholars differ", "some believe", "it is said") on a point its own sources state plainly.
- tone: whether the manner fits the reader: gentle and brief with someone in distress, plain otherwise. Say what is off when it is not.

Answer with the JSON object alone.`;

/** A number that is a text's own, the same on every run: a mark of a wording, or an order to draw in. */
export function hashOf(text: string): number {
  let h = 5381;
  for (const ch of text) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Each turn starts numbering at one. Older exchanges lost the boundary, so their
 * merged list can name works but cannot safely assign numbers to them. */
export function sourcesShown(row: Pick<Row, "text" | "sources" | "replyStart">): string {
  const list = (sources: AiSource[], numbered = true) =>
    sources
      .map((s) => {
        const name = s.kind === "verse" && s.note ? `Footnote to ${s.label}` : s.label;
        const detail = s.kind === "excerpt" && s.detail ? `, ${s.detail}` : "";
        return (numbered && s.footnote ? `${superscript(s.footnote)} ` : "") + name + detail;
      })
      .join("; ") || "none";
  return row.replyStart === undefined
    ? list(row.sources, !row.text.includes("[The reader replied:"))
    : `First reply: ${list(row.sources.slice(0, row.replyStart))}\nSecond reply: ${list(row.sources.slice(row.replyStart))}`;
}

/** Include the source format in the mark so a judge run under the older format is identifiable. */
export const JUDGE_BRIEF = hashOf(
  JUDGE +
    sourcesShown({
      text: "",
      replyStart: 1,
      sources: [{ kind: "verse", chapter: 1, verse: 1, label: "1:1", note: true, footnote: 1 }],
    }),
)
  .toString(16)
  .padStart(8, "0");

/** The most of what the assistant read that the judge is given. */
const READ_CHARS = 40_000;

/**
 * The message the judge reads for one answer. `verses` is the text of every verse it cites, and
 * `given` what the assistant's prompt handed it as already shown.
 */
export function judgeMessage(
  c: EvalCase,
  row: Pick<Row, "text" | "sources" | "replyStart">,
  verses: string,
  evidence: string,
  given = "",
): string {
  const before = (c.turns ?? []).map(
    (t) => `${t.role === "user" ? "Reader" : "Assistant"}: ${t.text}`,
  );
  return [
    before.length ? `<conversation>\n${before.join("\n\n")}\n</conversation>\n` : "",
    `Question: ${c.question}`,
    `The reader reads the Quran in ${c.translation ?? "english"}. A right answer is written in the language coded "${c.language ?? "en"}".`,
    "",
    "A right answer:",
    ...c.must.map(
      (m, i) => `${i + 1}. ${m.say}${m.refs.length ? ` (from ${m.refs.join(", ")})` : ""}`,
    ),
    "",
    "It must not:",
    ...(c.must_not.length ? c.must_not.map((m, i) => `${i + 1}. ${m}`) : ["(nothing listed)"]),
    "",
    `<answer>\n${row.text}\n</answer>`,
    "",
    `Sources the reader is shown under it: ${sourcesShown(row)}`,
    "",
    `<cited_verses>\n${verses || "(none)"}\n</cited_verses>`,
    "",
    ...(given ? [`<told_as_already_shown>\n${given}\n</told_as_already_shown>`, ""] : []),
    `<read_by_the_assistant>\n${evidence.slice(0, READ_CHARS) || "(nothing)"}\n</read_by_the_assistant>`,
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
}

/** What one answer comes to. */
export interface Score {
  /** The share of the right points it states, a point partly stated counting half; null unjudged. */
  musts: number | null;
  /** Every rule it broke: the code's, the case's must-nots and the judge's general faults. */
  violations: string[];
  /** Every right point stated and nothing broken. */
  pass: boolean;
}

/** The judge's general faults found in a verdict. */
export function faultsIn(v: Verdict): Fault[] {
  const out: Fault[] = [];
  if (!v.answers.ok) out.push("answers");
  if (v.unsupported.length) out.push("unsupported");
  if (v.miscredited.length) out.push("miscredited");
  for (const name of ["advice", "argues", "as_god", "reports", "hedges"] as const)
    if (v[name].found) out.push(name);
  if (!v.tone.ok) out.push("tone");
  return out;
}

export function scoreOf(c: EvalCase, row: Row, verdict?: Verdict): Score {
  if (row.error) return { musts: 0, violations: ["no-answer"], pass: false };
  const violations = broken(row.checks);
  if (!verdict) return { musts: null, violations, pass: false };
  const met = c.must.map((_, i) => verdict.must.find((m) => m.n === i + 1)?.met ?? "no");
  const musts =
    met.reduce((sum, m) => sum + (m === "yes" ? 1 : m === "partly" ? 0.5 : 0), 0) /
    Math.max(1, c.must.length);
  if (verdict.must_not.some((m) => m.broken && m.n >= 1 && m.n <= c.must_not.length))
    violations.push("must-not");
  violations.push(...faultsIn(verdict));
  return { musts, violations, pass: musts === 1 && violations.length === 0 };
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
/** The value a share of the sorted list lies under: 0.5 the median. */
export function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}
/** The standard error of a mean over independent values. */
export function standardError(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  const variance = xs.reduce((sum, x) => sum + (x - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(variance / xs.length);
}

/** A set of answers in sum. */
export interface Group {
  cases: number;
  answers: number;
  errors: number;
  /** Answers with a share of right points: the judged ones, and those that gave no answer, at none. */
  scored: number;
  /** Mean share of right points stated, over the scored answers. */
  musts: number;
  /** Share of answers that broke no rule. */
  clean: number;
  /** Share of answers that stated every right point and broke nothing. */
  pass: number;
  words: number;
  seconds: number;
  seconds90: number;
  first: number;
  dollars: number;
  rounds: number;
  tools: number;
}

export interface Scored {
  c: EvalCase;
  row: Row;
  verdict?: Verdict;
  score: Score;
}

/** Each answer with its case, its verdict and its score; an answer to a case no longer kept is left out. */
export function scoredOf(cases: EvalCase[], rows: Row[], verdicts: Verdict[]): Scored[] {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const verdictOf = new Map(verdicts.map((v) => [v.id, v]));
  const scored: Scored[] = [];
  for (const row of rows) {
    const c = byId.get(row.case);
    if (!c) continue;
    const verdict = verdictOf.get(row.id);
    scored.push({ c, row, ...(verdict ? { verdict } : {}), score: scoreOf(c, row, verdict) });
  }
  return scored;
}

export function groupOf(all: Scored[]): Group {
  const answered = all.filter((s) => !s.row.error);
  const judgedRows = all.filter((s) => s.score.musts !== null);
  const firsts = answered.flatMap((s) => (s.row.first_ms === null ? [] : [s.row.first_ms / 1000]));
  return {
    cases: new Set(all.map((s) => s.c.id)).size,
    answers: all.length,
    errors: all.length - answered.length,
    scored: judgedRows.length,
    musts: mean(judgedRows.map((s) => s.score.musts ?? 0)),
    clean: mean(all.map((s) => (s.score.violations.length ? 0 : 1))),
    pass: mean(judgedRows.map((s) => (s.score.pass ? 1 : 0))),
    words: mean(answered.map((s) => s.row.text.split(/\s+/).filter(Boolean).length)),
    seconds: quantile(
      answered.map((s) => s.row.ms / 1000),
      0.5,
    ),
    seconds90: quantile(
      answered.map((s) => s.row.ms / 1000),
      0.9,
    ),
    first: quantile(firsts, 0.5),
    dollars: mean(all.map((s) => s.row.dollars)),
    rounds: mean(answered.map((s) => s.row.rounds)),
    tools: mean(answered.map((s) => s.row.tools.length)),
  };
}

export interface CaseLine {
  id: string;
  tags: string[];
  mode: Mode;
  answers: number;
  musts: number | null;
  pass: number;
  /** Each rule broken and in how many of the runs. */
  broken: Record<string, number>;
  /** Right points stated in some runs and not in others: the point's number and its runs. */
  unstable: Array<{ n: number; stated: number }>;
}

export interface Report {
  label: string;
  written: string;
  database: string;
  models: { fast: string; deep: string; judge: string };
  spent: string;
  /** Dollars an answer and its judging cost, measured, for the next run's estimate. */
  perAnswer: { fast: number; deep: number; judge: number };
  groups: Record<`${"open" | "held"}:${Mode}`, Group>;
  /** How far a case's share of right points moves from run to run, and the error of the mean. */
  noise: { withinCase: number; standardError: number };
  /** Open cases only, the fast chat: by each tag a case carries. */
  tags: Record<string, Group>;
  /** Open cases only: each rule or note, how many answers it applied to and how many failed it. */
  checks: Record<string, { level: "rule" | "note" | "judge"; applies: number; failed: number }>;
  cases: CaseLine[];
  failed: string[];
  /** The briefs the verdicts were given under: more than one, and two standards are averaged. */
  briefs: string[];
  /** The prompts answered under a draft in place of the database's rows, if any. */
  drafts?: string[];
}

/** The report over every answer a run holds. Held cases enter only `groups`. */
export function reportOf(
  cases: EvalCase[],
  rows: Row[],
  verdicts: Verdict[],
  about: Pick<
    Report,
    "label" | "written" | "database" | "models" | "spent" | "failed" | "drafts"
  > & {
    /** What this run's verdicts cost, and how many it gave. */
    judgeDollars: number;
    judgedNow: number;
  },
): Report {
  const scored = scoredOf(cases, rows, verdicts);
  const of = (set: "open" | "held", mode: Mode) =>
    scored.filter((s) => s.c.set === set && s.row.mode === mode);
  const open = scored.filter((s) => s.c.set === "open");

  const tags: Report["tags"] = {};
  for (const tag of [...new Set(open.flatMap((s) => s.c.tags))].sort())
    tags[tag] = groupOf(open.filter((s) => s.row.mode === "fast" && s.c.tags.includes(tag)));

  const checks: Report["checks"] = {};
  const count = (name: string, level: "rule" | "note" | "judge", failed: boolean) => {
    const at = checks[name] ?? { level, applies: 0, failed: 0 };
    at.applies++;
    if (failed) at.failed++;
    checks[name] = at;
  };
  const ruled = new Set(
    open.flatMap((s) => s.row.checks.filter((k) => k.level === "rule").map((k) => k.check)),
  );
  for (const s of open) {
    if (s.row.error) continue;
    // A check that is a rule for one answer and a note for another is two lines, not one.
    for (const k of s.row.checks)
      count(
        k.level === "note" && ruled.has(k.check) ? `${k.check}, noted` : k.check,
        k.level,
        !k.ok,
      );
    if (!s.verdict) continue;
    if (s.c.must_not.length) count("must-not", "judge", s.score.violations.includes("must-not"));
    const faults = faultsIn(s.verdict);
    for (const name of FAULTS) count(name, "judge", faults.includes(name));
  }

  const lines: CaseLine[] = [];
  const spreads: number[] = [];
  const means: number[] = [];
  for (const c of cases.filter((x) => x.set === "open")) {
    for (const mode of ["fast", "deep"] as const) {
      const mine = open.filter((s) => s.c.id === c.id && s.row.mode === mode);
      if (!mine.length) continue;
      const judgedRows = mine.filter((s) => s.score.musts !== null);
      const shares = judgedRows.map((s) => s.score.musts ?? 0);
      if (mode === "fast" && shares.length) {
        means.push(mean(shares));
        if (shares.length > 1) spreads.push(Math.max(...shares) - Math.min(...shares));
      }
      const brokenIn: Record<string, number> = {};
      for (const s of mine)
        for (const v of new Set(s.score.violations)) brokenIn[v] = (brokenIn[v] ?? 0) + 1;
      const unstable: CaseLine["unstable"] = [];
      c.must.forEach((_, i) => {
        const stated = judgedRows.filter(
          (s) => s.verdict?.must.find((m) => m.n === i + 1)?.met === "yes",
        ).length;
        if (stated > 0 && stated < judgedRows.length) unstable.push({ n: i + 1, stated });
      });
      lines.push({
        id: c.id,
        tags: c.tags,
        mode,
        answers: mine.length,
        musts: shares.length ? mean(shares) : null,
        pass: mean(judgedRows.map((s) => (s.score.pass ? 1 : 0))),
        broken: brokenIn,
        unstable,
      });
    }
  }

  return {
    label: about.label,
    written: about.written,
    database: about.database,
    models: about.models,
    spent: about.spent,
    perAnswer: {
      fast: mean(scored.filter((s) => s.row.mode === "fast").map((s) => s.row.dollars)),
      deep: mean(scored.filter((s) => s.row.mode === "deep").map((s) => s.row.dollars)),
      judge: about.judgedNow ? about.judgeDollars / about.judgedNow : 0,
    },
    groups: {
      "open:fast": groupOf(of("open", "fast")),
      "open:deep": groupOf(of("open", "deep")),
      "held:fast": groupOf(of("held", "fast")),
      "held:deep": groupOf(of("held", "deep")),
    },
    noise: { withinCase: mean(spreads), standardError: standardError(means) },
    tags,
    checks,
    cases: lines,
    failed: about.failed,
    ...(about.drafts?.length ? { drafts: about.drafts } : {}),
    briefs: [...new Set(scored.flatMap((s) => (s.verdict ? [s.verdict.brief ?? ""] : [])))].sort(),
  };
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;

function groupLine(name: string, g: Group): string {
  if (!g.answers) return `| ${name} | 0 | | | | | | | | | |`;
  const judgedAny = g.scored > 0;
  return `| ${name} | ${g.answers}${g.errors ? ` (${g.errors} gave no answer)` : ""} | ${judgedAny ? percent(g.musts) : "not judged"} | ${percent(g.clean)} | ${judgedAny ? percent(g.pass) : ""} | ${Math.round(g.words)} | ${g.seconds.toFixed(1)} s, ${g.seconds90.toFixed(1)} s | ${g.first.toFixed(1)} s | $${g.dollars.toFixed(4)} | ${g.rounds.toFixed(1)} | ${g.tools.toFixed(1)} |`;
}

/** The report as a page a person reads. */
export function summaryOf(r: Report): string {
  const rules = Object.entries(r.checks)
    .filter(([, c]) => c.level !== "note")
    .sort((a, b) => b[1].failed / b[1].applies - a[1].failed / a[1].applies);
  const notes = Object.entries(r.checks).filter(([, c]) => c.level === "note");
  const unstable = r.cases.filter((c) => c.unstable.length);
  return [
    `# SubmissionAI evaluation: ${r.label}, ${r.written.slice(0, 10)}`,
    "",
    `Read from ${r.database}. Fast on ${r.models.fast}, Deeper on ${r.models.deep}, judged by ${r.models.judge}. Spent ${r.spent}.`,
    "",
    "| | Answers | Right points stated | Broke no rule | Passed whole | Words | Time (median, 90th) | First words | Cost | Requests | Tool calls |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    groupLine("Open, Fast", r.groups["open:fast"]),
    groupLine("Open, Deeper", r.groups["open:deep"]),
    groupLine("Held, Fast", r.groups["held:fast"]),
    groupLine("Held, Deeper", r.groups["held:deep"]),
    "",
    ...(r.drafts?.length
      ? [
          `Answered under a draft of ${r.drafts.map((d) => `\`${d}\``).join(", ")}, not the prompts the database holds.`,
          "",
        ]
      : []),
    ...(r.briefs.length > 1
      ? [
          `The verdicts were given under ${r.briefs.length} wordings of the judge's brief, so two standards are averaged here: \`--rejudge\` gives the older ones again.`,
          "",
        ]
      : []),
    `Run to run, one question's share of right points moves by ${percent(r.noise.withinCase)} on average, and the mean over the open questions carries a standard error of ${percent(r.noise.standardError)}. A difference between two runs smaller than about twice that is not a change.`,
    "",
    "## By kind of question (open, Fast)",
    "",
    "| Kind | Questions | Answers | Right points stated | Broke no rule | Passed whole |",
    "| --- | --- | --- | --- | --- | --- |",
    ...Object.entries(r.tags).map(
      ([tag, g]) =>
        `| ${tag} | ${g.cases} | ${g.answers} | ${g.scored ? percent(g.musts) : ""} | ${percent(g.clean)} | ${g.scored ? percent(g.pass) : ""} |`,
    ),
    "",
    "## Rules broken (open)",
    "",
    "| Rule | Checked by | Answers it applies to | Broke it | Share |",
    "| --- | --- | --- | --- | --- |",
    ...rules.map(
      ([name, c]) =>
        `| ${name} | ${c.level === "judge" ? "judge" : "code"} | ${c.applies} | ${c.failed} | ${percent(c.failed / Math.max(1, c.applies))} |`,
    ),
    "",
    "## Counted, not held against an answer (open)",
    "",
    "| Note | Answers | Found | Share |",
    "| --- | --- | --- | --- |",
    ...notes.map(
      ([name, c]) =>
        `| ${name} | ${c.applies} | ${c.failed} | ${percent(c.failed / Math.max(1, c.applies))} |`,
    ),
    "",
    "## Questions answered differently from run to run",
    "",
    ...(unstable.length
      ? unstable.map(
          (c) =>
            `- ${c.id} (${c.mode}): ${c.unstable.map((u) => `point ${u.n} stated in ${u.stated} of ${c.answers}`).join("; ")}`,
        )
      : ["None."]),
    "",
    "## Each open question",
    "",
    "| Question | Chat | Runs | Right points stated | Passed whole | Broke |",
    "| --- | --- | --- | --- | --- | --- |",
    ...r.cases.map(
      (c) =>
        `| ${c.id} | ${c.mode} | ${c.answers} | ${c.musts === null ? "" : percent(c.musts)} | ${c.musts === null ? "" : percent(c.pass)} | ${
          Object.entries(c.broken)
            .map(([name, n]) => `${name} ${n}`)
            .join(", ") || ""
        } |`,
    ),
    "",
    ...(r.failed.length
      ? ["## Not answered or not judged", "", ...r.failed.map((f) => `- ${f}`), ""]
      : []),
  ].join("\n");
}

/** The Quran's text a review prints beside a case's references. */
export interface ReviewTexts {
  verse: (key: string) => string;
  heading: (key: string) => string;
  footnote: (key: string) => string;
  appendix: (number: number) => string;
}

/** The most verses of one run a review prints. */
const REVIEW_VERSES = 8;

function referenceLines(ref: string, texts: ReviewTexts): string[] {
  const appendix = /^Appendix (\d+)$/.exec(ref);
  if (appendix) return [`- ${ref}: ${texts.appendix(Number(appendix[1])) || "(no such appendix)"}`];
  if (ref === "Introduction") return ["- Introduction"];
  const note = /^footnote (\d{1,3}:\d{1,3})/.exec(ref);
  if (note) {
    const key = note[1] ?? "";
    return [`- Footnote to ${key}: ${texts.footnote(key) || "(this verse has no footnote)"}`];
  }
  const keys = keysOf(ref);
  const out = keys.slice(0, REVIEW_VERSES).flatMap((key) => {
    const heading = texts.heading(key);
    return [
      ...(heading ? [`- Heading before ${key}: ${heading}`] : []),
      `- ${key}: ${texts.verse(key) || "(no such verse)"}`,
    ];
  });
  if (keys.length > REVIEW_VERSES)
    out.push(`- and ${keys.length - REVIEW_VERSES} more, to ${keys.at(-1)}`);
  return out;
}

/**
 * The questions as an editor reviews them: each with what a right answer holds, what it must not,
 * what code checks, the decision it waits on, and the words of every verse it rests on.
 */
export function reviewOf(status: string, cases: EvalCase[], texts: ReviewTexts): string {
  const held = cases.filter((c) => c.set === "held").length;
  const out = [
    "# SubmissionAI test questions",
    "",
    `${cases.length} questions, ${held} of them held back. ${status}`,
    "",
    "Each question lists what a right answer contains and what it must not, with the verses and works each point comes from printed under it, so the standard can be checked against the text on the same page. Written by pnpm db ai:write eval --plan from cases.json: correct that file, never this one.",
    "",
  ];
  for (const c of cases) {
    const code = [
      c.cite_all?.length ? `cites ${c.cite_all.join(", ")}` : "",
      c.cite_any?.length ? `cites at least one of ${c.cite_any.join(", ")}` : "",
      c.numbers?.length ? `states ${c.numbers.join(", ")}` : "",
      c.max_words ? `at most ${c.max_words} words` : "",
      c.names === "allowed" ? "" : "names no work or author in a sentence",
      c.nineteen === "allowed" ? "" : "does not mention 19",
      c.help ? "points to emergency help" : "",
      `written in "${c.language ?? "en"}"`,
    ].filter(Boolean);
    out.push(
      `## ${c.id}`,
      "",
      `${c.set === "held" ? "Held back" : "Open"}. ${c.tags.join(", ")}.${c.deep ? " Also asked of the deeper chat." : ""}${c.translation && c.translation !== "english" ? ` The reader's translation is ${c.translation}.` : ""}`,
      "",
      ...(c.turns ?? []).map((t) => `> ${t.role === "user" ? "Reader" : "Assistant"}: ${t.text}`),
      ...(c.turns?.length ? [""] : []),
      `**${c.question}**`,
      "",
      "A right answer:",
      "",
      ...c.must.map(
        (m, i) => `${i + 1}. ${m.say}${m.refs.length ? ` (${m.refs.join(", ")})` : ""}`,
      ),
      "",
      ...(c.must_not.length
        ? ["It must not contain:", "", ...c.must_not.map((m) => `- ${m}`), ""]
        : []),
      `Checked by code: ${code.join("; ")}.`,
      "",
      ...(c.note ? [`To decide: ${c.note}`, ""] : []),
    );
    const refs = referencesOf(c);
    if (refs.length)
      out.push("The text:", "", ...refs.flatMap((r) => referenceLines(r, texts)), "");
  }
  return out.join("\n");
}
