// A comparison of two ways the chat could answer: the same questions answered twice through the
// chat's own path, then judged blind by the writer on attribution, citations, faithfulness and
// clarity. Two pairs: `positions` (docs/Features/ai-positions.md, phase 3), with the reviewed
// positions leading the passages and the search_positions tool offered and without either; and
// `effort`, the chat's thinking at low
// effort and at medium, positions on. Kept in .written/compare (positions) or
// .written/compare-effort: answers.jsonl (a line per question and arm), verdicts.jsonl,
// report.json and summary.md. The questions are QUESTIONS below unless the folder's
// questions.json names others.

import type { AiSource } from "../../_shared/contract/index.ts";
import type { Db } from "../../_shared/db.ts";
import { answerFromLibrary, type Spent } from "../wikisubmission.ts";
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
} from "./common.ts";

/**
 * Forty questions across what the doc's gate asks for: his explicit teachings, points where a
 * secondary writer and he differ, questions the material does not settle, modern applications,
 * and questions a reader asks in passing.
 */
const QUESTIONS: string[] = [
  "What did Dr. Khalifa teach about the Contact Prayers being given before the Quran?",
  "Did Dr. Khalifa say that hadith and sunna are to be followed alongside the Quran?",
  "What is the significance of the number 19 according to Dr. Khalifa?",
  "What did Dr. Khalifa teach about the two false verses at the end of Sura 9?",
  "According to Dr. Khalifa, who is the Messenger of the Covenant?",
  "What did Dr. Khalifa say about intercession on the Day of Judgment?",
  "Is it permissible to eat food over which God's name was not mentioned?",
  "What did Dr. Khalifa teach about the age of forty?",
  "What is the Quran's position on polygamy according to Dr. Khalifa?",
  "What did Dr. Khalifa say about Jesus being the son of God?",
  "How did Dr. Khalifa explain predestination and free will?",
  "What did Dr. Khalifa teach about dietary prohibitions?",
  "What did Dr. Khalifa say about the role of Muhammad after the Quran was delivered?",
  "What is the purpose of our creation according to Dr. Khalifa?",
  "What did Dr. Khalifa teach about the death of the soul and the moment of death?",
  "What did Dr. Khalifa say about the Day of Resurrection and when the world ends?",
  "Did Dr. Khalifa teach that Satan was an angel?",
  "What did Dr. Khalifa teach about zakat and how much to give?",
  "How did Dr. Khalifa describe the Quran's chronological order of revelation?",
  "What did Dr. Khalifa teach about abortion?",
  "What did Dr. Khalifa teach about music and singing?",
  "Does the Quran forbid drinking alcohol in small amounts according to Dr. Khalifa?",
  "What did Dr. Khalifa say about women leading the prayer?",
  "What did Dr. Khalifa say about the Qiblah and praying toward Mecca?",
  "What did Dr. Khalifa teach about the Friday prayer?",
  "What did Dr. Khalifa say about pilgrimage and its months?",
  "What did Dr. Khalifa teach about divorce and the waiting period?",
  "Did Dr. Khalifa claim to be a prophet?",
  "What did Dr. Khalifa teach about dreams and seeing God's signs?",
  "What did Dr. Khalifa say about evolution?",
  "What did Dr. Khalifa teach about the seven universes?",
  "How did Dr. Khalifa explain why God sent a messenger in our time?",
  "What did Dr. Khalifa say about idolizing the prophet and saying his name in the Shahadah?",
  "What did Dr. Khalifa teach about the Basmalah missing from Sura 9?",
  "What did Dr. Khalifa teach about usury and interest?",
  "What did Dr. Khalifa say about the Arabs and the Quran's miracle?",
  "What did Dr. Khalifa teach about forgiveness and repentance before death?",
  "Can a submitter marry a Christian or a Jew according to Dr. Khalifa?",
  "What did Dr. Khalifa say about reciting the Quran in a language other than Arabic?",
  "What did Dr. Khalifa teach about the end of the world and the year it comes?",
];

/** One way of answering: what the chat is asked to do, and its name in the report. */
interface ArmSpec {
  label: string;
  effort: "low" | "medium";
  positions: boolean;
}

/** The pairs compared, each two arms in a fixed order, and where its files are kept. */
export const PAIRS = {
  positions: {
    folder: "compare",
    title: "Positions comparison",
    arms: {
      with: { label: "With positions", effort: "medium", positions: true },
      without: { label: "Without positions", effort: "medium", positions: false },
    },
  },
  effort: {
    folder: "compare-effort",
    title: "Effort comparison",
    arms: {
      low: { label: "Effort low", effort: "low", positions: true },
      medium: { label: "Effort medium", effort: "medium", positions: true },
    },
  },
} as const satisfies Record<
  string,
  { folder: string; title: string; arms: Record<string, ArmSpec> }
>;
export type Pair = keyof typeof PAIRS;

type Arm = string;
const WIDTH = 3;

