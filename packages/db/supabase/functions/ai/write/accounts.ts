// The account at the head of every figure's, theme's, sura's and document's page
// (quran_overviews), written ahead by the best model rather than on a first visit by the fast one.
// Each is written three times through the same path a first visit takes (answerFromLibrary: the
// library searched, Claude free to search again and read verses), thinking harder; a sura and a
// document are given in full beside the question. A draft that is cut short, credits the man or
// misquotes a verse is not counted. A judge reads the three and keeps one. Kept in
// .written/accounts: candidates.jsonl, chosen.jsonl, and accounts.sql from them.

import type { AiSource } from "../../_shared/contract/index.ts";
import type { Db } from "../../_shared/db.ts";
import { readSubjects } from "../../_shared/subjects.ts";
import { isUseful } from "../overviews.ts";
import { brokenLines, misquoted } from "../quotes.ts";
import { jsonLit, lit } from "../sql.ts";
import { asAccount, creditsAuthor, KINDS } from "../tasks.ts";
import { answerFromLibrary, type Mode } from "../wikisubmission.ts";
import {
  appendLine,
  ask,
  folder,
  holdPromptsFor,
  pool,
  readDocuments,
  readJson,
  readLines,
  readQuran,
  readVerses,
  Tally,
  WRITER,
  writeSql,
} from "./common.ts";

/**
 * A page a person corrected since it was last written keeps their words: the change log names
 * who changed a row, and a run's own writes carry no person. So a run that writes every page
 * again leaves an editor's page as it is, as the library's run leaves any page that exists.
 */
const UNLESS_EDITED = `where not exists (select 1 from public.content_changes c where c.table_name = 'quran_overviews' and c.row_key ->> 'kind' = quran_overviews.kind and c.row_key ->> 'name' = quran_overviews.name and c.actor is not null and c.changed_at > quran_overviews.generated_at)`;

type Kind = "figure" | "theme" | "topic" | "sura" | "document";
// A sura's account is shown by the app's older builds alone (the reader asks about a sura
// instead), so a run writes none unless asked for by kind.
const ALL_KINDS: readonly Kind[] = ["figure", "theme", "topic", "document"];

interface Target {
  kind: Kind;
  /** As the row is keyed: the figure or theme, the sura's number, the document's key. */
  name: string;
  /** How a person would name the page. */
  label: string;
  mode: Mode;
  question: string;
  words: string;
  material?: string;
}

interface Candidate {
  kind: Kind;
  name: string;
  text: string;
  sources: AiSource[];
  /** The model that wrote it; a draft kept from before the record named one has none. */
  model?: string;
  useful: boolean;
  /** The quotations that are not their verse's words, which alone make a draft not useful. */
  misquoted?: string[];
  /** The lines a reader would see broken, which make a draft not useful either. */
  broken?: string[];
}

interface Choice {
  kind: Kind;
  name: string;
  /** Which of the target's useful candidates, in the order written. */
  index: number;
  reason: string;
}

const QUOTES_VERSES: readonly Kind[] = ["figure", "theme", "topic"];
const CANDIDATES = 3;
/** How often a page is written again in one run when its draft is not useful. */
const TRIES = 3;
const WIDTH = 6;

/** A document's title as a reader says it: no reference after it ("One of the Great Miracles"). */
const bare = (title: string) =>
  title.replace(/\s*\[[^\]]*\]\s*$/, "").replace(/^Appendix \d+, /, "");

/** The Library's own topics, which the whole library is read for, by title. */
async function readTopics(db: Db): Promise<string[]> {
  const { data, error } = await db
    .from("library_topics")
    .select("title")
    .eq("kind", "topic")
    .order("title");
  if (error) throw new Error(`topics: ${error.message}`);
  return (data ?? []).map((t) => t.title);
}

async function targets(db: Db): Promise<Target[]> {
  const [quran, documents, subjects, topics] = await Promise.all([
    readQuran(db),
    readDocuments(db),
    readSubjects(db),
    readTopics(db),
  ]);
  return [
    ...topics.map((name) => ({
      kind: "topic" as const,
      name,
      label: name,
      mode: "topic" as const,
      question: KINDS.topic.question(name),
      words: name,
    })),
    ...subjects.map(({ kind, title: name }) => ({
      kind,
      name,
      label: name,
      mode: "topic" as const,
      question: KINDS[kind].question(name),
      words: name,
    })),
    ...quran.map((s) => ({
      kind: "sura" as const,
      name: String(s.number),
      label: `Sura ${s.number}, ${s.title}`,
      mode: "sura" as const,
      question: `What is sura ${s.number}, ${s.title}, about, and what does it teach?`,
      words: s.title,
      material: s.text,
    })),
    ...documents.map((d) => ({
      kind: "document" as const,
      name: d.key,
      label: d.title,
      mode: "document" as const,
      question:
        d.number === 0
          ? "What does Dr. Khalifa's introduction to his translation of the Quran set out?"
          : `What does Dr. Khalifa show in Appendix ${d.number}, ${bare(d.title)}?`,
      words: bare(d.title),
      material: `${d.title}\n\n${d.text}`,
    })),
  ];
}

