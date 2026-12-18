// pnpm db ai:write <verses|accounts|overviews|topics|descriptions|contents|entries|passages|positions|compare|today|eval> [--trial=<value>] [--max-dollars=<n>] [--sql] [--set=<pilot|primary|newsletters|blog>] [--pair=<positions|effort>] [--rewrite] [--local] [--kinds=<kind,...>] [--drafts=<n>] [--fresh] [--scopes=<scope,...>] [--plan] [--from=<date>] [--days=<n>] [--recheck] [--rejudge] [--against=<label>] [--sheet[=<n>]] [--marks] [--prompts=<file>]:
// writes content ahead of time with Claude, reading production's library and Quran and writing
// nothing to any database. Each kind leaves a SQL file in packages/db/.written/<kind>/ for pnpm db
// prod:run. See docs/Features/ai.md, Written ahead. For overviews, `--list` stops at the list and
// `--sql` writes the SQL from what is written without asking for more. `--local` (read by
// ai-write.sh) reads the local stack. For today, `--plan` prints the schedule and asks nothing,
// `--from` and `--days` name the range (from today, 30 days), and `--trial=<date>` writes one day,
// printed. `eval` asks the test questions of the chat and scores the answers, and writes no SQL:
// `--questions=<file>` (read by ai-write.sh) names the cases, `--label` the run's folder,
// `--split=<open|held|all>`, `--ids` and `--tags` which cases, `--reps` and `--deep-reps` how many
// runs of each on the fast chat and the deeper one, `--no-judge` leaves the answers at what code
// checks, `--judge=<model>` names the judge, `--plan` checks the cases, writes the review document
// and the estimate and asks nothing, and `--trial=<id>` answers one case and prints it (the deeper
// chat with `--reps=0`). Over the answers a label already holds, `--recheck` makes the code checks
// again and asks nothing, and `--rejudge` gives again the verdicts another brief or judge gave.
// Three more read kept answers and ask nothing: `--against=<label>` sets the label beside an
// earlier one, `--sheet[=<n>]` writes the answers a person marks to check the judge (20 unless
// named), and `--marks` reads the marked sheet back. `--prompts=<file>` (read by ai-write.sh)
// answers under a draft of the prompts it names, a JSON object of prompt id to text, in place of
// the database's; a trial of `accounts` or `today` and today's plan take one too. A run stops starting new requests once it has spent `--max-dollars` (5
// unless named), and a run that is not a trial asks before it begins when a person is at the
// terminal.

import { BATCH_MS, serviceDb } from "../library/db.ts";
import { writeAccounts } from "./accounts.ts";
import { DEFAULT_MAX_DOLLARS, Tally } from "./common.ts";
import { PAIRS, type Pair, writeComparison } from "./compare.ts";
import { writeContents } from "./contents.ts";
import { writeDescriptions } from "./descriptions.ts";
import { writeEntries } from "./entries.ts";
import { writeEval } from "./eval.ts";
import { writeOverviews } from "./overviews.ts";
import { writePassages } from "./passages.ts";
import { POSITION_SETS, type PositionSet, writePositions } from "./positions.ts";
import { writeToday } from "./today.ts";
import { writeTopics } from "./topics.ts";
import { writeVerseNotes } from "./verses.ts";

const USAGE =
  "usage: pnpm db ai:write <verses|accounts|overviews|topics|descriptions|contents|entries|passages|positions|compare|today|eval> [--trial=<value>] [--max-dollars=<n>] [--set=<pilot|primary|newsletters|blog>] [--pair=<positions|effort>] [--rewrite] [--local] [--kinds=<kind,...>] [--drafts=<n>] [--fresh] [--scopes=<scope,...>] [--plan] [--from=<date>] [--days=<n>] [--questions=<file>] [--label=<name>] [--split=<open|held|all>] [--ids=<id,...>] [--tags=<tag,...>] [--reps=<n>] [--deep-reps=<n>] [--no-judge] [--judge=<model>] [--recheck] [--rejudge] [--against=<label>] [--sheet[=<n>]] [--marks] [--prompts=<file>]";

