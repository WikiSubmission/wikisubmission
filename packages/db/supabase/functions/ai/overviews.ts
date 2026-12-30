// The overview above a search's results: the task that answers one, the rows written ahead that
// answer without a model (search_overviews), and how a model writes one. The live task and `pnpm
// db ai:write overviews` write through the same function, so a stored overview is the one a reader
// would get.

import { type AiAnswer, type AiSource, EVERYTHING, type Scope } from "../_shared/contract/index.ts";
import { warn } from "../_shared/log.ts";
import { returnOverview, returnServiceAllowance, takeOverview } from "./allowances.ts";
import { asOverviewQuery } from "./bounded.ts";
import { inert } from "./citations.ts";
import { AiError } from "./errors.ts";
import { publicDb } from "./library/db.ts";
import { scopeOf } from "./library/sections.ts";
import { misquotedIn } from "./quotes.ts";
import { sealOf } from "./seal.ts";
import type { Task } from "./tasks.ts";
import { answerFromLibrary, type Spent } from "./wikisubmission.ts";

const ASKS =
  /^(who|what|why|how|when|where|which|whom|whose|is|are|was|were|do|does|did|can|could|should|would|will|may|explain|tell|define|describe|compare)\b/i;

/**
 * What a topic is asked as, in a scope: where its answer is to come from. The sections the site
 * began with have their own wording; any other section is asked about by its name.
 */
const TOPIC: Record<string, (q: string) => string> = {
  everything: (q) => `What do the Quran and the library say about "${q}"?`,
  scripture: (q) => `What does the Quran say about "${q}"?`,
  books: (q) => `What do the books in the library say about "${q}"?`,
  archives: (q) => `What do the recordings and the Submitters Perspective say about "${q}"?`,
  community: (q) => `What does the Quran Talk blog say about "${q}"?`,
};
const topicIn = (q: string, scope: Scope) =>
  (
    TOPIC[scope.id] ??
    ((words: string) => `What does the Library's ${scope.label} say about "${words}"?`)
  )(q);

/** A question goes as asked; a topic is asked about, from the scope it was searched in. */
const asQuestion = (q: string, scope: Scope = scopeOf("scripture")) =>
  q.endsWith("?") || ASKS.test(q) ? q : topicIn(q, scope);

/** A scope's Library sections, as answerFromLibrary narrows to them; none for Everything. */
export const sectionsOf = (scope: Scope) => (scope.id === EVERYTHING ? undefined : [scope.id]);

/**
 * Whether an answer is worth putting above a reader's results: long enough to say something, not
 * a refusal or an "I could not find", and grounded in what it cites: a verse for the Quran, any
 * source elsewhere, since a search of the recordings has no verse to cite.
 */
