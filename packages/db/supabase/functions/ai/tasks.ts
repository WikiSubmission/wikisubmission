// What the AI function can be asked, one entry per use. A task reads its input from the request
// (the query string, or a JSON body for a conversation), bounds it, and says how to ask the model.
// A task may let the reader's browser keep a GET's answer a few minutes (`keep`); nothing else is
// cached. Adding a use is adding an entry here; the handler and the answers stay as they are.
// Answers are WikiSubmission's own: Claude writing from the AI library (wikisubmission.ts). The
// overview's task is in overviews.ts, and the two that keep a conversation without a model, `share`
// and `open`, are in sharing.ts.

import {
  type AiAllowance,
  type AiAnswer,
  type AiSource,
  type AnswerPart,
  type ChatSeed,
  type ChatTurn,
  type LibraryResults,
  MAX_TURNS,
  MAX_VERSE_CARDS,
  type Scope,
  SEARCH_EACH,
  SEARCH_LIMIT,
  type SearchResults,
  type StudioQuote,
  type StudioSuggestion,
  type VerseLanguage,
  verseLanguageOf,
} from "../_shared/contract/index.ts";
import { env } from "../_shared/env.ts";
import { isUuid } from "../_shared/ids.ts";
import type { Database } from "../_shared/types.gen.ts";
import { chatAllowance } from "./allowances.ts";
import { readTagRequest, suggestTags } from "./asset-tags.ts";
import { mayReadStaff } from "./auth.ts";
import { asMessage, bounded } from "./bounded.ts";
import {
  beginSaved,
  finishSaved,
  openingOf,
  type Saved,
  savedOf,
  seedOf,
} from "./conversations.ts";
import { AiError } from "./errors.ts";
import { followUpsFor } from "./follow-ups.ts";
import { publicDb, serviceDb } from "./library/db.ts";
import { type ExtractInput, extractResource, readExtractInput } from "./library/extract.ts";
import {
  type LibraryPassage,
  passageSource,
  searchForReaders,
  searchLibrary,
} from "./library/search.ts";
import { scopeOf } from "./library/sections.ts";
import { isUseful, overviewIn, sectionsOf } from "./overviews.ts";
import { sealOf } from "./seal.ts";
import { later } from "./serve.ts";
import { open, share } from "./sharing.ts";
import { answerFromLibrary, modelFor, type Spent } from "./wikisubmission.ts";

export interface TaskInput {
  params: URLSearchParams;
  /** A POST's JSON body, or null for a GET. */
  body: unknown;
}

/**
 * Who asked: the site with its anon key, or a reader signed in to an account, with the session
 * token that vouched for them, so a task can ask the database what their role allows.
 */
export type Caller =
  | { anonymous: true }
  | {
      anonymous: false;
      userId: string;
      token: string;
    };

export interface AskContext {
  caller: Caller;
  /** The address the caller is counted by (an IPv6 one by its /64). */
  address: string;
  /** Set when the caller watches the answer being written (`stream=1` on a task that streams). */
  onText?: (part: AnswerPart) => void;
  /**
   * Takes one of the day's answers, or throws a `limit` when they are spent. For a task whose
   * `day` is null that asks the model only sometimes, called just before it does.
   */
  spend: () => Promise<void>;
  onModelStart?: () => void;
  /** Told what a model's answer cost once it ends, for the request's log line. */
  onUsage?: (spent: Spent) => void;
  /** What the task's `prepare` read, begun alongside the admission. */
  prepared?: Promise<unknown>;
}

/** A role as the database names it; `has_role` ranks them. */
export type Role = Database["public"]["Enums"]["app_role"];

/**
 * The day's allowances, counted apart so one use cannot spend another's: what a model writes in a
 * chat or an account, the overviews every word search writes for itself, and searches, which cost
 * an embedding and no more.
 */
export type Allowance = "answers" | "overviews" | "searches";

