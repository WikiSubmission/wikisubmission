// Two runs set side by side and the judge checked against a person's marks, without a model or
// a database: what counts as a change, what is said of a held case, and what a sheet shows.
import { assert, assertEquals } from "@std/assert";
import type { EvalCase } from "./eval-checks.ts";
import {
  comparisonOf,
  comparisonPage,
  findingMarksOf,
  judgeCheckOf,
  type Kept,
  markerOf,
  marksOf,
  pairedOf,
  sheetAnswers,
  sheetFindings,
  sheetOf,
  unreadOf,
} from "./eval-compare.ts";
import { JUDGE_BRIEF, type Row, type Verdict } from "./eval-report.ts";

const caseOf = (id: string, set: "open" | "held" = "open"): EvalCase => ({
  id,
  set,
  tags: ["practice"],
  question: `What about ${id}?`,
  must: [
    { say: "The first point.", refs: ["2:215"] },
    { say: "The second point.", refs: [] },
  ],
  must_not: ["A point about 19."],
});
const open = Array.from({ length: 9 }, (_, i) => caseOf(`open-${i + 1}`));
const held = Array.from({ length: 8 }, (_, i) => caseOf(`held-${i + 1}`, "held"));
const cases = [...open, ...held];

const row = (c: EvalCase, rep: number, over: Partial<Row> = {}): Row => ({
  id: `${c.id}:fast:${rep}`,
  case: c.id,
  mode: "fast",
  rep,
  text: `The answer to ${c.id}.\n\nIts second paragraph.`,
  sources: [{ kind: "verse", label: "2:215", chapter: 2, verse: 215 }],
  truncated: false,
  model: "claude-haiku-5-5",
  rounds: 2,
  usage: { input_tokens: 1000, output_tokens: 200 },
  ms: 9000,
  found_ms: 400,
  first_ms: 3000,
  dollars: 0.004,
  tools: [],
  shown: {},
  checks: [{ check: "names", level: "rule", ok: true, detail: "" }],
  ...over,
});
type Met = "yes" | "partly" | "no";
const verdict = (r: Row, met: [Met, Met], over: Partial<Verdict> = {}): Verdict => ({
  id: r.id,
  model: "claude-opus-5-5",
  brief: JUDGE_BRIEF,
  must: [
    { n: 1, met: met[0], why: "the judge's reason for point one" },
    { n: 2, met: met[1], why: "the judge's reason for point two" },
  ],
  must_not: [{ n: 1, broken: false, quote: "" }],
  answers: { ok: true, why: "" },
  unsupported: [],
  miscredited: [],
  advice: { found: false, quote: "" },
  argues: { found: false, quote: "" },
  as_god: { found: false, quote: "" },
  reports: { found: false, quote: "" },
  hedges: { found: false, quote: "" },
  tone: { ok: true, why: "" },
  ...over,
});
/** A label in which every answer is judged alike, two runs a question. */
const kept = (label: string, met: [Met, Met], over: Partial<Verdict> = {}): Kept => {
  const rows = cases.flatMap((c) => [row(c, 1), row(c, 2)]);
  return { label, rows, verdicts: rows.map((r) => verdict(r, met, over)) };
};

Deno.test("a difference is a change only beyond twice its error, on questions enough", () => {
  const values = (xs: number[]) => new Map(xs.map((x, i) => [`q${i}`, x]));
  const half = values(Array.from({ length: 10 }, () => 0.5));
  const better = pairedOf(half, values([1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0.5]));
  assertEquals([better.cases, better.reading], [10, "better"]);
  assert(Math.abs(better.difference - 0.4) < 1e-9);
  assertEquals(pairedOf(values([1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0.5]), half).reading, "worse");
  // Half up and half down by the same is no change, and so is no movement at all.
  const mixed = pairedOf(half, values([1, 0, 1, 0, 1, 0, 1, 0, 1, 0]));
  assertEquals([mixed.difference, mixed.reading], [0, "no change"]);
  assertEquals(pairedOf(half, half).reading, "no change");
  // A handful of questions gives no reading, and a question only one label holds is left out.
  const few = pairedOf(values([0, 0, 0]), values([1, 1, 1, 1]));
  assertEquals([few.cases, few.reading], [3, "too few"]);
});