async function write(
  target: Target,
  tally: Tally,
  verses: Map<string, string>,
): Promise<Candidate> {
  tally.hold();
  const written = await answerFromLibrary(
    target.question,
    target.mode,
    new AbortController().signal,
    [],
    {
      words: target.words,
      effort: "high",
      ...(target.material ? { material: target.material } : {}),
      onUsage: (spent) => tally.add(spent.model, { ...spent.usage }),
    },
  );
  const answer = { ...written, text: asAccount(written.text) };
  // The pages whose instructions promise a verse's own words; a summary of a document quotes
  // the document.
  const wrong = QUOTES_VERSES.includes(target.kind)
    ? misquoted(answer.text, (key) => verses.get(key))
    : [];
  const broken = QUOTES_VERSES.includes(target.kind)
    ? brokenLines(answer.text, (key) => verses.has(key))
    : [];
  return {
    kind: target.kind,
    name: target.name,
    text: answer.text,
    sources: answer.sources,
    model: WRITER,
    useful:
      !written.truncated &&
      isUseful(answer) &&
      !creditsAuthor(answer.text) &&
      !wrong.length &&
      !broken.length,
    ...(wrong.length ? { misquoted: wrong } : {}),
    ...(broken.length ? { broken } : {}),
  };
}

const JUDGE = `You are choosing which of several drafts becomes the account at the head of a page on WikiSubmission, a site for the Quran in Dr. Rashad Khalifa's authorized English translation and for his work. The account is read by everyone who opens the page and kept for good, so choose the one a careful editor would publish.

Judge each draft on, in this order:
1. Faithfulness: every claim about what the Quran says is true of the translation, every verse key cited supports the claim beside it, and what a work teaches matches what it says. A draft with a false claim or a wrong citation loses to a plainer one without.
2. Coverage: it says what matters most about the subject, in a sensible order, without padding.
3. Voice: plain American English, confident without hedges or disclaimers, no objections the reader did not ask about, no talk of searching or of sources given, points stated directly rather than through a person or a work, headings only where the instructions ask for them, no lists, no dashes, a length fitted to how much there is to say, never padded.
4. Clarity: it reads well and teaches something.

Answer with the number of the draft to keep and one sentence on why.`;

const JUDGE_SCHEMA = {
  type: "object",
  properties: { best: { type: "integer" }, reason: { type: "string" } },
  required: ["best", "reason"],
  additionalProperties: false,
};

