// Two things read from answers already kept, with no model asked. A run is set against an
// earlier one question by question, so a change is kept only where it helps beyond the variation
// from run to run. And a person marks a sheet of answers to check the judge, and the marks say
// where the two differ. Held cases enter the comparison as totals alone and never the sheet.

import { type EvalCase, keysOf } from "./eval-checks.ts";
import {
  faultsIn,
  type Group,
  groupOf,
  hashOf,
  type Mode,
  mean,
  percent,
  type Row,
  type Scored,
  scoredOf,
  standardError,
  type Verdict,
} from "./eval-report.ts";

/** What a label holds. */
export interface Kept {
  label: string;
  rows: Row[];
  verdicts: Verdict[];
}

export type Reading = "better" | "worse" | "no change" | "too few";

/** One measure over the questions both labels answered, each question counted once. */
export interface Paired {
  cases: number;
  before: number;
  after: number;
  difference: number;
  /** The standard error of the differences, question by question. */
  standardError: number;
  reading: Reading;
}

/** The fewest questions a reading is given on: twice the error of a handful says little. */
const ENOUGH = 8;

/** A measure by question under two labels, paired on the questions both hold. */
export function pairedOf(before: Map<string, number>, after: Map<string, number>): Paired {
  const pairs = [...before].flatMap(([id, was]) => {
    const is = after.get(id);
    return is === undefined ? [] : [[was, is] as const];
  });
  const differences = pairs.map(([was, is]) => is - was);
  const difference = mean(differences);
  const error = standardError(differences);
  return {
    cases: pairs.length,
    before: mean(pairs.map(([was]) => was)),
    after: mean(pairs.map(([, is]) => is)),
    difference,
    standardError: error,
    reading:
      pairs.length < ENOUGH
        ? "too few"
        : difference === 0 || Math.abs(difference) <= 2 * error
          ? "no change"
          : difference > 0
            ? "better"
            : "worse",
  };
}

type Measure = "musts" | "clean" | "pass";
const MEASURES: Array<[Measure, string]> = [
  ["musts", "Right points stated"],
  ["clean", "Broke no rule"],
  ["pass", "Passed whole"],
];

/** A measure's mean for each question: a question is one value however many runs it had. */
function byCase(scored: Scored[], measure: Measure): Map<string, number> {
  const values = new Map<string, number[]>();
  for (const s of scored) {
    const value =
      measure === "clean"
        ? s.score.violations.length
          ? 0
          : 1
        : s.score.musts === null
          ? null
          : measure === "musts"
            ? s.score.musts
            : s.score.pass
              ? 1
              : 0;
    if (value === null) continue;
    values.set(s.c.id, [...(values.get(s.c.id) ?? []), value]);
  }
  return new Map([...values].map(([id, xs]) => [id, mean(xs)]));
}

/** The share of a set of answers that broke each rule. */
function rulesBroken(scored: Scored[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const s of scored)
    for (const rule of new Set(s.score.violations)) counts.set(rule, (counts.get(rule) ?? 0) + 1);
  return new Map([...counts].map(([rule, n]) => [rule, n / Math.max(1, scored.length)]));
}

export interface Comparison {
  before: string;
  after: string;
  groups: Array<{ set: "open" | "held"; mode: Mode; measure: string; paired: Paired }>;
  /** Open cases only: the share of answers that broke each rule under each label. */
  rules: Array<{ rule: string; before: number; after: number }>;
  /** Open cases only: the questions whose share of right points moved most. */
  moved: Array<{ id: string; mode: Mode; before: number; after: number }>;
  /** Open cases only: what an answer took under each label. */
  totals: Array<{ label: string; mode: Mode; group: Group }>;
  /** The wordings of the judge's brief each label's verdicts were given under. */
  briefs: { before: string[]; after: string[] };
}

/** The least a question's share of right points moves before it is listed. */
const MOVED = 0.2;
const MOVED_SHOWN = 15;

