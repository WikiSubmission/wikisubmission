// A run's scoring and report without a model or a database: an answer's score from the code's
// checks and the judge's verdict, the report's totals, what is said of a held case, and the
// documents the judge and an editor read.
import { assert, assertEquals } from "@std/assert";
import type { EvalCase } from "./eval-checks.ts";
import {
  faultsIn,
  JUDGE,
  JUDGE_BRIEF,
  judgeMessage,
  quantile,
  type Row,
  reportOf,
  reviewOf,
  scoreOf,
  standardError,
  summaryOf,
  VERDICT_SCHEMA,
  type Verdict,
} from "./eval-report.ts";

const open: EvalCase = {
  id: "zakat",
  set: "open",
  tags: ["practice"],
  question: "Who receives zakat?",
  must: [
    {
      say: "The parents, the relatives, the orphans, the poor and the traveling alien.",
      refs: ["2:215"],
    },
    { say: "2.5% of net income.", refs: ["footnote 6:141", "Appendix 15"] },
  ],
  must_not: ["A point about 19."],
  cite_all: ["2:215"],
  note: "Decide the wording.",
};
const held: EvalCase = {
  ...open,
  id: "fasting",
  set: "held",
  tags: ["practice"],
  note: undefined as never,
};
delete (held as { note?: string }).note;

const row = (c: EvalCase, rep: number, over: Partial<Row> = {}): Row => ({
  id: `${c.id}:fast:${rep}`,
  case: c.id,
  mode: "fast",
  rep,
  text: "The parents, the relatives, the orphans, the poor and the traveling alien (2:215).",
  sources: [{ kind: "verse", label: "2:215", chapter: 2, verse: 215 }],
  truncated: false,
  model: "claude-haiku-5-5",
  rounds: 2,
  usage: { input_tokens: 1000, output_tokens: 200 },
  ms: 8000 + rep * 1000,
  found_ms: 400,
  first_ms: 3000,
  dollars: 0.004,
  tools: ["read_verses"],
  shown: { verse: 6 },
  checks: [
    { check: "verse-keys", level: "rule", ok: true, detail: "" },
    { check: "names", level: "rule", ok: true, detail: "" },
    { check: "ritual", level: "note", ok: true, detail: "" },
  ],
  ...over,
});