export interface Task<I> {
  /** Reads and bounds the input, or throws an `input` error saying what is wrong. */
  parse(input: TaskInput): I;
  /** The lowest role that may ask, checked as the caller before any of the day is spent. */
  role?: Role;
  /** The largest body the task reads, in bytes, where it is not the service's own bound. */
  body?: number;
  /**
   * The allowance every ask spends, taken once the input is sound and the caller may ask. Null
   * for a task that costs no model, or that asks one only sometimes and spends then (`spend`).
   */
  day: Allowance | null;
  /** The allowance `spend` takes, for a task whose `day` is null: the day's answers without it. */
  spends?: Allowance;
  /**
   * What the task reads before it answers that needs nothing the admission gives (who the caller
   * is to the Library, a work asked about), begun alongside it and handed to `ask` as `prepared`.
   */
  prepare?(input: I, ctx: { caller: Caller; signal: AbortSignal }): Promise<unknown>;
  /** Asks the model for this input, or searches for it. */
  ask(
    input: I,
    signal: AbortSignal,
    ctx: AskContext,
  ): Promise<
    | AiAllowance
    | AiAnswer
    | LibraryResults
    | SearchResults
    | { work: string; parts: number }
    | { quote: StudioQuote }
    | { suggestions: StudioSuggestion[] }
    | { share: string }
    | { conversation: string }
  >;
  /** Whether a caller may watch the answer being written, as a stream of its parts. */
  streams?: boolean;
  /**
   * What a streamed answer offers to ask next, sent once it is done as a `followups` line. Never
   * throws; none is an empty list.
   */
  followUps?(input: I, answer: AiAnswer, signal: AbortSignal): Promise<string[]>;
  /**
   * Whether the reader's browser may keep this answer to a GET for a few minutes, so Back or the
   * same search again does not ask again. Only for an answer anyone asking the same would get,
   * drawn on nothing private; without it, nothing is kept.
   */
  keep?(answer: Awaited<ReturnType<Task<I>["ask"]>>): boolean;
}

const EXCERPT_CHARS = 420;

/** A passage shortened at a word, for a result list. */
const excerpt = (body: string) =>
  body.length <= EXCERPT_CHARS ? body : `${body.slice(0, EXCERPT_CHARS).replace(/\s+\S*$/, "")}...`;

const asResults = (found: LibraryPassage[]): LibraryResults => ({
  passages: found
    .filter((p) => p.public)
    .map((p) => ({
      id: p.id,
      source: passageSource(p),
      title: p.title,
      body: excerpt(p.body),
    })),
});

/** The sources a reader's search reaches beside the Quran, whose own search is on the page. */
const BESIDE_THE_QURAN = ["recordings", "newsletters", "appendices", "files", "books", "qurantalk"];

/** A paragraph about the writing rather than the figure: "Now I have enough material...". */
const WORKING =
  /^(now|okay|ok|alright|all right|great|good|perfect|let me|i have|i've|i now|i'll|i will|based on|with (this|that|these)|having (searched|read|gathered))\b/i;

/**
 * The account as a page shows it: its sections under their headings, but nothing before its
 * opening paragraph, neither a note about the research, which a model sometimes writes before it
 * begins, nor a title, which the page supplies.
 */
export function asAccount(text: string): string {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  while (blocks.length > 1) {
    const [first = "", ...lines] = (blocks[0] ?? "").split("\n");
    if (WORKING.test(first)) blocks.shift();
    else if (/^#{1,6}\s/.test(first)) {
      const rest = lines.join("\n").trim();
      if (rest) blocks[0] = rest;
      else blocks.shift();
    } else break;
  }
  return blocks.join("\n\n");
}

/**
 * Whether a sentence of an account hands its point to the man: "In Dr. Khalifa's words",
 * "Dr. Khalifa explains". A page states a thing and its footnote credits the work, so a draft
 * that does this is not kept and the page is written again, as one cut short is. A sentence he
 * is the subject of ("the messenger of 3:81 is Rashad Khalifa") is not this.
 */