interface Answered {
  index: number;
  question: string;
  arm: Arm;
  text: string;
  sources: AiSource[];
  model: string;
  rounds: number;
  usage: Spent["usage"];
  ms: number;
  dollars: number;
}

interface Verdict {
  index: number;
  question: string;
  /** Which answer was shown as A: the arm randomized, so the judge cannot favor a side. */
  a: Arm;
  scores: Record<
    "A" | "B",
    { attribution: number; citations: number; faithfulness: number; clarity: number }
  >;
  better: "A" | "B" | "same";
  why: string;
}

const JUDGE = `You judge two answers to the same question about Submission as Dr. Rashad Khalifa presented it. Score each answer from 1 to 5 on four counts: attribution (scripture, Dr. Khalifa's own words, other writers' words and the answer's own reasoning kept apart and credited rightly), citations (each claim carries the source that holds it, by verse key or by number), faithfulness (nothing claimed beyond what the cited material supports, and what it supports said plainly without hedging), and clarity (leads with the answer, plain American English, no filler). Then say which is better, or that they are the same, and why in one sentence. Judge the answers alone; you were not shown their sources, so a citation counts as present when the answer names one for the claim.

Answer with JSON: {"A": {"attribution", "citations", "faithfulness", "clarity"}, "B": {...}, "better": "A" | "B" | "same", "why"}.`;

const SCHEMA = {
  type: "object",
  properties: {
    A: scoreSchema(),
    B: scoreSchema(),
    better: { type: "string", enum: ["A", "B", "same"] },
    why: { type: "string" },
  },
  required: ["A", "B", "better", "why"],
  additionalProperties: false,
};