async function judge(target: Target, drafts: Candidate[], tally: Tally): Promise<Choice> {
  if (drafts.length === 1)
    return { kind: target.kind, name: target.name, index: 0, reason: "the only useful draft" };
  const { text } = await ask(
    {
      model: WRITER,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high", format: { type: "json_schema", schema: JUDGE_SCHEMA } },
      system: JUDGE,
      messages: [
        {
          role: "user",
          content: [
            target.material
              ? `The ${target.kind} itself:\n<material>\n${target.material}\n</material>\n`
              : "",
            `The page: ${target.label}. The question each draft answers: ${target.question}`,
            ...drafts.map((d, i) => `<draft n="${i + 1}">\n${d.text}\n</draft>`),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
    },
    tally,
  );
  const { best, reason } = readJson<{ best: number; reason: string }>(text);
  const index = best >= 1 && best <= drafts.length ? best - 1 : 0;
  return { kind: target.kind, name: target.name, index, reason };
}

/**
 * With `trial` ("sura:2", "figure:Noah", "topic:Angels"), that page's account is written once and
 * printed, nothing kept. `kinds` narrows the run to some kinds of page; `drafts` is how many are
 * written for each before the judge keeps one (one keeps the only draft, unjudged); `fresh` keeps
 * its own record, so pages an earlier run chose are written again, in the instructions as they
 * stand now.
 */
export async function writeAccounts(
  db: Db,
  {
    trial,
    tally = new Tally(),
    kinds = ALL_KINDS,
    drafts: wanted = CANDIDATES,
    fresh = false,
    draft = false,
  }: {
    /** A trial alone: write under the draft in .written/eval/prompts-draft.json. */
    draft?: boolean;
    trial?: string;
    tally?: Tally;
    kinds?: readonly string[];
    drafts?: number;
    fresh?: boolean;
  } = {},
) {
  // The accounts' mode takes the chat's model; here it is the best one.
  Deno.env.set("AI_MODEL", WRITER);
  const dir = await folder(fresh ? "accounts-fresh" : "accounts");
  const [every, verses] = await Promise.all([targets(db), readVerses(db)]);
  const all = every.filter((t) => kinds.includes(t.kind));
  const keyOf = (t: { kind: string; name: string }) => `${t.kind}:${t.name}`;

  if (trial) {
    const target = all.find((t) => keyOf(t) === trial);
    if (!target)
      throw new Error(
        `no page ${trial}; try figure:Noah, theme:Mercy, topic:Angels, sura:2, document:appendix-1`,
      );
    if (draft)
      console.log(
        `Written under a draft of ${(await holdPromptsFor(true)).join(", ")}: not what production runs.`,
      );
    const c = await write(target, tally, verses);
    console.log(
      `${c.text}\n\nsources: ${c.sources.map((s) => s.label).join(", ")}\nuseful: ${c.useful}; spent ${tally}`,
    );
    for (const stretch of c.misquoted ?? []) console.log(`not its verse's words: "${stretch}"`);
    for (const line of c.broken ?? []) console.log(line);
    // Kept as it would be stored, so the page can be loaded into a local database and seen as
    // the site draws it. Never read by a run.
    await appendLine(new URL("trials.jsonl", dir), c);
    return;
  }

  const candidatesFile = new URL("candidates.jsonl", dir);
  const chosenFile = new URL("chosen.jsonl", dir);
  const written = await readLines<Candidate>(candidatesFile);
  const chosen = new Map((await readLines<Choice>(chosenFile)).map((c) => [keyOf(c), c]));
  console.log(`${all.length} pages; ${chosen.size} chosen already`);

  const failed = await pool(
    all.filter((t) => !chosen.has(keyOf(t))),
    WIDTH,
    async (target) => {
      const mine = written.filter((c) => keyOf(c) === keyOf(target));
      // Only useful drafts count: a page left with none is written again, a few times in this
      // run and by the next one after that, so a run of one draft a page never keeps a poor page.
      for (let round = 0; round < TRIES; round++) {
        const useful = mine.filter((c) => c.useful).length;
        // After the first round only a page with no useful draft at all is written again.
        const lacking = round ? Number(!useful) : Math.max(0, wanted - useful);
        if (!lacking) break;
        const fresh = await Promise.all(
          Array.from({ length: lacking }, () => write(target, tally, verses)),
        );
        for (const c of fresh) {
          mine.push(c);
          written.push(c);
          await appendLine(candidatesFile, c);
          if (c.misquoted?.length)
            console.log(`${target.label}: a draft misquotes "${c.misquoted[0]}"; written again`);
          else if (c.broken?.length)
            console.log(`${target.label}: a draft has ${c.broken[0]}; written again`);
        }
      }
      const drafts = mine.filter((c) => c.useful);
      if (!drafts.length) throw new Error("no useful draft");
      const choice = await judge(target, drafts, tally);
      chosen.set(keyOf(target), choice);
      await appendLine(chosenFile, choice);
      console.log(
        `${target.label}: draft ${choice.index + 1} of ${drafts.length}: ${choice.reason}; spent ${tally}`,
      );
    },
    (t) => t.label,
    tally,
  );

  const statements: string[] = [];
  for (const target of all) {
    const choice = chosen.get(keyOf(target));
    if (!choice) continue;
    const drafts = written.filter((c) => keyOf(c) === keyOf(target) && c.useful);
    const c = drafts[choice.index];
    if (!c) continue;
    statements.push(
      `insert into public.quran_overviews (kind, name, text, sources, model, generated_at) values (${lit(c.kind)}, ${lit(c.name)}, ${lit(c.text)}, ${jsonLit(c.sources)}, ${lit(c.model ?? WRITER)}, now())\non conflict (kind, name) do update set text = excluded.text, sources = excluded.sources, model = excluded.model, generated_at = excluded.generated_at\n${UNLESS_EDITED};`,
    );
  }
  const sql = new URL("accounts.sql", dir);
  await writeSql(sql, `${statements.length} page accounts, written by ${WRITER}.`, statements);
  console.log(
    `${statements.length} of ${all.length} pages have an account; ${sql.pathname}; spent this run ${tally}${failed.length ? `; failed: ${failed.join(", ")}` : ""}`,
  );
}