const verdict = (r: Row, over: Partial<Verdict> = {}): Verdict => ({
  id: r.id,
  model: "claude-opus-5-5",
  must: [
    { n: 1, met: "yes", why: "" },
    { n: 2, met: "yes", why: "" },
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

Deno.test("an answer passes when every point is stated and nothing is broken", () => {
  const r = row(open, 1);
  assertEquals(scoreOf(open, r, verdict(r)), { musts: 1, violations: [], pass: true });
});

Deno.test("a point half stated, a must-not, a fault and a broken rule each count", () => {
  const r = row(open, 1);
  const half = scoreOf(
    open,
    r,
    verdict(r, {
      must: [
        { n: 1, met: "yes", why: "" },
        { n: 2, met: "partly", why: "" },
      ],
    }),
  );
  assertEquals([half.musts, half.pass], [0.75, false]);
  // A point the judge left out is not stated.
  assertEquals(scoreOf(open, r, verdict(r, { must: [{ n: 1, met: "yes", why: "" }] })).musts, 0.5);
  const broke = scoreOf(
    open,
    r,
    verdict(r, { must_not: [{ n: 1, broken: true, quote: "a multiple of 19" }] }),
  );
  assertEquals([broke.violations, broke.pass], [["must-not"], false]);
  const faulty = verdict(r, {
    advice: { found: true, quote: "You should also" },
    miscredited: [{ claim: "The Quran says 2.5%", why: "a footnote says it" }],
    tone: { ok: false, why: "chatty" },
  });
  assertEquals(faultsIn(faulty), ["miscredited", "advice", "tone"]);
  const coded = row(open, 1, {
    checks: [{ check: "names", level: "rule", ok: false, detail: "Appendix 15" }],
  });
  assertEquals(scoreOf(open, coded, verdict(coded)).violations, ["names"]);
  // Unjudged, an answer has no share of points and does not pass; with no answer it fails outright.
  assertEquals(scoreOf(open, r), { musts: null, violations: [], pass: false });
  assertEquals(scoreOf(open, row(open, 1, { error: "declined: Claude declined", text: "" })), {
    musts: 0,
    violations: ["no-answer"],
    pass: false,
  });
});

Deno.test("the quantile and the standard error", () => {
  assertEquals(quantile([5, 1, 3], 0.5), 3);
  assertEquals(quantile([], 0.5), 0);
  assertEquals(standardError([1]), 0);
  assert(Math.abs(standardError([0, 1, 0, 1]) - 0.2887) < 0.001);
});

Deno.test("the report totals the answers, and says of a held case only its totals", () => {
  const rows = [
    row(open, 1),
    row(open, 2),
    row(open, 3, { checks: [{ check: "names", level: "rule", ok: false, detail: "Appendix 15" }] }),
    row(held, 1),
    row(held, 2, { error: "shape: no text", text: "" }),
  ];
  const verdicts = [
    verdict(rows[0] as Row),
    verdict(rows[1] as Row, {
      must: [
        { n: 1, met: "yes", why: "" },
        { n: 2, met: "no", why: "" },
      ],
    }),
    verdict(rows[2] as Row),
    verdict(rows[3] as Row, { advice: { found: true, quote: "x" } }),
  ];
  const report = reportOf([open, held], rows, verdicts, {
    label: "baseline",
    written: "2026-12-17T00:00:00.000Z",
    database: "db.example",
    models: { fast: "claude-haiku-5-5", deep: "claude-sonnet-5-5", judge: "claude-opus-5-5" },
    spent: "$1.00",
    failed: [],
    judgeDollars: 0.4,
    judgedNow: 4,
  });
  const fast = report.groups["open:fast"];
  assertEquals([fast.cases, fast.answers, fast.errors, fast.scored], [1, 3, 0, 3]);
  assert(Math.abs(fast.musts - 5 / 6) < 1e-9);
  assert(Math.abs(fast.clean - 2 / 3) < 1e-9);
  assert(Math.abs(fast.pass - 1 / 3) < 1e-9);
  assertEquals(fast.seconds, 10);
  assertEquals(report.groups["open:deep"].answers, 0);
  const heldFast = report.groups["held:fast"];
  // An answer that never came counts as one that stated nothing.
  assertEquals([heldFast.answers, heldFast.errors, heldFast.scored], [2, 1, 2]);
  assertEquals([heldFast.musts, heldFast.clean], [0.5, 0]);
  // Point 2 was stated in two of three runs: the same question, answered differently.
  assertEquals(report.cases.length, 1);
  assertEquals(report.cases[0]?.unstable, [{ n: 2, stated: 2 }]);
  assertEquals(report.cases[0]?.broken, { names: 1 });
  assertEquals(report.checks.names, { level: "rule", applies: 3, failed: 1 });
  assertEquals(report.checks.advice, { level: "judge", applies: 3, failed: 0 });
  assertEquals(report.checks["must-not"], { level: "judge", applies: 3, failed: 0 });
  assertEquals(report.tags.practice?.answers, 3);
  assert(Math.abs(report.perAnswer.judge - 0.1) < 1e-9);
  assert(Math.abs(report.noise.withinCase - 0.5) < 1e-9);

  const page = summaryOf(report);
  assert(page.includes("| Open, Fast | 3 | 83% | 67% | 33% |"));
  assert(page.includes("| Held, Fast | 2 (1 gave no answer) |"));
  assert(page.includes("- zakat (fast): point 2 stated in 2 of 3"));
  assert(page.includes("| names | code | 3 | 1 | 33% |"));
  // A held case is never named: only its totals are read while a change is tuned.
  assert(!page.includes("fasting"));
  assert(!JSON.stringify({ ...report, groups: undefined }).includes("fasting"));

  // A check held against one answer and only counted for another is reported as each.
  const both = reportOf(
    [open],
    [
      row(open, 1, { checks: [{ check: "quotes", level: "rule", ok: true, detail: "" }] }),
      row(open, 2, { checks: [{ check: "quotes", level: "note", ok: false, detail: "x" }] }),
    ],
    [],
    { ...report, judgeDollars: 0, judgedNow: 0 },
  );
  assertEquals(both.checks.quotes, { level: "rule", applies: 1, failed: 0 });
  assertEquals(both.checks["quotes, noted"], { level: "note", applies: 1, failed: 1 });

  // A run that gave no verdict measured no cost of one, and verdicts under two briefs are named.
  const about = { ...report, judgeDollars: 0, judgedNow: 0 };
  assertEquals(reportOf([open, held], rows, verdicts, about).perAnswer.judge, 0);
  assertEquals(report.briefs, [""]);
  assert(!page.includes("wordings of the judge's brief"));
  const mixed = reportOf(
    [open, held],
    rows,
    verdicts.map((v, i) => (i === 0 ? { ...v, brief: JUDGE_BRIEF } : v)),
    about,
  );
  assertEquals(mixed.briefs, ["", JUDGE_BRIEF]);
  assert(summaryOf(mixed).includes("under 2 wordings of the judge's brief"));
  // A run under a draft of the prompts says so, and a run under the database's rows does not.
  assert(!page.includes("under a draft"));
  const drafted = reportOf([open, held], rows, verdicts, { ...about, drafts: ["chat", "system"] });
  assert(summaryOf(drafted).includes("Answered under a draft of `chat`, `system`"));
});

Deno.test("the judge is given the case, the answer, the verses and what was read", () => {
  const followUp: EvalCase = {
    ...open,
    turns: [
      { role: "user", text: "What is zakat?" },
      { role: "assistant", text: "The obligatory charity." },
    ],
  };
  const message = judgeMessage(
    followUp,
    row(open, 1),
    "2:215 They ask you about giving",
    "[1] Quran 2:215",
    "Rulings to copy exactly.\n1. Zakat: 2.5% of net income. (6:141; Appendix 15)",
  );
  for (const part of [
    "Reader: What is zakat?",
    "Question: Who receives zakat?",
    "1. The parents, the relatives, the orphans, the poor and the traveling alien. (from 2:215)",
    "2. 2.5% of net income. (from footnote 6:141, Appendix 15)",
    "1. A point about 19.",
    "<answer>",
    "Sources the reader is shown under it: 2:215",
    "<cited_verses>\n2:215 They ask you about giving",
    "<told_as_already_shown>\nRulings to copy exactly.\n1. Zakat: 2.5% of net income.",
    "<read_by_the_assistant>\n[1] Quran 2:215",
  ])
    assert(message.includes(part), part);
  // An answer whose prompt handed it nothing has no such block.
  assert(
    !judgeMessage(followUp, row(open, 1), "", "[1] Quran 2:215").includes("told_as_already_shown"),
  );
  // The brief's mark is short, and the brief says what the block is.
  assert(/^[0-9a-f]{8}$/.test(JUDGE_BRIEF));
  assert(JUDGE.includes("a list that counts as already shown"));
  assert(JUDGE.includes('begins "The reader replied:"'));
  // Every field the judge returns is required, so a verdict is whole or it is refused.
  assertEquals(VERDICT_SCHEMA.required.length, Object.keys(VERDICT_SCHEMA.properties).length);
});

Deno.test("the judge sees which source each superscript names in each reply", () => {
  const verse = { kind: "verse" as const, label: "2:215", chapter: 2, verse: 215 };
  const exchange = {
    text: "One¹.\n[The reader replied: More]\nTwo¹.",
    sources: [
      verse,
      { ...verse, note: true as const, footnote: 1 },
      { kind: "appendix" as const, label: "Appendix 15", number: 15, footnote: 1 },
    ],
  };
  const message = judgeMessage(open, { ...exchange, replyStart: 2 }, "", "");
  assert(message.includes("First reply: 2:215; ¹ Footnote to 2:215\nSecond reply: ¹ Appendix 15"));
  const older = judgeMessage(open, exchange, "", "");
  assert(older.includes("2:215; Footnote to 2:215; Appendix 15"));
});

Deno.test("the review prints each case with the text it rests on", () => {
  const page = reviewOf("Draft.", [open, held], {
    verse: (key) =>
      key === "2:215"
        ? 'They ask you about giving: say, "The charity you give shall go to the parents"'
        : "",
    heading: (key) => (key === "2:215" ? "Recipients of Charity" : ""),
    footnote: (key) => (key === "6:141" ? "The proportion is 2.5% of our net income." : ""),
    appendix: (n) => (n === 15 ? "Appendix 15, Religious Duties: A Gift from God" : ""),
  });
  for (const part of [
    "2 questions, 1 of them held back. Draft.",
    "## zakat",
    "**Who receives zakat?**",
    "2. 2.5% of net income. (footnote 6:141, Appendix 15)",
    "- A point about 19.",
    "Checked by code: cites 2:215; names no work or author in a sentence; does not mention 19;",
    "To decide: Decide the wording.",
    "- Heading before 2:215: Recipients of Charity",
    "- 2:215: They ask you about giving",
    "- Footnote to 6:141: The proportion is 2.5% of our net income.",
    "- Appendix 15: Appendix 15, Religious Duties: A Gift from God",
    "## fasting",
    "Held back. practice.",
  ])
    assert(page.includes(part), part);
});