const [kind, ...rest] = Deno.args;
const trial = rest.find((a) => a.startsWith("--trial="))?.slice("--trial=".length);
// A draft of the prompts is for trying a change: the chat's test, one page or day printed and not
// kept, or a day's plan. A run that leaves SQL writes under the prompts production holds, so a
// page is never written in words the pages after it will not be.
const drafted = rest.some((a) => a.startsWith("--prompts="));
if (
  drafted &&
  kind !== "eval" &&
  !(kind === "accounts" && trial) &&
  !(kind === "today" && (trial || rest.includes("--plan")))
) {
  console.error(
    `--prompts is for eval, for a trial of accounts or today, and for today's plan\n${USAGE}`,
  );
  Deno.exit(2);
}
const asked = rest.find((a) => a.startsWith("--max-dollars="))?.slice("--max-dollars=".length);
const maxDollars = asked === undefined ? DEFAULT_MAX_DOLLARS : Number(asked);
if (!Number.isFinite(maxDollars) || maxDollars <= 0) {
  console.error(`--max-dollars is a number of dollars above zero\n${USAGE}`);
  Deno.exit(2);
}
if (
  ![
    "verses",
    "accounts",
    "overviews",
    "topics",
    "descriptions",
    "contents",
    "entries",
    "passages",
    "positions",
    "compare",
    "today",
    "eval",
  ].includes(kind ?? "")
) {
  console.error(USAGE);
  Deno.exit(2);
}
// Which works the positions writer reads; primary unless named.
const named = rest.find((a) => a.startsWith("--set="))?.slice("--set=".length);
const set = (named ?? "primary") as PositionSet;
if (!POSITION_SETS.includes(set)) {
  console.error(`--set is one of ${POSITION_SETS.join(", ")}\n${USAGE}`);
  Deno.exit(2);
}

// The Anthropic limit is the organization's: a run that spends it takes the live SubmissionAI down
// until it resets. A trial is one page, and `--sql`, `--plan`, a `--recheck` without `--rejudge`
// and what only reads kept answers (`--against`, `--sheet`, `--marks`) ask nothing, so none of
// them asks.
const recheckOnly = rest.includes("--recheck") && !rest.includes("--rejudge");
const readsKept = rest.some(
  (a) =>
    a.startsWith("--against=") || a === "--sheet" || a.startsWith("--sheet=") || a === "--marks",
);
const asks =
  !trial && !rest.includes("--sql") && !rest.includes("--plan") && !recheckOnly && !readsKept;
if (asks && Deno.stdin.isTerminal()) {
  const ok = confirm(
    `Write ${kind} with Claude, spending up to $${maxDollars.toFixed(
      2,
    )} of the organization's Anthropic limit?`,
  );
  if (!ok) Deno.exit(1);
}

// Which comparison `compare` runs; positions unless named.
const pairNamed = rest.find((a) => a.startsWith("--pair="))?.slice("--pair=".length);
const pair = (pairNamed ?? "positions") as Pair;
if (!(pair in PAIRS)) {
  console.error(`--pair is one of ${Object.keys(PAIRS).join(", ")}\n${USAGE}`);
  Deno.exit(2);
}

const tally = new Tally(maxDollars);
const db = serviceDb(BATCH_MS);

