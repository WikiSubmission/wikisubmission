// Saved conversations, as the service keeps them.
// A signed-in reader's send names its conversation and its request; the service keeps the question,
// reads the context from the conversation's own finished turns rather than from the request, and
// keeps the answer it wrote. Only the service writes either, through ai_chat_begin and
// ai_chat_finish, which the service role alone may call.

import type { AiSource, ChatSeed, ChatTurn } from "../_shared/contract/index.ts";
import { MAX_TURN_CHARS, MAX_TURNS } from "../_shared/contract/index.ts";
import { isUuid } from "../_shared/ids.ts";
import { warn } from "../_shared/log.ts";
import { AiError } from "./errors.ts";
import { publicDb, serviceDb } from "./library/db.ts";
import { sealedQuestion } from "./seal.ts";
import type { Caller } from "./tasks.ts";

/** Where a send is kept: its conversation, and the request that makes a repeat one message. */
export interface Saved {
  conversation: string;
  request: string;
}

const DB_MS = 5000;

/** The conversation and request a send names, or none for a send that is not kept. */
export function savedOf(body: Record<string, unknown>): Saved | undefined {
  const { conversation, request } = body;
  if (conversation === undefined && request === undefined) return undefined;
  if (!isUuid(conversation) || !isUuid(request))
    throw new AiError("input", "A saved conversation needs its id and the request's.");
  return { conversation, request };
}

/** The longest overview a conversation opens on, as a message is kept. */
const SEED_CHARS = 20000;

/**
 * The overview a saved conversation's first message follows up (`seed`), or none. Only a saved
 * send carries one; its sources are kept only as far as their shape.
 */
export function seedOf(body: Record<string, unknown>): ChatSeed | undefined {
  const seed = body.seed;
  if (seed === undefined) return undefined;
  const s = (seed && typeof seed === "object" ? seed : {}) as Record<string, unknown>;
  const question = typeof s.question === "string" ? s.question.trim().slice(0, 1000) : "";
  const text = typeof s.text === "string" ? s.text : "";
  if (!question || !text.trim() || text.length > SEED_CHARS)
    throw new AiError("input", "An overview followed up has its question and its words.");
  const sources = (Array.isArray(s.sources) ? s.sources : []).filter(
    (x): x is AiSource =>
      !!x && typeof x === "object" && typeof (x as { kind?: unknown }).kind === "string",
  );
  return { question, text, sources, ...(typeof s.seal === "string" ? { seal: s.seal } : {}) };
}

/** An overview as a conversation opens on it, and whether the service vouches for its words. */
export interface Opening {
  question: string;
  text: string;
  sources: AiSource[];
  vouched: boolean;
}

/**
 * Whether the service vouches for the overview a conversation opens on: a search's carries the
 * seal the service gave it, and a page's is one of the stored accounts (quran_overviews), whose
 * own words and sources are then kept. One it cannot vouch for is kept as brought over from the
 * browser: never context, never shown on a share link.
 */
export async function openingOf(
  seed: ChatSeed,
  signal: AbortSignal,
  scope = "everything",
  work?: string,
): Promise<Opening> {
  const { question, text, sources, seal } = seed;
  // The question kept is the one the seal covers, so none other stands above the overview.
  const sealedAs = await sealedQuestion(question, { text, sources }, seal, {
    scope,
    work,
    kind: "overview",
  });
  if (sealedAs) return { question: sealedAs, text, sources, vouched: true };
  try {
    const { data, error } = await publicDb()
      .from("quran_overviews")
      .select("text, sources")
      .eq("text", text)
      .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(DB_MS)]))
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data)
      return {
        question,
        text: data.text,
        sources: (data.sources ?? []) as AiSource[],
        vouched: true,
      };
  } catch (error) {
    if (signal.aborted) throw error;
    warn("opening", error);
  }
  return { question, text, sources, vouched: false };
}

/** How long an answer still being written holds its conversation, at most, in seconds. */
const LEASE_SECONDS = 300;

/**
 * The database's refusals, as a reader's own input. An answer still being written (the first one,
 * when a dropped connection is asked again) is a wait with its time, as a busy reader's is; one
 * already answered is the reader's to read again, not to ask again.
 */