const CREDITS_AUTHOR = [
  /\b(?:according to|in the words of)\s+(?:Dr\.?\s+)?(?:Rashad\s+)?Khalifa\b/iu,
  /\bKhalifa['’]s\s+(?:own\s+)?(?:words|view|explanation|teaching|reading|argument|account)\b/iu,
  /\bKhalifa\s+(?:says|said|wrote|writes|explains|explained|teaches|taught|argues|argued|shows|showed|notes|noted|states|stated|puts it|calls|called|points out|pointed out)\b/iu,
];
export const creditsAuthor = (text: string) => CREDITS_AUTHOR.some((p) => p.test(text));

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

/** The keys a citation names, a range verse by verse: "83:1-3, 7:85". */
function keysIn(cited: string): string[] {
  const keys: string[] = [];
  for (const [, sura, first, last] of cited.matchAll(/(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?/gu))
    for (let v = Number(first); v <= Number(last ?? first); v++) keys.push(`${sura}:${v}`);
  return keys;
}

/**
 * The quotations of an account that are not their verse's words. A page promises that what it
 * sets in quotation marks before a verse's key is that verse as the translation has it, so a
 * reader can check it; a draft that changes a word or leaves a sentence out unmarked breaks that
 * and is written again. Only a quotation its citation follows at once is read, and one a
 * footnote follows is left alone, since those words may be the work's. A stretch of under five
 * words proves too little either way. The words a card marks, on the line that shows its verse
 * (`(2:255) "the words"`), are held to the same: words the verse does not have mark nothing.
 */
export function misquoted(text: string, verseOf: (key: string) => string | undefined): string[] {
  const wrong: string[] = [];
  for (const paragraph of text.replace(/[“”]/gu, '"').split("\n")) {
    // An unpaired mark would pair every later one with the wrong partner.
    if ((paragraph.match(/"/gu)?.length ?? 0) % 2) continue;
    const card = /^\s*\(([\d:,;\s-]+)\)\.?\s*"(.+)"\.?\s*$/u.exec(paragraph);
    if (card) {
      const verses = keysIn(card[1] ?? "").map(verseOf);
      const marked = wordsOf(card[2] ?? "");
      if (verses.length && verses.every((v) => v !== undefined) && marked)
        if (!wordsOf(verses.join(" ")).includes(marked)) wrong.push((card[2] ?? "").trim());
      continue;
    }
    for (const quoted of paragraph.matchAll(/"([^"]*)"/gu)) {
      const after = paragraph.slice((quoted.index ?? 0) + quoted[0].length);
      const cited = /^[.,;]?\s*\(([\d:,\s-]+)\)(?!\s*[\u00b9\u00b2\u00b3\u2070-\u2079])/u.exec(
        after,
      );
      if (!cited) continue;
      const verses = keysIn(cited[1] ?? "").map(verseOf);
      if (!verses.length || verses.some((v) => v === undefined)) continue;
      const whole = wordsOf(verses.join(" "));
      for (const stretch of (quoted[1] ?? "").split(/\.\.\.|…|\[[^\]]*\]/u)) {
        const words = wordsOf(stretch);
        if (words.split(" ").length >= 5 && !whole.includes(words)) wrong.push(stretch.trim());
      }
    }
  }
  return wrong;
}

/** A line that is a citation and nothing else, or one with the words its card marks after it. */
const CARD_LINE = /^\(([\d:,;\s-]+)\)\.?(?:\s*"(.+)"\.?)?$/u;

/**
 * An account's paragraphs as the screens build them, each as its lines: a blank line, a heading
 * or a list item ends one.
 */
function paragraphsOf(text: string): string[][] {
  const paragraphs: string[][] = [];
  let lines: string[] = [];
  const close = () => {
    if (lines.length) paragraphs.push(lines);
    lines = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) close();
    else if (/^(?:#{1,6}|[-*•]|\d+[.)])\s/u.test(line)) {
      close();
      paragraphs.push([line]);
    } else lines.push(line);
  }
  close();
  return paragraphs;
}

/**
 * The lines of an account a reader would see broken, each with what is wrong. A quotation mark
 * left without its partner, which also hides the paragraph from `misquoted`. And a verse meant
 * as a card that no screen draws as one: a citation on a line of its own that shares its
 * paragraph, names a verse the translation lacks, runs backwards or asks for more than
 * `MAX_VERSE_CARDS`, each of which stays a key in parentheses on the page. A draft with either
 * is written again, as one that misquotes is.
 */
export function brokenLines(text: string, hasVerse: (key: string) => boolean): string[] {
  const broken: string[] = [];
  const shown = (line: string) => (line.length > 80 ? `${line.slice(0, 80)}...` : line);
  for (const lines of paragraphsOf(text.replace(/[“”]/gu, '"'))) {
    const paragraph = lines.join(" ");
    if ((paragraph.match(/"/gu)?.length ?? 0) % 2)
      broken.push(`a quotation mark without its partner: ${shown(paragraph)}`);
    for (const line of lines) {
      const cited = CARD_LINE.exec(line)?.[1];
      if (cited === undefined) continue;
      if (lines.length > 1) {
        broken.push(`a card that shares its paragraph: ${shown(line)}`);
        continue;
      }
      const keys = new Set<string>();
      let drawn = true;
      for (const [, sura, first, last = first] of cited.matchAll(
        /(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?/gu,
      )) {
        if (Number(last) < Number(first) || Number(last) - Number(first) >= MAX_VERSE_CARDS)
          drawn = false;
        else for (let v = Number(first); v <= Number(last); v++) keys.add(`${sura}:${v}`);
      }
      if (!drawn || !keys.size || keys.size > MAX_VERSE_CARDS || ![...keys].every(hasVerse))
        broken.push(`a card no screen draws: ${shown(line)}`);
    }
  }
  return broken;
}

/**
 * What a topic's page asks of the model, by the kind its row keeps. Every one is a topic and is
 * written one way; the kind only words the question, since a prophet's page asks who he was.
 */
export const KINDS = {
  figure: {
    question: (name: string) => `Who was ${name}, and what does the Quran tell of him?`,
  },
  theme: {
    question: (name: string) => `What does the Quran teach about ${name.toLowerCase()}?`,
  },
  topic: {
    question: (name: string) => `What is taught about ${name}?`,
  },
} as const;
type Kind = keyof typeof KINDS;

/**
 * A topic's account (`quran_overviews`), written by the backend ahead of any visit:
 * the library run asks for each that a theme or a figure still lacks (`library/accounts.ts`), and
 * the pages only read the rows. Written like a chat answer (the library searched by the subject's
 * own words, the model free to search again and read verses), cleaned (`asAccount`), and kept only
 * when useful and finished, so a poor one is asked again by the next run. Only a missing row is
 * filled: one written meanwhile, by an editor or another run, stands.
 */
export async function writeAccountAhead(
  kind: Kind,
  name: string,
  signal: AbortSignal,
  onUsage?: (spent: Spent) => void,
): Promise<AiAnswer> {
  const { question } = KINDS[kind];
  const mode = "topic" as const;
  // The name is what the word half of the search looks for; the question would ask it to find
  // every word of the sentence built around the name.
  const written = await answerFromLibrary(question(name), mode, signal, [], {
    words: name,
    budget: true,
    ...(onUsage ? { onUsage } : {}),
  });
  const answer = { ...written, text: asAccount(written.text) };
  // An account the model did not finish is never kept, however good its first paragraphs, nor
  // one that credits the man where the work is to be credited.
  const useful = !written.truncated && isUseful(answer) && !creditsAuthor(answer.text);
  if (useful) {
    const { error } = await serviceDb()
      .from("quran_overviews")
      .upsert(
        {
          kind,
          name,
          text: answer.text,
          sources: answer.sources,
          model: modelFor(mode, false),
          generated_at: new Date().toISOString(),
        },
        { onConflict: "kind,name", ignoreDuplicates: true },
      );
    if (error) throw new AiError("upstream", `account for ${kind} ${name}: ${error.message}`);
  }
  return { ...answer, useful };
}

/**
 * The new message, bounded, and the conversation it belongs to: a signed-in reader's names its
 * saved conversation and request (`conversation`, `request`), whose turns the service reads for
 * itself, and its first may carry the overview it follows up (`seed`); a guest's carries its turns,
 * kept in the guest's own tab and never here.
 */
function readTurns(body: unknown): {
  turns: ChatTurn[];
  message: string;
  deep: boolean;
  /** Asked for by a client that shows them; a build from before them is never kept waiting. */
  followUps: boolean;
  /** Said by a client that draws a verse cited on its own line as a card; others are not sent one. */
  cards: boolean;
  /** The translation the reader's cards show; the English where it is not said. */
  translation: VerseLanguage;
  scope: Scope;
  work?: string;
  saved?: Saved;
  seed?: ChatSeed;
} {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const message = asMessage(b.message);
  if (!message) throw new AiError("input", "message is required");
  const turns = (Array.isArray(b.turns) ? b.turns : [])
    .filter(
      (t): t is ChatTurn =>
        !!t &&
        typeof t === "object" &&
        ((t as ChatTurn).role === "user" || (t as ChatTurn).role === "assistant") &&
        typeof (t as ChatTurn).text === "string",
    )
    .slice(-MAX_TURNS);
  // Fast unless the reader asked for deep; everything unless the reader narrowed it.
  if (b.work !== undefined && !isUuid(b.work))
    throw new AiError("input", "Choose a valid Library work.");
  const saved = savedOf(b);
  const seed = saved ? seedOf(b) : undefined;
  return {
    // A saved conversation's context is its own, read by the service: turns sent are ignored.
    turns: saved ? [] : turns,
    message,
    deep: b.deep === true,
    followUps: b.followUps === true,
    cards: b.cards === true,
    translation: verseLanguageOf(b.translation),
    scope: scopeOf(b.scope),
    ...(isUuid(b.work) ? { work: b.work } : {}),
    ...(saved ? { saved } : {}),
    ...(seed ? { seed } : {}),
  };
}

/** Who the caller is to the Library, and the work a chat is narrowed to, as a chat reads them. */
interface ChatContext {
  staff: boolean;
  workChapter?: number;
  workTitle?: string;
}

/**
 * What a chat reads before it answers, none of it waiting on the admission: whether the reader may
 * draw on private material, and the work asked about, which must be published and allowed.
 */
async function chatContext(
  input: unknown,
  caller: Caller,
  signal: AbortSignal,
): Promise<ChatContext> {
  const { work } = input as ReturnType<typeof readTurns>;
  const reading = work
    ? (async () => {
        const token = caller.anonymous
          ? (env("SUPABASE_ANON_KEY", "optional") ?? "")
          : caller.token;
        const { data: w, error } = await publicDb()
          .from("library_works")
          .select("title,status,ai_allowed,domain_ref")
          .eq("id", work)
          .setHeader("authorization", `Bearer ${token}`)
          .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(5000)]))
          .maybeSingle();
        if (error || !w || w.status !== "published" || !w.ai_allowed)
          throw new AiError("input", "This work is unavailable for answers.");
        const ref = w.domain_ref as { chapter?: number } | null;
        return { workChapter: ref?.chapter, workTitle: w.title ?? undefined };
      })()
    : Promise.resolve({});
  const [staff, read] = await Promise.all([mayReadStaff(caller), reading]);
  return { staff, ...read };
}

export const TASKS: Record<string, Task<unknown>> = {
  "studio-tags": {
    role: "contributor",
    day: null,
    body: 100_000,
    parse: ({ body }) => readTagRequest(body),
    ask: (input, signal, ctx) =>
      suggestTags(input as ReturnType<typeof readTagRequest>, signal, ctx),
  },
  "library-extract": {
    parse: ({ body }) => readExtractInput(body),
    ask: (input, signal, { caller }) => extractResource(input as ExtractInput, caller, signal),
    role: "contributor",
    day: null,
  } satisfies Task<ExtractInput> as Task<unknown>,
  overview: overviewIn("everything"),

  /**
   * The reader's search: `GET ?task=search&q=mercy&scope=archives`, the library's public sources ranked
   * by relevance (meaning and words), each document once with its best places. Under Everything
   * the best few of each source; in a scope, up to `n` of its own (SEARCH_LIMIT at most). No model
   * writes anything; it spends one of the day's searches.
   */
  search: {
    parse: ({ params }) => {
      const q = bounded(params.get("q"), 200, 24);
      if (!q) throw new AiError("input", "q is required");
      const n = Math.trunc(Number(params.get("n")));
      return {
        q,
        scope: scopeOf(params.get("scope")),
        count: n > 0 ? Math.min(n, SEARCH_LIMIT) : SEARCH_LIMIT,
      };
    },
    ask: async (input, signal) => {
      const { q, scope, count } = input as { q: string; scope: Scope; count: number };
      const found = await searchForReaders(q, scope.id, { count, each: SEARCH_EACH, signal });
      return { query: q, scope: scope.id, ...found };
    },
    day: "searches",
    // Public sources alone. A ranking by words alone, the embeddings out of reach, is asked again.
    keep: (results) => (results as SearchResults).byMeaning,
  } satisfies Task<{ q: string; scope: Scope; count: number }> as Task<unknown>,

  /**
   * A conversation with SubmissionAI: `POST { message, turns, deep, scope }`, the turns being the
   * conversation so far, `scope` what the reader narrowed it to (Everything without it), and
   * `deep: true` asking for the deeper, slower model, which only a signed-in reader gets: it
   * costs the most, and an account is what makes a caller answerable for it. `followUps: true`
   * asks for the questions to offer next, sent on a stream after the answer (follow-ups.ts), and
   * `cards: true` says the client draws a verse cited on a line of its own as its card, which the
   * answer is then told it may use, `translation` naming the one its cards show. A signed-in
   * reader's send names its saved conversation and request instead of turns (`conversation`, `request`):
   * the service keeps the question and the answer it wrote, and reads the context from the
   * conversation itself (conversations.ts). A guest's is kept nowhere here. Never cached.
   */
  chat: {
    parse: ({ body }) => readTurns(body),
    prepare: (input, { caller, signal }) => chatContext(input, caller, signal),
    ask: async (input, signal, { caller, onText, onUsage, onModelStart, prepared }) => {
      const { turns, message, deep, cards, translation, scope, work, saved, seed } =
        input as ReturnType<typeof readTurns>;
      const { staff, workChapter, workTitle } = await ((prepared as Promise<ChatContext>) ??
        chatContext(input, caller, signal));
      const sections = sectionsOf(scope);
      const deeper = deep && !caller.anonymous;
      // A saved conversation: the question kept first, after the overview it follows up when it
      // opens on one, and the context read from its own turns, with whether a protected answer is
      // among them.
      const opening = saved && seed ? await openingOf(seed, signal, scope.id, work) : undefined;
      const { turns: context, protectedContext } = saved
        ? await beginSaved(caller, saved, message, { scope: scope.id, work, staff, opening })
        : { turns, protectedContext: false };
      // What has been written so far, kept if the answer stops or fails partway.
      let written = "";
      const watch = (part: AnswerPart) => {
        written = part.type === "reset" ? "" : written + part.text;
        onText?.(part);
      };
      // Protected when a private passage reached the model (withheld from anyone who cannot read
      // it, and never on a share link). An answer cut short before the service could tell is
      // protected whenever the reader could read private material.
      const keep = (
        answer: { text: string; sources: AiSource[] },
        status: "done" | "stopped" | "failed",
        drewOnPrivate = staff,
      ) =>
        saved
          ? finishSaved(caller, saved, {
              ...answer,
              status,
              protected: drewOnPrivate,
              model: modelFor("chat", deeper),
            })
          : Promise.resolve(true);
      try {
        const answer = await answerFromLibrary(message, "chat", signal, context, {
          deep: deeper,
          cards,
          translation,
          budget: true,
          onModelStart,
          ...(work
            ? { work, workChapter, scope: workTitle }
            : sections
              ? { sections, scope: scope.label }
              : {}),
          includePrivate: staff,
          // Watched as it is written for a stream, and for a saved send, to keep what was written.
          ...(onText || saved ? { onText: watch } : {}),
          ...(onUsage ? { onUsage } : {}),
        });
        // The mark is the service's own; the reader is sent the answer without it.
        const { drewOnPrivate, ...shown } = answer;
        // An answer from a protected context may restate it, so it is protected as well. A saved
        // answer is kept before it is said to be done, one quick call once its words are all out,
        // so a reader who reloads or asks again at once finds it there; one that could not be kept
        // says so (`unsaved`) rather than read as kept.
        const kept = await keep(shown, "done", Boolean(drewOnPrivate) || protectedContext).catch(
          () => false,
        );
        if (saved && !kept) return { ...shown, unsaved: true };
        // A guest's answer lives in their tab; its seal lets them share it later as the service's
        // own words (the share task). A protected answer is never sealed: it stays off any link.
        return saved || drewOnPrivate || protectedContext
          ? shown
          : {
              ...shown,
              seal: await sealOf(
                { question: message, text: shown.text, sources: shown.sources },
                { scope: scope.id, work, turns: context, kind: "chat" },
              ),
            };
      } catch (error) {
        later(keep({ text: written, sources: [] }, signal.aborted ? "stopped" : "failed"));
        throw error;
      }
    },
    day: "answers",
    streams: true,
    followUps: (input, answer, signal) =>
      input.followUps ? followUpsFor(input.message, answer.text, signal) : Promise.resolve([]),
  } satisfies Task<ReturnType<typeof readTurns>> as Task<unknown>,

  share,
  open,

  /**
   * What the caller has left of the day's chat: `GET ?task=allowance`, in my_ai_allowance's shape.
   * A guest's day is counted by their address, which only the service sees, so a guest reads it
   * here; an account may too. No model, nothing spent, never kept.
   */
  allowance: {
    parse: () => null,
    ask: (_input, signal, { caller, address }) => chatAllowance(caller, address, signal),
    day: null,
  } satisfies Task<null> as Task<unknown>,

  /**
   * The library searched for a reader's words, without a model writing anything: passages from
   * the recordings, the newsletters, the appendices and added files, nearest first. `sources`
   * narrows it (a comma-separated list of source ids).
   */
  library: {
    parse: ({ params }) => {
      const q = bounded(params.get("q"), 200, 24);
      if (!q) throw new AiError("input", "q is required");
      const asked = (params.get("sources") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return { q, sources: asked.length ? asked : BESIDE_THE_QURAN };
    },
    ask: async (input, signal) => {
      const { q, sources } = input as { q: string; sources: string[] };
      return asResults(await searchLibrary(q, { count: 6, sources, signal }));
    },
    day: "searches",
  } satisfies Task<{ q: string; sources: string[] }> as Task<unknown>,
};