if (kind === "verses") {
  await writeVerseNotes(db, {
    tally,
    ...(trial ? { trial: Number(trial) } : {}),
  });
} else if (kind === "accounts") {
  // `--kinds=topic,theme` narrows the run, `--drafts=1` writes one draft a page and keeps it, and
  // `--fresh` writes again pages an earlier run chose.
  const kindsNamed = rest.find((a) => a.startsWith("--kinds="))?.slice("--kinds=".length);
  const draftsNamed = rest.find((a) => a.startsWith("--drafts="))?.slice("--drafts=".length);
  await writeAccounts(db, {
    tally,
    draft: drafted,
    fresh: rest.includes("--fresh"),
    ...(kindsNamed ? { kinds: kindsNamed.split(",") } : {}),
    ...(draftsNamed ? { drafts: Math.max(1, Number(draftsNamed) || 1) } : {}),
    ...(trial ? { trial } : {}),
  });
} else if (kind === "overviews") {
  // `--fresh` writes every stored overview again, in the instructions as they stand, and
  // `--scopes=everything,scripture` narrows a run to those scopes.
  const scopesNamed = rest.find((a) => a.startsWith("--scopes="))?.slice("--scopes=".length);
  await writeOverviews(db, {
    tally,
    fresh: rest.includes("--fresh"),
    ...(scopesNamed ? { only: scopesNamed.split(",") } : {}),
    ...(trial ? { trial } : {}),
  });
} else if (kind === "topics") {
  await writeTopics(db, { tally, ...(trial ? { trial } : {}) });
} else if (kind === "descriptions") {
  await writeDescriptions(db, { tally, ...(trial ? { trial } : {}) });
} else if (kind === "contents") {
  await writeContents(db, { tally, ...(trial ? { trial } : {}) });
} else if (kind === "entries") {
  // `--rewrite` writes every topic's entry again, as the writer's prompt now asks, replacing the
  // writer's own and never an editor's.
  await writeEntries(db, {
    tally,
    rewrite: rest.includes("--rewrite"),
    ...(trial ? { trial } : {}),
  });
} else if (kind === "passages") {
  await writePassages(db, { tally, ...(trial ? { trial } : {}) });
} else if (kind === "today") {
  // `--plan` prints the schedule and asks nothing; `--from=2026-12-01 --days=30` names the range.
  const from = rest.find((a) => a.startsWith("--from="))?.slice("--from=".length);
  const daysNamed = rest.find((a) => a.startsWith("--days="))?.slice("--days=".length);
  const days = daysNamed === undefined ? 30 : Number(daysNamed);
  if (
    (from !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(from)) ||
    !Number.isInteger(days) ||
    days < 1
  ) {
    console.error(`--from is a date (YYYY-MM-DD) and --days a whole number above zero\n${USAGE}`);
    Deno.exit(2);
  }
  await writeToday(db, {
    tally,
    draft: drafted,
    plan: rest.includes("--plan"),
    sql: rest.includes("--sql"),
    days,
    ...(from ? { from } : {}),
    ...(trial ? { trial } : {}),
  });
} else if (kind === "eval") {
  const value = (name: string) =>
    rest.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const count = (name: string, unless: number) =>
    value(name) === undefined ? unless : Number(value(name));
  const split = value("split") ?? "all";
  const reps = count("reps", 3);
  const deepReps = count("deep-reps", 2);
  const label = value("label") ?? "baseline";
  const against = value("against");
  const sheet = rest.includes("--sheet") ? 20 : count("sheet", 0);
  const aLabel = /^[a-z0-9][a-z0-9-]*$/;
  if (
    !["open", "held", "all"].includes(split) ||
    !Number.isInteger(reps) ||
    !Number.isInteger(deepReps) ||
    !Number.isInteger(sheet) ||
    reps < 0 ||
    deepReps < 0 ||
    sheet < 0 ||
    !aLabel.test(label) ||
    (against !== undefined && !aLabel.test(against))
  ) {
    console.error(
      `--split is open, held or all, --reps, --deep-reps and --sheet whole numbers, and --label and --against lowercase words joined by hyphens\n${USAGE}`,
    );
    Deno.exit(2);
  }
  const judgeModel = value("judge");
  await writeEval(db, {
    tally,
    plan: rest.includes("--plan"),
    label,
    split: split as "open" | "held" | "all",
    reps,
    deepReps,
    judge: !rest.includes("--no-judge"),
    recheck: rest.includes("--recheck"),
    rejudge: rest.includes("--rejudge"),
    marks: rest.includes("--marks"),
    draft: drafted,
    ...(against ? { against } : {}),
    ...(sheet ? { sheet } : {}),
    ...(judgeModel ? { judgeModel } : {}),
    ...(value("ids") ? { ids: value("ids")?.split(",") } : {}),
    ...(value("tags") ? { tags: value("tags")?.split(",") } : {}),
    ...(trial ? { trial } : {}),
  });
} else if (kind === "compare")
  await writeComparison(db, { tally, pair, ...(trial ? { trial } : {}) });
else await writePositions(db, { tally, set, ...(trial ? { trial } : {}) });
