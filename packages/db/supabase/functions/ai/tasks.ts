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
  type CanvaAuthorizeInput,
  type CanvaConnectInput,
  type ChatSeed,
  type ChatTurn,
  type ImageInput,
  type ImageResult,
  type LibraryResults,
  MAX_TURNS,
  type Scope,
  SEARCH_EACH,
  SEARCH_LIMIT,
  type SearchResults,
} from "../_shared/contract/index.ts";
import { env } from "../_shared/env.ts";
import { isUuid } from "../_shared/ids.ts";
import type { Database } from "../_shared/types.gen.ts";
import { chatAllowance } from "./allowances.ts";
import {
  generateImage,
  type RemoveInput,
  readImageInput,
  readRemoveInput,
  removeImage,
} from "./artwork.ts";
import { mayReadStaff } from "./auth.ts";
import { asMessage, bounded } from "./bounded.ts";
import { canvaAuthorizeUrl, connectCanva, readAuthorizeInput, readConnectInput } from "./canva.ts";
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
    | ImageResult
    | { removed: string }
    | { url: string }
    | { connected: true }
    | { work: string; parts: number }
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

/** What each kind of page asks of the model, and in which mode. */
export const KINDS = {
  figure: {
    mode: "figure",
    question: (name: string) => `Who was ${name}, and what does the Quran tell of him?`,
  },
  theme: {
    mode: "theme",
    question: (name: string) => `What does the Quran teach about ${name.toLowerCase()}?`,
  },
  topic: {
    mode: "topic",
    question: (name: string) => `What is taught about ${name}?`,
  },
} as const;
type Kind = keyof typeof KINDS;

/**
 * A theme's or a figure's account (`quran_overviews`), written by the backend ahead of any visit:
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
  const { mode, question } = KINDS[kind];
  // The name is what the word half of the search looks for; the question would ask it to find
  // every word of the sentence built around the name.
  const written = await answerFromLibrary(question(name), mode, signal, [], {
    words: name,
    budget: true,
    ...(onUsage ? { onUsage } : {}),
  });
  const answer = { ...written, text: asAccount(written.text) };
  // An account the model did not finish is never kept, however good its first paragraphs.
  const useful = !written.truncated && isUseful(answer);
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
   * asks for the questions to offer next, sent on a stream after the answer (follow-ups.ts). A signed-in reader's
   * send names its saved conversation and request instead of turns (`conversation`, `request`):
   * the service keeps the question and the answer it wrote, and reads the context from the
   * conversation itself (conversations.ts). A guest's is kept nowhere here. Never cached.
   */
  chat: {
    parse: ({ body }) => readTurns(body),
    prepare: (input, { caller, signal }) => chatContext(input, caller, signal),
    ask: async (input, signal, { caller, onText, onUsage, onModelStart, prepared }) => {
      const { turns, message, deep, scope, work, saved, seed } = input as ReturnType<
        typeof readTurns
      >;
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
          : Promise.resolve();
      try {
        const answer = await answerFromLibrary(message, "chat", signal, context, {
          deep: deeper,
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
        // An answer from a protected context may restate it, so it is protected as well. It is
        // kept after the reader has it, not before.
        later(keep(shown, "done", Boolean(drewOnPrivate) || protectedContext));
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

  /**
   * One image for the dashboard's Graphics tool: `POST { prompt, topic }`, the kind of image (an
   * graphics_prompts id) and its topic. Developers only. The run is kept and the picture stored in
   * the public artwork bucket as it is drawn, and answered as base64 too. Never cached. See
   * artwork.ts.
   */
  image: {
    parse: ({ body }) => readImageInput(body),
    ask: (input, signal, { caller }) => generateImage(input as ImageInput, signal, caller),
    role: "developer",
    day: "answers",
  } satisfies Task<ImageInput> as Task<unknown>,

  /**
   * Removes one graphic for the dashboard: `POST { id }`, the run whose picture and row to delete.
   * Developers only. See removeImage in artwork.ts.
   */
  "image-remove": {
    parse: ({ body }) => readRemoveInput(body),
    ask: (input) => removeImage(input as RemoveInput),
    role: "developer",
    day: null,
  } satisfies Task<RemoveInput> as Task<unknown>,

  /**
   * Where a developer's browser goes to let the Graphics tool draw as their Canva account:
   * `POST { redirect, challenge, state }`, answered `{ url }`. Developers only. See canva.ts.
   */
  "canva-authorize": {
    parse: ({ body }) => readAuthorizeInput(body),
    ask: (input) => Promise.resolve(canvaAuthorizeUrl(input as CanvaAuthorizeInput)),
    role: "developer",
    day: null,
  } satisfies Task<CanvaAuthorizeInput> as Task<unknown>,

  /**
   * Finishes that sign-in: `POST { redirect, code, verifier }`, the code Canva sent the browser
   * back with, kept as the one connection. Developers only.
   */
  "canva-connect": {
    parse: ({ body }) => readConnectInput(body),
    ask: (input, _signal, { caller }) => {
      if (caller.anonymous) throw new AiError("auth", "connecting Canva needs an account");
      return connectCanva(input as CanvaConnectInput, caller.userId);
    },
    role: "developer",
    day: null,
  } satisfies Task<CanvaConnectInput> as Task<unknown>,
};