Deno.test("two labels are compared question by question, a held case only in the totals", () => {
  const before = kept("baseline", ["yes", "no"], { advice: { found: true, quote: "x" } });
  const after = kept("shorter-prompts", ["yes", "yes"]);
  const c = comparisonOf(cases, before, after);
  const of = (set: string, measure: string) =>
    c.groups.find((g) => g.set === set && g.mode === "fast" && g.measure === measure)?.paired;
  assertEquals(of("open", "Right points stated")?.cases, 9);
  assertEquals(of("open", "Right points stated")?.reading, "better");
  assertEquals(of("held", "Right points stated")?.reading, "better");
  assertEquals(of("open", "Broke no rule")?.after, 1);
  assertEquals(c.rules, [{ rule: "advice", before: 1, after: 0 }]);
  assertEquals(c.moved.length, 9);
  assertEquals(c.moved[0]?.after, 1);

  const page = comparisonPage(c);
  assert(page.includes("| Open, Fast | Right points stated | 9 | 50% | 100% | +50 | 0 | better |"));
  assert(page.includes("| Held, Fast | Right points stated | 8 | 50% | 100% | +50 | 0 | better |"));
  assert(page.includes("| advice | 100% | 0% | -100 |"));
  assert(page.includes("| baseline, Fast | 18 |"));
  assert(page.includes("| open-1 | fast | 50% | 100% | +50 |"));
  // No held question is named, and no chat that was not asked has a line.
  assert(!page.includes("held-"));
  assert(!page.includes("Deeper"));
  assert(!page.includes("--rejudge"));
  // Verdicts under two briefs measure the judge as well as the change.
  const older = { ...before, verdicts: before.verdicts.map((v) => ({ ...v, brief: "0000abcd" })) };
  assert(comparisonPage(comparisonOf(cases, older, after)).includes("--rejudge"));
});

Deno.test("the sheet shows a person the answer and the standard, never the verdict", () => {
  const label = kept("baseline", ["yes", "partly"]);
  label.rows.push(row(open[0] as EvalCase, 3, { mode: "deep", id: "open-1:deep:1" }));
  label.verdicts.push(verdict(label.rows.at(-1) as Row, ["yes", "yes"]));
  const answers = sheetAnswers(cases, label, 6);
  assertEquals(answers.length, 6);
  // One answer a question, open questions alone, the same ones every time.
  assertEquals(new Set(answers.map((s) => s.c.id)).size, 6);
  assert(answers.every((s) => s.c.set === "open"));
  assertEquals(
    sheetAnswers(cases, label, 6).map((s) => s.row.id),
    answers.map((s) => s.row.id),
  );
  assertEquals(sheetAnswers(cases, label, 50).length, 9);
  // An answer that was never judged or never came is not asked about.
  const unjudged = { ...label, verdicts: [] };
  assertEquals(sheetAnswers(cases, unjudged, 6).length, 0);

  const sheet = sheetOf(cases, label, 6);
  assert(sheet.includes("6 answers."));
  assert(sheet.includes("> Its second paragraph."));
  assert(sheet.includes("1. [ ] The first point. (from 2:215)"));
  assert(
    sheet.includes("It must not: (does this answer do it? y or n)\n\n1. [ ] A point about 19."),
  );
  assert(
    sheet.includes("A right answer states: (does this answer state it? y, p for partly, or n)"),
  );
  assert(!sheet.includes("the judge's reason"));
  assert(!sheet.includes("held-"));
  // Unmarked, a sheet holds no marks.
  assertEquals(marksOf(sheet), []);
});