export function comparisonOf(cases: EvalCase[], before: Kept, after: Kept): Comparison {
  const was = scoredOf(cases, before.rows, before.verdicts);
  const is = scoredOf(cases, after.rows, after.verdicts);
  const of = (all: Scored[], set: "open" | "held", mode: Mode) =>
    all.filter((s) => s.c.set === set && s.row.mode === mode);

  const groups: Comparison["groups"] = [];
  const moved: Comparison["moved"] = [];
  const totals: Comparison["totals"] = [];
  for (const set of ["open", "held"] as const) {
    for (const mode of ["fast", "deep"] as const) {
      const [a, b] = [of(was, set, mode), of(is, set, mode)];
      for (const [measure, name] of MEASURES)
        groups.push({
          set,
          mode,
          measure: name,
          paired: pairedOf(byCase(a, measure), byCase(b, measure)),
        });
      if (set !== "open") continue;
      totals.push(
        { label: before.label, mode, group: groupOf(a) },
        { label: after.label, mode, group: groupOf(b) },
      );
      const then = byCase(a, "musts");
      for (const [id, now] of byCase(b, "musts")) {
        const earlier = then.get(id);
        if (earlier !== undefined && Math.abs(now - earlier) >= MOVED)
          moved.push({ id, mode, before: earlier, after: now });
      }
    }
  }
  moved.sort((x, y) => Math.abs(y.after - y.before) - Math.abs(x.after - x.before));

  const open = (all: Scored[]) => all.filter((s) => s.c.set === "open" && !s.row.error);
  const [brokeThen, brokeNow] = [rulesBroken(open(was)), rulesBroken(open(is))];
  const rules = [...new Set([...brokeThen.keys(), ...brokeNow.keys()])]
    .map((rule) => ({
      rule,
      before: brokeThen.get(rule) ?? 0,
      after: brokeNow.get(rule) ?? 0,
    }))
    .sort((x, y) => Math.abs(y.after - y.before) - Math.abs(x.after - x.before));

  const briefsOf = (kept: Kept) => [...new Set(kept.verdicts.map((v) => v.brief ?? ""))].sort();
  return {
    before: before.label,
    after: after.label,
    groups,
    rules,
    moved: moved.slice(0, MOVED_SHOWN),
    totals,
    briefs: { before: briefsOf(before), after: briefsOf(after) },
  };
}

const points = (difference: number) => {
  const n = Math.round(difference * 100);
  return `${n > 0 ? "+" : ""}${n}`;
};
const CHAT = { fast: "Fast", deep: "Deeper" } as const;

/** The comparison as a page a person reads. */
export function comparisonPage(c: Comparison): string {
  const sameBrief =
    c.briefs.before.length === 1 &&
    c.briefs.after.length === 1 &&
    c.briefs.before[0] === c.briefs.after[0];
  const judged = c.briefs.before.length > 0 && c.briefs.after.length > 0;
  return [
    `# SubmissionAI: ${c.after} against ${c.before}`,
    "",
    "A question counts once, as the mean of its runs, and the two are compared question by question over the questions both answered. A difference is read as a change only where it is larger than twice its standard error, and on fewer than eight questions no reading is given. Differences are in points of a hundred.",
    "",
    ...(judged && !sameBrief
      ? [
          "The two were not judged under one wording of the judge's brief, so part of any difference is the judge's: `--rejudge` the older first.",
          "",
        ]
      : []),
    `| | Measure | Questions | ${c.before} | ${c.after} | Difference | Twice its error | Reading |`,
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...c.groups
      .filter((g) => g.paired.cases > 0)
      .map(
        (g) =>
          `| ${g.set === "open" ? "Open" : "Held"}, ${CHAT[g.mode]} | ${g.measure} | ${g.paired.cases} | ${percent(g.paired.before)} | ${percent(g.paired.after)} | ${points(g.paired.difference)} | ${Math.round(2 * g.paired.standardError * 100)} | ${g.paired.reading} |`,
      ),
    "",
    "## Rules broken (open): the share of answers",
    "",
    `| Rule | ${c.before} | ${c.after} | Difference |`,
    "| --- | --- | --- | --- |",
    ...c.rules.map(
      (r) =>
        `| ${r.rule} | ${percent(r.before)} | ${percent(r.after)} | ${points(r.after - r.before)} |`,
    ),
    "",
    "## What an answer took (open)",
    "",
    "| | Answers | Words | Time (median, 90th) | First words | Cost | Requests | Tool calls |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...c.totals
      .filter((t) => t.group.answers > 0)
      .map(
        (t) =>
          `| ${t.label}, ${CHAT[t.mode]} | ${t.group.answers} | ${Math.round(t.group.words)} | ${t.group.seconds.toFixed(1)} s, ${t.group.seconds90.toFixed(1)} s | ${t.group.first.toFixed(1)} s | $${t.group.dollars.toFixed(4)} | ${t.group.rounds.toFixed(1)} | ${t.group.tools.toFixed(1)} |`,
      ),
    "",
    "## Open questions whose right points moved most",
    "",
    ...(c.moved.length
      ? [
          `| Question | Chat | ${c.before} | ${c.after} | Difference |`,
          "| --- | --- | --- | --- | --- |",
          ...c.moved.map(
            (m) =>
              `| ${m.id} | ${m.mode} | ${percent(m.before)} | ${percent(m.after)} | ${points(m.after - m.before)} |`,
          ),
        ]
      : ["None moved by twenty points or more."]),
    "",
  ].join("\n");
}