const REFUSAL =
  /\b(i (do not|don't|cannot|can't|could not|couldn't) (know|find|answer|determine)|no (relevant|specific|direct) (information|verses?|mention)|not (explicitly )?(mentioned|addressed|covered|found|discussed)|unable to (find|answer|determine)|(the )?(context|sources?|documents?) (do|does|did) not)\b/i;
export function isUseful(answer: AiAnswer, scope?: Scope): boolean {
  // The topic writer runs without a search or a loaded list of Library sections.
  const scripture = !scope || scope.id === "scripture";
  return (
    answer.text.length >= 120 &&
    !REFUSAL.test(answer.text.slice(0, 400)) &&
    answer.sources.some((s) => !scripture || (s.kind === "verse" && !s.note))
  );
}

/**
 * The overview above a search's results: `GET ?task=overview&q=mercy&scope=archives`, what the
 * scope searched (`scope`, or the task's own `fallback` without it) says about the words, briefly, with what it drew on
 * cited. Every word search asks for one as its results load, so it spends the day's overviews,
 * apart from the chat's answers. It is marked useful or not, and a page shows a poor one as
 * nothing to add.
 */
export function overviewIn(fallback: string): Task<unknown> {
  return {
    parse: ({ params }) => {
      const q = asOverviewQuery(params.get("q"));
      if (!q) throw new AiError("input", "q is required");
      return { q, scope: scopeOf(params.get("scope") ?? fallback) };
    },
    ask: async (input, signal, { caller, address, spend, onUsage, onModelStart }) => {
      const { q, scope } = input as { q: string; scope: Scope };
      const kept = await storedOverview(q, scope, signal);
      if (kept) return await sealed(q, kept, scope.id);
      // The service's allowance first: if the day is spent there, the address keeps its own.
      // If the address's is spent, the service's goes back.
      await spend();
      try {
        await takeOverview(caller, address);
      } catch (e) {
        await returnServiceAllowance("overviews");
        throw e;
      }
      let asked = false;
      try {
        const written = await writeOverview(q, scope, signal, onUsage, true, () => {
          asked = true;
          onModelStart?.();
        });
        return await sealed(q, written, scope.id);
      } catch (e) {
        // Failed before any model was asked (the search, the day's spending): nothing was
        // written for either allowance, so both go back.
        if (!asked)
          await Promise.all([returnServiceAllowance("overviews"), returnOverview(caller, address)]);
        throw e;
      }
    },
    // Spent only when a model writes it: a stored overview costs nothing.
    day: null,
    spends: "overviews",
    // A useful overview, stored or just written, draws on the public works alone; a poor one is
    // asked again.
    keep: (answer) => (answer as AiAnswer).useful === true && !(answer as AiAnswer).truncated,
  } satisfies Task<{ q: string; scope: Scope }> as Task<unknown>;
}

/**
 * A useful overview with the service's seal on it and the words it was asked for, so a follow-up
 * can open on it (seal.ts).
 */
async function sealed(question: string, answer: AiAnswer, scope: string): Promise<AiAnswer> {
  if (!answer.useful) return answer;
  const seal = await sealOf(
    { question, text: answer.text, sources: answer.sources },
    { scope, kind: "overview" },
  );
  return { ...answer, seal };
}

/** The words of a search as an overview is stored under them: lowercased, single spaced. */
export const overviewKey = (q: string) => q.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * An overview written ahead for these words in this scope (search_overviews), or null. A failed
 * read is no answer rather than an error, so the overview is written as it was before the rows.
 */
async function storedOverview(
  q: string,
  scope: Scope,
  signal: AbortSignal,
): Promise<AiAnswer | null> {
  try {
    const { data, error } = await publicDb()
      .from("search_overviews")
      .select("text, sources")
      .eq("scope", scope.id)
      .eq("query", overviewKey(q))
      .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(STORED_MS)]))
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data?.text) return null;
    return { text: data.text, sources: (data.sources ?? []) as AiSource[], useful: true };
  } catch (error) {
    if (signal.aborted) throw error;
    warn("stored overview", error);
    return null;
  }
}
/** How long the stored overview may take to read before the model is asked instead. */
const STORED_MS = 2000;

/**
 * The overview for these words in this scope, as a model writes it: the words find passages by
 * their words, and the question built from them by its meaning. The live task and `pnpm db
 * ai:write overviews` both write through it, so a stored overview is the one a reader would get.
 * One that puts words in quotation marks its verse does not have is written again once, with the
 * verses before it, and is not useful if it still does.
 */
export async function writeOverview(
  q: string,
  scope: Scope,
  signal: AbortSignal,
  onUsage?: (spent: Spent) => void,
  budget = false,
  onModelStart?: () => void,
): Promise<AiAnswer> {
  const sections = sectionsOf(scope);
  const answer = await answerFromLibrary(asQuestion(q, scope), "overview", signal, [], {
    words: q,
    budget,
    ...(sections ? { sections } : {}),
    ...(onUsage ? { onUsage } : {}),
    ...(onModelStart ? { onModelStart } : {}),
    correct: async (text, within) => {
      const { wrong, verses } = await misquotedIn(text, within);
      return wrong.length ? correction(wrong, verses) : null;
    },
  });
  const useful =
    !answer.truncated &&
    isUseful(answer, scope) &&
    !(await misquotedIn(answer.text, signal)).wrong.length;
  return { ...answer, useful };
}

/** What Claude is told of a draft that misquotes: which words, and what the verses do say. */
const correction = (wrong: string[], verses: Map<string, string>) =>
  [
    "These words are in quotation marks beside a verse's key and are not that verse's words:",
    ...wrong.map((words) => `- "${inert(words)}"`),
    "",
    "The verses you cited, as the translation has them:",
    ...[...verses].map(([key, english]) => `${key} ${inert(english)}`),
    "",
    "Write the whole answer again with the same citations. Quote a verse only in its exact words, or say what it teaches in your own words with no quotation marks. Where the words are a work's and not the verse's, cite the work by its number right after them and not the verse. Reply with the answer alone.",
  ].join("\n");