export function refused(message: string): AiError {
  if (message.includes("not your conversation"))
    return new AiError("auth", "That conversation is not yours.");
  if (message.includes("already being written")) {
    const left = Number(/(\d+) seconds? left/.exec(message)?.[1]);
    const wait = left > 0 ? Math.min(left, LEASE_SECONDS) : 5;
    return new AiError(
      "limit",
      "An answer is already being written in this conversation.",
      wait,
      "busy",
    );
  }
  if (message.includes("already answered"))
    return new AiError("input", "That message has its answer already.");
  return new AiError("upstream", `conversation: ${message}`);
}

/**
 * Keeps the question, holds the conversation for its answer, and returns the turns before it as
 * the context: the conversation's own, never the caller's, and never an answer brought over from
 * the browser. `staff` is whether the reader may read private material now; an answer made from it
 * is left out of the context otherwise. A new conversation opens on `opening`, when its first
 * message follows up an overview. `protectedContext` says a protected answer is among the turns,
 * so the answer written from them is protected too.
 */
export async function beginSaved(
  caller: Caller,
  saved: Saved,
  message: string,
  {
    scope,
    work,
    staff,
    opening,
  }: { scope: string; work?: string | undefined; staff: boolean; opening?: Opening | undefined },
): Promise<{ turns: ChatTurn[]; protectedContext: boolean }> {
  if (caller.anonymous) throw new AiError("auth", "Sign in to keep a conversation.");
  const { data, error } = await serviceDb()
    .rpc("ai_chat_begin", {
      p_user: caller.userId,
      p_conversation: saved.conversation,
      p_request: saved.request,
      p_text: message,
      p_scope: scope,
      // A work is optional; the function takes null for none.
      p_work: (work ?? null) as string,
      p_staff: staff,
      p_turns: MAX_TURNS,
      ...(opening ? { p_seed: opening as never } : {}),
    })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) throw refused(error.message);
  const begun = data as { turns?: ChatTurn[]; protected?: boolean } | null;
  return {
    turns: (begun?.turns ?? []).map((t) => ({
      role: t.role,
      text: t.text.slice(0, MAX_TURN_CHARS),
    })),
    protectedContext: begun?.protected === true,
  };
}

/**
 * Saves a follow-up the moment it is opened: the conversation, under the id its client made, opened
 * on the question and the overview, before anything is asked. In the reader's history and
 * shareable at once; the first message then carries no seed. Opening it again changes nothing.
 */
export async function openSaved(
  caller: Caller,
  conversation: string,
  opening: Opening,
  { scope, work }: { scope: string; work?: string | undefined },
): Promise<void> {
  if (caller.anonymous) throw new AiError("auth", "Sign in to keep a conversation.");
  const { error } = await serviceDb()
    .rpc("ai_chat_open", {
      p_user: caller.userId,
      p_conversation: conversation,
      p_scope: scope,
      p_work: (work ?? null) as string,
      p_seed: opening as never,
    })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) throw refused(error.message);
}

/**
 * Keeps the answer as the service wrote it: whole, stopped partway, or failed (with what was
 * written, if anything), and lets the conversation go. `protected` marks an answer made while the
 * reader could read private material.
 */
export async function finishSaved(
  caller: Caller,
  saved: Saved,
  answer: {
    text: string;
    sources: AiSource[];
    status: "done" | "stopped" | "failed";
    protected: boolean;
    model: string;
  },
): Promise<boolean> {
  if (caller.anonymous) return true;
  const { error } = await serviceDb()
    .rpc("ai_chat_finish", {
      p_user: caller.userId,
      p_conversation: saved.conversation,
      p_request: saved.request,
      p_text: answer.text,
      p_sources: answer.sources as never,
      p_status: answer.status,
      p_protected: answer.protected,
      p_model: answer.model,
    })
    .abortSignal(AbortSignal.timeout(DB_MS));
  // The reader has their answer either way; the conversation shows it as failed when next read.
  if (error) warn("conversation not kept", error.message);
  return !error;
}