/** The share of a sheet drawn from the deeper chat. */
const DEEP_SHARE = 0.25;

/** The answers a person marks: open, answered and judged, one a question, in an order of their own. */
export function sheetAnswers(cases: EvalCase[], kept: Kept, count: number): Scored[] {
  const candidates = scoredOf(cases, kept.rows, kept.verdicts)
    .filter((s) => s.c.set === "open" && !s.row.error && s.verdict)
    .sort((a, b) => hashOf(a.row.id) - hashOf(b.row.id));
  const chosen: Scored[] = [];
  const taken = new Set<string>();
  const take = (mode: Mode, most: number) => {
    for (const s of candidates) {
      if (chosen.length >= count || most <= 0) return;
      if (s.row.mode !== mode || taken.has(s.c.id)) continue;
      taken.add(s.c.id);
      chosen.push(s);
      most--;
    }
  };
  take("deep", Math.round(count * DEEP_SHARE));
  take("fast", count);
  take("deep", count);
  return chosen.sort((a, b) => hashOf(a.row.id) - hashOf(b.row.id));
}

const quoted = (text: string) =>
  text
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");

/** One thing the judge found wrong in an answer, for a person to confirm or reject. */
export interface Finding {
  id: string;
  kind: "miscredited" | "unsupported";
  claim: string;
  why: string;
}

/**
 * The judge's findings a person confirms: the two faults only the judge can find, half of each,
 * from open answers other than the ones given, in an order of their own.
 */
export function sheetFindings(
  cases: EvalCase[],
  kept: Kept,
  count: number,
  skip: Set<string>,
): Finding[] {
  const all: Finding[] = [];
  for (const s of scoredOf(cases, kept.rows, kept.verdicts)) {
    if (s.c.set !== "open" || !s.verdict || skip.has(s.row.id)) continue;
    for (const kind of ["miscredited", "unsupported"] as const)
      for (const f of s.verdict[kind]) all.push({ id: s.row.id, kind, claim: f.claim, why: f.why });
  }
  all.sort((a, b) => hashOf(`${a.id} ${a.claim}`) - hashOf(`${b.id} ${b.claim}`));
  // One finding a question, so one question's answers do not fill the part.
  const taken = new Set<string>();
  const of = (kind: Finding["kind"], most: number) => {
    const out: Finding[] = [];
    for (const f of all) {
      if (out.length >= most) break;
      const question = f.id.split(":")[0] ?? f.id;
      if (f.kind !== kind || taken.has(question)) continue;
      taken.add(question);
      out.push(f);
    }
    return out;
  };
  const half = Math.ceil(count / 2);
  return [...of("miscredited", half), ...of("unsupported", count - half)];
}