Deno.test("marks are read back and set beside the judge's", () => {
  const label = kept("baseline", ["yes", "partly"], {
    must_not: [{ n: 1, broken: true, quote: "a multiple of 19" }],
    advice: { found: true, quote: "You should" },
  });
  const sheet = sheetOf(cases, label, 3);
  const ids = sheetAnswers(cases, label, 3).map((s) => s.row.id);
  // The first agrees with the judge throughout, the second differs twice, the third is skipped.
  let n = 0;
  const filled = sheet
    .split(/(?=^## \d+\. )/m)
    .map((part) => {
      if (!part.startsWith("## ")) return part;
      n++;
      if (n === 1)
        return part
          .replace("1. [ ] The first", "1. [y] The first")
          .replace("2. [ ] The second", "2. [ P ] The second")
          .replace("1. [ ] A point about 19.", "1. [ Y ] A point about 19.")
          .replace("Else:", "Else: it closes with advice\nnobody asked for.");
      if (n === 2)
        return part
          .replace("1. [ ] The first", "1. [n] The first")
          .replace("2. [ ] The second", "2. [y] The second");
      return part;
    })
    .join("");
  const marks = marksOf(filled);
  assertEquals(marks, [
    {
      id: ids[0] as string,
      must: [
        { n: 1, met: "yes" },
        { n: 2, met: "partly" },
      ],
      broken: [1],
      note: "it closes with advice nobody asked for.",
    },
    {
      id: ids[1] as string,
      must: [
        { n: 1, met: "no" },
        { n: 2, met: "yes" },
      ],
      broken: [],
      note: "",
    },
  ]);
  assertEquals([unreadOf(filled), markerOf(filled)], [[], ""]);
  const page = judgeCheckOf(cases, label, marks);
  assert(page.includes("The sheet does not say who marked it."));
  assert(
    page.includes(
      "2 answers marked. Of 4 right points, the two agree on 2 (50%); the judge was the more generous on 1 and the stricter on 1. Of 2 must-nots, they agree on 1 (50%).",
    ),
  );
  assert(
    page.includes(
      `- ${ids[1]}, point 1 ("The first point."): marked no, the judge said yes: the judge's reason for point one`,
    ),
  );
  assert(
    page.includes(
      `- ${ids[1]}, must not 1 ("A point about 19."): not marked, the judge found it: "a multiple of 19"`,
    ),
  );
  assert(
    page.includes(
      `- ${ids[0]}: marked "it closes with advice nobody asked for."; the judge found advice`,
    ),
  );
});

Deno.test("a mark the sheet did not ask for is named, never guessed at", () => {
  const label = kept("baseline", ["yes", "partly"]);
  const sheet = sheetOf(cases, label, 3);
  const ids = sheetAnswers(cases, label, 3).map((s) => s.row.id);
  // A tick beside every line of the first answer, as a person approving the points would leave it.
  let n = 0;
  const ticked = sheet
    .split(/(?=^## \d+\. )/m)
    .map((part) => (part.startsWith("## ") && ++n === 1 ? part.replaceAll("[ ]", "[x]") : part))
    .join("")
    .replace("Marked by: ", "Marked by: an editor.");
  // None of it counts as a mark of the answer, and all of it is said back.
  assertEquals(marksOf(ticked), []);
  assertEquals(unreadOf(ticked), [
    `answer 1 (${ids[0]}), right point 1: "x" is not y, p or n`,
    `answer 1 (${ids[0]}), right point 2: "x" is not y, p or n`,
    `answer 1 (${ids[0]}), must not 1: "x" is not y or n`,
  ]);
  assertEquals(markerOf(ticked), "an editor.");
  assert(judgeCheckOf(cases, label, [], [], markerOf(ticked)).includes("Marked by an editor."));
  // A finding marked with anything but y or n is said back as well.
  const found = kept("baseline", ["yes", "yes"], {
    miscredited: [{ claim: "The Quran sets four units (2:215)", why: "the verse is on charity" }],
  });
  const second = sheetOf(cases, found, 5).replace(/(## F1\. [^\n]+\n\n)\[ \]/, "$1[ok]");
  assertEquals(unreadOf(second), ['finding F1: "ok" is not y or n']);
  assertEquals(findingMarksOf(second), []);
});

Deno.test("the judge's own findings are shown apart, and a person says which are right", () => {
  const label = kept("baseline", ["yes", "yes"], {
    miscredited: [{ claim: "The Quran sets four units (2:215)", why: "the verse is on charity" }],
    unsupported: [{ claim: "God is closer than anyone", why: "nothing read\nsays so" }],
  });
  const first = new Set(sheetAnswers(cases, label, 4).map((s) => s.row.id));
  const findings = sheetFindings(cases, label, 4, first);
  // Half of each kind, one an answer, none from an answer the first part shows or a held one.
  assertEquals(
    findings.map((f) => f.kind),
    ["miscredited", "miscredited", "unsupported", "unsupported"],
  );
  assertEquals(new Set(findings.map((f) => f.id)).size, 4);
  assert(findings.every((f) => !first.has(f.id) && f.id.startsWith("open-")));

  const sheet = sheetOf(cases, label, 5, (key) =>
    key === "2:215" ? "They ask you about giving" : "",
  );
  assert(sheet.includes("# Part two: what the judge found"));
  assert(sheet.includes("## F1. miscredited: open-"));
  assert(sheet.includes("> The Quran sets four units (2:215)"));
  assert(sheet.includes("The judge's reason: nothing read says so"));
  assert(sheet.includes("- 2:215: They ask you about giving"));
  // The first part still shows no verdict, and an unmarked sheet holds no marks of either kind.
  assert(!sheet.split("# Part two")[0]?.includes("the verse is on charity"));
  assertEquals([marksOf(sheet), findingMarksOf(sheet)], [[], []]);

  const filled = sheet
    .replace(/(## F1\. [^\n]+\n\n)\[ \]/, "$1[y]")
    .replace(/(## F3\. [^\n]+\n\n)\[ \]/, "$1[ N ]");
  const marked = findingMarksOf(filled);
  assertEquals(
    marked.map((f) => [f.kind, f.right]),
    [
      ["miscredited", true],
      ["unsupported", false],
    ],
  );
  assertEquals(marked[1]?.claim, "God is closer than anyone");
  // A note after the last answer's "Else:" does not run on into the second part.
  const last = sheetAnswers(cases, label, 5).length;
  const noted = filled.replace(
    new RegExp(`(## ${last}\\. [\\s\\S]*?)1\\. \\[ \\] The first`),
    "$11. [y] The first",
  );
  assertEquals(marksOf(noted).at(-1)?.note, "");
  const page = judgeCheckOf(cases, label, [], marked);
  assert(
    page.includes(
      "Of 2 findings marked, the judge was right on 1 (50%): miscredited 1 of 1, unsupported 0 of 1.",
    ),
  );
  assert(page.includes("- Not so, unsupported in open-"));
});