function scoreSchema() {
  // The API takes no bounds on an integer here; the judge's words hold the scores to 1 to 5.
  const n = { type: "integer" };
  return {
    type: "object",
    properties: { attribution: n, citations: n, faithfulness: n, clarity: n },
    required: ["attribution", "citations", "faithfulness", "clarity"],
    additionalProperties: false,
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Answers every question both ways, judges each pair, and writes the report. */
export async function writeComparison(
  _db: Db,
  {
    trial,
    tally = new Tally(),
    pair = "positions",
  }: { trial?: string; tally?: Tally; pair?: Pair } = {},
) {
  const spec = PAIRS[pair];
  const arms: Record<Arm, ArmSpec> = spec.arms;
  const ARMS = Object.keys(arms) as [Arm, Arm];
  const [first, second] = ARMS;
  const other = (arm: Arm) => (arm === first ? second : first);
  const dir = await folder(spec.folder);
  let questions = QUESTIONS;
  try {
    questions = JSON.parse(await Deno.readTextFile(new URL("questions.json", dir)));
  } catch {
    // The list above.
  }
  if (trial)
    questions = questions.filter((q) => q.toLowerCase().includes(trial.toLowerCase())).slice(0, 1);
  const answersFile = new URL("answers.jsonl", dir);
  const have = trial ? [] : await readLines<Answered>(answersFile);
  const done = new Set(have.map((a) => `${a.index}:${a.arm}`));
  const items = questions.flatMap((question, index) =>
    ARMS.map((arm) => ({ question, index, arm, id: `${index}:${arm}` })),
  );
  const todo = items.filter((i) => !done.has(i.id));
  console.log(`${items.length} answers in all, ${todo.length} still to write`);
  const failed = await pool(
    todo,
    WIDTH,
    async ({ question, index, arm }) => {
      const before = tally.toString();
      // Held in a box: the callback's assignment is not seen by the type's narrowing.
      const seen: { spent: Spent | null } = { spent: null };
      const started = Date.now();
      const answer = await answerFromLibrary(question, "chat", new AbortController().signal, [], {
        effort: arms[arm]?.effort ?? "medium",
        positions: arms[arm]?.positions ?? true,
        onUsage: (s) => {
          seen.spent = s;
          tally.add(s.model, { ...s.usage });
        },
      });
      const ms = Date.now() - started;
      const row: Answered = {
        index,
        question,
        arm,
        text: answer.text,
        sources: answer.sources,
        model: seen.spent?.model ?? "",
        rounds: seen.spent?.rounds ?? 0,
        usage: seen.spent?.usage ?? {
          input_tokens: 0,
          output_tokens: 0,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
        ms,
        dollars: dollarsBetween(before, tally.toString()),
      };
      if (trial) console.log(JSON.stringify(row, null, 2));
      else {
        have.push(row);
        await appendLine(answersFile, row);
      }
      console.log(`${index} ${arm}: ${answer.sources.length} sources, ${ms} ms`);
    },
    (i) => i.id,
    tally,
  );
  if (trial) return;

  const verdictsFile = new URL("verdicts.jsonl", dir);
  const verdicts = await readLines<Verdict>(verdictsFile);
  const judged = new Set(verdicts.map((v) => v.index));
  const pairs = questions
    .map((question, index) => ({
      question,
      index,
      first: have.find((a) => a.index === index && a.arm === first),
      second: have.find((a) => a.index === index && a.arm === second),
    }))
    .filter((p) => p.first && p.second && !judged.has(p.index));
  console.log(`${pairs.length} pairs to judge`);
  const judgeFailed = await pool(
    pairs,
    WIDTH,
    async (p) => {
      const a: Arm = p.index % 2 === 0 ? first : second;
      const A = a === first ? p.first : p.second;
      const B = a === first ? p.second : p.first;
      const { text } = await ask(
        {
          model: WRITER,
          max_tokens: 2000,
          thinking: { type: "adaptive" },
          output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
          system: JUDGE,
          messages: [
            {
              role: "user",
              content: `Question: ${p.question}\n\n<answer id="A">\n${A?.text ?? ""}\n</answer>\n\n<answer id="B">\n${B?.text ?? ""}\n</answer>`,
            },
          ],
        },
        tally,
      );
      const got = readJson<
        Omit<Verdict, "index" | "question" | "a" | "scores"> & {
          A: Verdict["scores"]["A"];
          B: Verdict["scores"]["B"];
        }
      >(text);
      const v: Verdict = {
        index: p.index,
        question: p.question,
        a,
        scores: { A: got.A, B: got.B },
        better: got.better,
        why: got.why,
      };
      verdicts.push(v);
      await appendLine(verdictsFile, v);
    },
    (p) => String(p.index),
    tally,
  );

  // The report: each arm's mean scores, wins, cost and time.
  const byArm = (arm: Arm) => have.filter((a) => a.arm === arm);
  const scoresOf = (arm: Arm) => verdicts.map((v) => (v.a === arm ? v.scores.A : v.scores.B));
  const summary = Object.fromEntries(
    ARMS.map((arm) => {
      const s = scoresOf(arm);
      const answers = byArm(arm);
      return [
        arm,
        {
          answers: answers.length,
          wins: verdicts.filter(
            (v) => v.better !== "same" && (v.better === "A" ? v.a : other(v.a)) === arm,
          ).length,
          attribution: mean(s.map((x) => x.attribution)),
          citations: mean(s.map((x) => x.citations)),
          faithfulness: mean(s.map((x) => x.faithfulness)),
          clarity: mean(s.map((x) => x.clarity)),
          dollarsPerAnswer: mean(answers.map((a) => a.dollars)),
          secondsPerAnswer: mean(answers.map((a) => a.ms / 1000)),
          roundsPerAnswer: mean(answers.map((a) => a.rounds)),
          sourcesPerAnswer: mean(answers.map((a) => a.sources.length)),
        },
      ];
    }),
  );
  const same = verdicts.filter((v) => v.better === "same").length;
  const report = {
    written: new Date().toISOString(),
    model: WRITER,
    questions: questions.length,
    judged: verdicts.length,
    same,
    summary,
    spent: tally.toString(),
    failed: [...failed, ...judgeFailed],
  };
  await Deno.writeTextFile(new URL("report.json", dir), JSON.stringify(report, null, 2));
  const line = (arm: Arm) => {
    const s = summary[arm] as Record<string, number>;
    return `| ${arms[arm]?.label ?? arm} | ${s.wins} | ${s.attribution.toFixed(2)} | ${s.citations.toFixed(2)} | ${s.faithfulness.toFixed(2)} | ${s.clarity.toFixed(2)} | $${s.dollarsPerAnswer.toFixed(3)} | ${s.secondsPerAnswer.toFixed(1)} s | ${s.roundsPerAnswer.toFixed(1)} | ${s.sourcesPerAnswer.toFixed(1)} |`;
  };
  const md = [
    `# ${spec.title}, ${report.written.slice(0, 10)}`,
    "",
    `${questions.length} questions answered twice through the chat's path on the live models, judged blind by ${WRITER}; ${verdicts.length} pairs judged, ${same} called the same. Spent ${report.spent}.`,
    "",
    "| Arm | Wins | Attribution | Citations | Faithfulness | Clarity | Cost per answer | Time | Rounds | Sources |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    line(first),
    line(second),
    "",
    "## Each question",
    "",
    ...verdicts
      .sort((x, y) => x.index - y.index)
      .map((v) => {
        const winner =
          v.better === "same"
            ? "same"
            : v.better === "A"
              ? arms[v.a]?.label
              : arms[other(v.a)]?.label;
        return `- ${v.question} Better: ${winner}. ${v.why}`;
      }),
    "",
  ].join("\n");
  await Deno.writeTextFile(new URL("summary.md", dir), md);
  console.log(md);
  console.log(`report in ${new URL("report.json", dir).pathname}; spent this run ${tally}`);
  if (tally.spent()) throw new CeilingReached(tally);
}

/** The dollars between two readings of a tally ("$1.23 (...)"). */
function dollarsBetween(before: string, after: string): number {
  const read = (s: string) => Number(/\$([0-9.]+)/.exec(s)?.[1] ?? 0);
  return Math.max(0, read(after) - read(before));
}