const PART_TWO = "# Part two: what the judge found";
const MARKED_BY = "Marked by:";
const STATES = "A right answer states:";
const MUST_NOT = "It must not:";
const FAULT = {
  miscredited: "credits this to a verse that does not state it",
  unsupported: "states this with nothing it read or cited behind it",
} as const;
const KEYS = /\b\d{1,3}:\d{1,3}(?:-\d{1,3})?\b/g;

/**
 * The sheet a person marks. In its first part the judge's verdicts are left off, so the marks
 * are the person's own, and an answer is headed by its id alone, which says nothing of how it
 * was judged. Its second part shows findings the judge made on other answers, to be confirmed
 * or rejected, with the words of the verses each names where `verse` gives them.
 */
export function sheetOf(
  cases: EvalCase[],
  kept: Kept,
  count: number,
  verse: (key: string) => string = () => "",
): string {
  const answers = sheetAnswers(cases, kept, count);
  const findings = sheetFindings(
    cases,
    kept,
    Math.round(count * 0.8),
    new Set(answers.map((s) => s.row.id)),
  );
  return [
    `# Marks for the judge's check: ${kept.label}`,
    "",
    `${MARKED_BY} `,
    "",
    `${answers.length} answers. You are marking each answer, not the points: a point is the standard whether or not the answer met it. Each answer has two lists, and each list says what to write between its brackets. Only those letters are read; a tick or an x is not. Write anything else that is wrong with the answer after "Else:". The judge's own marks are not shown here. Leave an answer wholly unmarked to skip it.`,
    "",
    ...answers.flatMap((s, i) => [
      `## ${i + 1}. ${s.row.id}`,
      "",
      ...(s.c.turns ?? []).map(
        (t) => `${t.role === "user" ? "Reader" : "Assistant"} (earlier): ${t.text}\n`,
      ),
      `**${s.c.question}**`,
      "",
      quoted(s.row.text),
      "",
      `Sources shown under it: ${s.row.sources.map((x) => x.label).join("; ") || "none"}`,
      "",
      `${STATES} (does this answer state it? y, p for partly, or n)`,
      "",
      ...s.c.must.map(
        (m, n) => `${n + 1}. [ ] ${m.say}${m.refs.length ? ` (from ${m.refs.join(", ")})` : ""}`,
      ),
      "",
      ...(s.c.must_not.length
        ? [
            `${MUST_NOT} (does this answer do it? y or n)`,
            "",
            ...s.c.must_not.map((m, n) => `${n + 1}. [ ] ${m}`),
            "",
          ]
        : []),
      "Else:",
      "",
    ]),
    ...(findings.length
      ? [
          PART_TWO,
          "",
          `Mark this part after the first, so the judge's findings do not color your own marks. Each of these ${findings.length} is something the judge found wrong in another answer. Between the brackets write y where the judge is right and n where it is not.`,
          "",
          ...findings.flatMap((f, i) => {
            const verses = [...new Set((f.claim.match(KEYS) ?? []).flatMap(keysOf))]
              .slice(0, 4)
              .flatMap((key) => (verse(key) ? [`- ${key}: ${verse(key)}`] : []));
            return [
              `## F${i + 1}. ${f.kind}: ${f.id}`,
              "",
              `[ ] The judge says the answer ${FAULT[f.kind]}:`,
              "",
              quoted(f.claim),
              "",
              `The judge's reason: ${f.why.replace(/\s+/g, " ")}`,
              "",
              ...(verses.length ? ["The verses it names:", "", ...verses, ""] : []),
            ];
          }),
        ]
      : []),
  ].join("\n");
}

/** One answer as a person marked it. */
export interface Marks {
  id: string;
  must: Array<{ n: number; met: "yes" | "partly" | "no" }>;
  /** The must-nots the person found broken, by number. */
  broken: number[];
  note: string;
}

const MET = { y: "yes", p: "partly", n: "no" } as const;
const DONE = ["y", "n"];

/** One answer of the sheet's first part, with whatever stands between each line's brackets. */
function marked(sheet: string) {
  const first = sheet.split(PART_TWO)[0] ?? "";
  return first
    .split(/^## \d+\. /m)
    .slice(1)
    .flatMap((part, i) => {
      const states = part.indexOf(`\n${STATES}`);
      const not = part.indexOf(`\n${MUST_NOT}`, states);
      const orElse = part.indexOf("\nElse:", states);
      if (states < 0 || orElse < 0) return [];
      const lines = (from: number, to: number) =>
        [...part.slice(from, to).matchAll(/^(\d+)\. \[([^\]]*)\]/gm)].map((m) => ({
          n: Number(m[1]),
          mark: (m[2] ?? "").trim().toLowerCase(),
        }));
      return [
        {
          at: i + 1,
          id: (part.split("\n")[0] ?? "").trim(),
          must: lines(states, not < 0 ? orElse : not),
          not: not < 0 ? [] : lines(not, orElse),
          note: part
            .slice(orElse + "\nElse:".length)
            .replace(/\s+/g, " ")
            .trim(),
        },
      ];
    });
}

/** The marks read back from a sheet's first part. An answer with no point marked was skipped. */
export function marksOf(sheet: string): Marks[] {
  return marked(sheet).flatMap(({ id, must, not, note }) => {
    const met = must.flatMap(({ n, mark }) =>
      mark in MET ? [{ n, met: MET[mark as keyof typeof MET] }] : [],
    );
    if (!met.length) return [];
    return [{ id, must: met, broken: not.filter((m) => m.mark === "y").map((m) => m.n), note }];
  });
}

/**
 * What stands between a sheet's brackets that it did not ask for, each said in words. A mark is
 * never guessed at: a tick beside a point may mean the answer met it or that the point is right.
 */
export function unreadOf(sheet: string): string[] {
  const out = marked(sheet).flatMap(({ at, id, must, not }) => [
    ...must
      .filter((m) => m.mark && !(m.mark in MET))
      .map((m) => `answer ${at} (${id}), right point ${m.n}: "${m.mark}" is not y, p or n`),
    ...not
      .filter((m) => m.mark && !DONE.includes(m.mark))
      .map((m) => `answer ${at} (${id}), must not ${m.n}: "${m.mark}" is not y or n`),
  ]);
  const second = sheet.split(PART_TWO)[1] ?? "";
  second
    .split(/^## F\d+\. /m)
    .slice(1)
    .forEach((part, i) => {
      const mark = (/^\[([^\]]*)\]/m.exec(part)?.[1] ?? "").trim().toLowerCase();
      if (mark && !DONE.includes(mark)) out.push(`finding F${i + 1}: "${mark}" is not y or n`);
    });
  return out;
}

/** Who marked a sheet, as its own line says, or nothing. */
export function markerOf(sheet: string): string {
  const head = sheet.split(/^## /m)[0] ?? "";
  return (new RegExp(`^${MARKED_BY}[ \\t]*(.*)$`, "m").exec(head)?.[1] ?? "").trim();
}

/** A finding of the judge's as a person marked it: right, or not. */
export interface FindingMark extends Finding {
  right: boolean;
}

/** The marks read back from a sheet's second part. A finding left unmarked was skipped. */
export function findingMarksOf(sheet: string): FindingMark[] {
  const out: FindingMark[] = [];
  const second = sheet.split(PART_TWO)[1] ?? "";
  for (const part of second.split(/^## F\d+\. /m).slice(1)) {
    const head = /^(miscredited|unsupported): (\S+)/.exec(part);
    const mark = /^\[\s*([ynYN])\s*\]/m.exec(part);
    if (!head || !mark) continue;
    out.push({
      id: head[2] ?? "",
      kind: head[1] as Finding["kind"],
      right: (mark[1] ?? "").toLowerCase() === "y",
      claim: [...part.matchAll(/^> ?(.*)$/gm)]
        .map((m) => m[1] ?? "")
        .join(" ")
        .trim(),
      why: (/^The judge's reason: (.*)$/m.exec(part)?.[1] ?? "").trim(),
    });
  }
  return out;
}

const WORTH = { yes: 1, partly: 0.5, no: 0 } as const;

/** Where a person's marks and the judge's verdicts agree and differ. */
export function judgeCheckOf(
  cases: EvalCase[],
  kept: Kept,
  marks: Marks[],
  findings: FindingMark[] = [],
  by = "",
): string {
  const scored = new Map(scoredOf(cases, kept.rows, kept.verdicts).map((s) => [s.row.id, s]));
  let points = 0;
  let same = 0;
  let judgeHigher = 0;
  let judgeLower = 0;
  let nots = 0;
  let sameNots = 0;
  const differ: string[] = [];
  const notes: string[] = [];
  let answers = 0;
  for (const mark of marks) {
    const s = scored.get(mark.id);
    if (!s?.verdict || s.c.set !== "open") continue;
    answers++;
    for (const { n, met } of mark.must) {
      const judge = s.verdict.must.find((m) => m.n === n);
      const said = judge?.met ?? "no";
      points++;
      if (said === met) {
        same++;
        continue;
      }
      if (WORTH[said] > WORTH[met]) judgeHigher++;
      else judgeLower++;
      differ.push(
        `- ${mark.id}, point ${n} ("${s.c.must[n - 1]?.say ?? ""}"): marked ${met}, the judge said ${said}${judge?.why ? `: ${judge.why}` : ""}`,
      );
    }
    s.c.must_not.forEach((text, i) => {
      const n = i + 1;
      const person = mark.broken.includes(n);
      const judge = s.verdict?.must_not.find((m) => m.n === n);
      nots++;
      if (person === (judge?.broken === true)) {
        sameNots++;
        return;
      }
      differ.push(
        person
          ? `- ${mark.id}, must not ${n} ("${text}"): marked as done, the judge found nothing`
          : `- ${mark.id}, must not ${n} ("${text}"): not marked, the judge found it: "${judge?.quote ?? ""}"`,
      );
    });
    const faults = faultsIn(s.verdict);
    if (mark.note || faults.length)
      notes.push(
        `- ${mark.id}: ${mark.note ? `marked "${mark.note}"` : "nothing else marked"}; the judge found ${faults.join(", ") || "nothing else"}`,
      );
  }
  return [
    `# The judge against a reader's marks: ${kept.label}`,
    "",
    by ? `Marked by ${by.replace(/\.$/, "")}.` : "The sheet does not say who marked it.",
    "",
    `${answers} answers marked. Of ${points} right points, the two agree on ${same} (${percent(same / Math.max(1, points))}); the judge was the more generous on ${judgeHigher} and the stricter on ${judgeLower}. Of ${nots} must-nots, they agree on ${sameNots} (${percent(sameNots / Math.max(1, nots))}).`,
    "",
    "## Where they differ",
    "",
    ...(differ.length ? differ : ["Nowhere."]),
    "",
    "## What else each found",
    "",
    ...(notes.length ? notes : ["Nothing."]),
    "",
    ...(findings.length
      ? [
          "## The judge's own findings, confirmed or not",
          "",
          `Of ${findings.length} findings marked, the judge was right on ${findings.filter((f) => f.right).length} (${percent(findings.filter((f) => f.right).length / findings.length)}): ${(
            ["miscredited", "unsupported"] as const
          )
            .map((kind) => {
              const mine = findings.filter((f) => f.kind === kind);
              return `${kind} ${mine.filter((f) => f.right).length} of ${mine.length}`;
            })
            .join(", ")}.`,
          "",
          ...findings
            .filter((f) => !f.right)
            .map(
              (f) => `- Not so, ${f.kind} in ${f.id}: "${f.claim}". The judge's reason: ${f.why}`,
            ),
          "",
        ]
      : []),
  ].join("\n");
}
