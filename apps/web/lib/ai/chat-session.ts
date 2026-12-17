"use client";

import {
  type AiErrorKind,
  type AiSource,
  type ChatSeed,
  type ChatTurn,
  EVERYTHING,
  type ScopeId,
} from "@ws/db/contract";
import { DEFAULT_TRANSLATION, type Translation } from "@ws/quran";
import { browserAuth } from "../auth/client";
import { readAll } from "../read-all";
import { provideNewChat } from "../reader/composer";
import { sessionStore } from "../storage";
import { AiRequestError, aiLimitMessage, chatTurns, postAi, streamAi } from ".";
import { fastNow } from "./chat-fast";
import { aboutSuraQuestion, aboutVerseQuestion } from "./verse-question";

/**
 * The chat, as the web app holds it. A guest's conversation lives in this tab only (session
 * storage), and each message goes to the function with the last turns before it. A signed-in
 * reader's is saved to their account: each message names the conversation and its request, and
 * the service keeps the question and its own answer and reads the context from the conversation
 * itself, so the browser never vouches for what the assistant said.
 * The tab still holds the one open, so it shows at once; History lists the rest. A conversation
 * that opens on an overview is saved from its first follow-up, which carries the overview for the
 * service to vouch for (`seed`).
 *
 * It is held outside the sheet that shows it, so an answer on its way keeps arriving while the
 * sheet is lowered, or another sheet rises over it, and is there when the chat is next opened.
 * One answer is written at a time: a new message, a retry or a new conversation stops the one on
 * its way, and the reader can stop it themselves.
 */

export interface ChatMessage extends ChatTurn {
  id: string;
  sources?: AiSource[];
  /** What the reader might ask next, written by the service once the answer was done. */
  followUps?: string[];
  /** The service's seal on a guest's answer, which lets the chat be shared as its own words. */
  seal?: string;
  /** The send a question and its answer belong to, in a saved conversation: a retry repeats it. */
  request?: string;
  /** An answer made from material the account can no longer read: kept in place, its words withheld. */
  withheld?: boolean;
  /**
   * An answer on its way (nothing yet, or being written), one that could not be had, or one the
   * reader stopped. An answer stopped with words already written keeps them, marked stopped, as
   * the service keeps it: never context for the next question, never on a share.
   */
  status?: "pending" | "writing" | "failed" | "stopped";
  failure?:
    | {
        message: string;
        /** Why the service refused, where it said: a declined question is not asked again. */
        kind?: AiErrorKind | undefined;
        reason?: import("@ws/db/contract").AiLimitReason | undefined;
        retryAt?: number | undefined;
      }
    | undefined;
}

export interface Conversation {
  id: string;
  messages: ChatMessage[];
  /** Kept in the reader's account rather than this tab alone. */
  saved?: boolean;
  /**
   * The overview it opens on, as given, its seal included, until a signed-in reader's first
   * follow-up has been answered: that send hands it to the service to open the saved conversation.
   */
  seed?: ChatSeed;
  /** What SubmissionAI draws on in it: everything unless the reader narrowed it. */
  scope?: ScopeId;
  work?: string | undefined;
  workTitle?: string | undefined;
  /**
   * The verse it was begun about (Ask on a verse), as a key: "79:18". It stands at the head of the
   * conversation, and its first question is sent naming it.
   */
  verse?: string | undefined;
  /**
   * The sura it was begun about (Ask in a sura's menu), by number, and its name for the line over
   * the conversation. Its first question is sent naming it.
   */
  sura?: number | undefined;
  suraTitle?: string | undefined;
  /** A guest's chat kept under a link, as it stood when shared: the link. */
  shared?: string;
}

const STORE = "ws.chat.session";
/**
 * A guest's conversation marked, as the reader leaves for sign-in from the chat, to come with them
 * to the account they sign in to: its id and when. Taken once, and only soon after.
 */
const CARRY = "ws.chat.carry";
const CARRY_MS = 15 * 60_000;

/** A conversation's and a message's id: a UUID, as a saved one is kept under. */
export const conversationId = () => crypto.randomUUID();
const isUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const fresh = (): Conversation => ({ id: conversationId(), messages: [] });

/** A verse's key as a conversation keeps the verse it is about. */
const VERSE_KEY = /^\d{1,3}:\d{1,3}$/;

/** A sura's number as a conversation keeps the sura it is about. */
const isSura = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 114;

export const busy = (m: ChatMessage) => m.status === "pending" || m.status === "writing";

/** Whether the conversation storage gave back was left in mid-answer (`messageOf`). */
let cutShort = false;

/** A message as storage gave it back, or null for anything that is not one. */
function messageOf(m: unknown): ChatMessage | null {
  if (!m || typeof m !== "object") return null;
  const v = m as Record<string, unknown>;
  if ((v.role !== "user" && v.role !== "assistant") || typeof v.text !== "string") return null;
  return {
    id: typeof v.id === "string" ? v.id : crypto.randomUUID(),
    role: v.role,
    text: v.text,
    ...(Array.isArray(v.sources) ? { sources: v.sources as AiSource[] } : {}),
    ...(typeof v.seal === "string" ? { seal: v.seal } : {}),
    // What to ask next stands again after a reload, as it stood.
    ...(Array.isArray(v.followUps) && v.followUps.every((q) => typeof q === "string")
      ? { followUps: v.followUps as string[] }
      : {}),
    ...(isUuid(v.request) ? { request: v.request } : {}),
    ...(v.withheld === true ? { withheld: true } : {}),
    ...(v.status === "failed" || v.status === "stopped" ? { status: v.status } : {}),
    // An answer that was on its way when the page was left will not arrive now.
    ...(v.status === "pending" || v.status === "writing"
      ? { text: "", status: "failed" as const }
      : {}),
  };
}

/** Notes a stored answer that was on its way, so a saved conversation is read again (`reread`). */
const wasBusy = (m: unknown) => {
  const status = (m as { status?: unknown } | null)?.status;
  return status === "pending" || status === "writing";
};

/** An overview kept as a conversation's opening, or null for anything that is not one. */
function seedOf(v: unknown): ChatSeed | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (typeof s.question !== "string" || typeof s.text !== "string" || !Array.isArray(s.sources))
    return null;
  return {
    question: s.question,
    text: s.text,
    sources: s.sources as AiSource[],
    ...(typeof s.seal === "string" ? { seal: s.seal } : {}),
  };
}

/**
 * Marks the guest's conversation in this tab to come with the reader to the account they are
 * leaving to sign in to. Nothing else carries a conversation across accounts: a tab left signed
 * out never hands its chat to whoever signs in next.
 */
export function carryOnSignIn() {
  const c = current();
  if (owner !== null || c.saved || !c.messages.length) return;
  sessionStore.writeJson(CARRY, { id: c.id, at: Date.now() });
}

/** Whether the guest's conversation `id` was marked to carry, just now; the mark goes either way. */
function takeCarry(id: string): boolean {
  const mark = sessionStore.readJson(CARRY, (v) => v as { id?: unknown; at?: unknown } | null);
  sessionStore.remove(CARRY);
  return (
    mark?.id === id &&
    typeof mark.at === "number" &&
    mark.at <= Date.now() &&
    Date.now() - mark.at < CARRY_MS
  );
}

/** The conversation this tab kept, read field by field rather than trusted whole. */
function load(): Conversation | null {
  return sessionStore.read(STORE, (raw) => {
    const c = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (!c || typeof c.id !== "string" || !Array.isArray(c.messages)) return null;
    // Another account's conversation is never read here. A guest's is, by the account they signed
    // in to, when this tab marked it on the way to sign in (`carryOnSignIn`).
    const carried = c.owner === null && typeof owner === "string" && c.saved !== true;
    if (c.owner !== owner && !(carried && takeCarry(c.id))) return null;
    cutShort = c.messages.some(wasBusy);
    return {
      id: c.id,
      messages: c.messages.map(messageOf).filter((m): m is ChatMessage => m !== null),
      ...(c.saved === true && isUuid(c.id) ? { saved: true } : {}),
      ...(seedOf(c.seed) ? { seed: seedOf(c.seed) as ChatSeed } : {}),
      ...(typeof c.scope === "string" ? { scope: c.scope } : {}),
      ...(typeof c.work === "string" ? { work: c.work } : {}),
      ...(typeof c.workTitle === "string" ? { workTitle: c.workTitle } : {}),
      ...(typeof c.verse === "string" && VERSE_KEY.test(c.verse) ? { verse: c.verse } : {}),
      ...(isSura(c.sura) ? { sura: c.sura } : {}),
      ...(isSura(c.sura) && typeof c.suraTitle === "string" ? { suraTitle: c.suraTitle } : {}),
    };
  });
}

function save(c: Conversation) {
  // Storage can be refused; the conversation still works for as long as the page is open.
  if (owner !== undefined) sessionStore.writeJson(STORE, { ...c, owner });
}

const serial = () => crypto.randomUUID();

/**
 * The reader's session token: a string when signed in, null when signed out, and `undefined`
 * when the session could not be read, which a saved conversation must not take for signed out.
 */
export async function sessionToken(): Promise<string | null | undefined> {
  try {
    const { data, error } = await browserAuth().auth.getSession();
    if (error) return undefined;
    return data.session?.access_token ?? null;
  } catch {
    return undefined;
  }
}

/** Said when a saved conversation's session cannot be vouched for: never answered as a guest. */
export const SIGN_IN_AGAIN = "Sign in again to carry on this conversation.";

/**
 * The questions with the answers that finished them, in order. A question whose answer failed or
 * was stopped goes with it, as the service reads a saved conversation's finished turns, so the
 * model never reads a question beside another's answer.
 */
export function finishedPairs(messages: ChatMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  messages.forEach((m, i) => {
    const next = messages[i + 1];
    if (m.role === "user" && next?.role === "assistant" && !next.status && next.text)
      out.push(m, next);
  });
  return out;
}

/**
 * The finished pairs before a point, as the context a question is asked in: as much of them as
 * the service reads, so a long conversation never outgrows what it accepts.
 */
const turnsBefore = (messages: ChatMessage[]) => chatTurns(finishedPairs(messages));

/*
 * The conversation in this tab. Read from storage the first time it is asked for on the client,
 * after hydration; the server sees an empty one. Written back on every change except the words
 * of an answer being written (it would be written out whole for every word, and an answer left
 * half written is not kept anyway; see `load`).
 */
export const EMPTY: Conversation = { id: "", messages: [] };
let conversation: Conversation | null = null;
const chatListeners = new Set<() => void>();

/*
 * The account the conversation belongs to and a count of its changes, read by the modules beside
 * this one as they stand at the moment of the read: only this module assigns them.
 */
export let owner: string | null | undefined;
let watchingOwner = false;
export let accountRevision = 0;

function watchOwner() {
  if (watchingOwner || typeof window === "undefined") return;
  watchingOwner = true;
  browserAuth().auth.onAuthStateChange((_event, session) => {
    const next = session?.user.id ?? null;
    if (next === owner) return;
    const initial = owner === undefined;
    // An answer on its way stops where it is, under the account that asked it, rather than wait
    // for an answer that will not come.
    stopAnswer();
    const guest =
      owner === null &&
      next !== null &&
      conversation &&
      !conversation.saved &&
      takeCarry(conversation.id)
        ? conversation
        : null;
    owner = next;
    accountRevision++;
    conversation = initial ? (load() ?? fresh()) : (guest ?? fresh());
    save(conversation);
    for (const listener of chatListeners) listener();
    // After this callback, which must not wait on the session itself.
    if (initial && cutShort && conversation.saved) {
      const left = conversation;
      setTimeout(() => void reread(left), 0);
    }
  });
}

/**
 * A saved conversation left in mid-answer, read again from the account: the service went on
 * writing, so the answer may be kept there. One not there yet keeps its failed place, to be asked
 * again; a read that fails leaves the conversation as storage gave it.
 */
async function reread(left: Conversation) {
  const still = () => conversation === left;
  const place = left.messages.at(-1);
  try {
    await openSavedChat(left.id, still);
  } catch {
    return;
  }
  const c = current();
  if (c === left || c.id !== left.id || c.messages.at(-1)?.role !== "user") return;
  if (place?.role === "assistant" && place.status === "failed")
    set({ ...c, messages: [...c.messages, place] });
}

/**
 * A saved send refused as already answered, read again from the account, where its answer is. A
 * refusal for anything else (the account's copy has no finished answer to it) leaves the chat as
 * it stood, the failure in its place; so does a read that fails.
 */
async function readAnswered(left: Conversation, request: string) {
  try {
    await openSavedChat(left.id, () => conversation === left);
  } catch {
    return;
  }
  const c = current();
  if (c === left || c.id !== left.id) return;
  const at = c.messages.findIndex((m) => m.role === "user" && m.request === request);
  const answered = at >= 0 ? c.messages[at + 1] : undefined;
  if (answered?.role !== "assistant" || answered.status || !(answered.text || answered.withheld))
    set(left);
}

export const current = (): Conversation => {
  watchOwner();
  if (!conversation) conversation = fresh();
  return conversation;
};

export function set(next: Conversation) {
  conversation = next;
  if (!next.messages.some((m) => m.status === "writing")) save(next);
  for (const l of chatListeners) l();
}

export const subscribeChat = (l: () => void) => {
  chatListeners.add(l);
  return () => chatListeners.delete(l);
};

/** The answer on its way, if one is, and the way to stop it. */
let inFlight: { id: string; controller: AbortController } | null = null;

const settle = (id: string, next: (m: ChatMessage) => ChatMessage) => {
  const c = current();
  if (!c.messages.some((m) => m.id === id)) return;
  set({ ...c, messages: c.messages.map((m) => (m.id === id ? next(m) : m)) });
};

/**
 * Stops the answer on its way, if one is; what it had written stands, marked stopped, as the
 * service keeps it.
 */
export function stopAnswer() {
  if (!inFlight) return;
  const { id, controller } = inFlight;
  inFlight = null;
  controller.abort();
  settle(id, (m) => ({
    id: m.id,
    role: m.role,
    text: m.text,
    status: "stopped",
    ...(m.request ? { request: m.request } : {}),
  }));
}

/** The translation the chat's reader reads, which their cards show and its marks are copied from. */
let translation: Translation = DEFAULT_TRANSLATION;

/** Says which translation the reader reads, as the view that draws the chat knows it. */
export function readChatIn(primary: Translation) {
  translation = primary;
}

/**
 * Asks for the answer to a message. A saved conversation names itself and the send's request, and
 * the service reads the turns before it from its own copy; a guest's sends its turns. A saved
 * conversation whose session cannot be read, or whose reader signed out, fails here rather than
 * being answered as a guest's.
 */
async function answer(question: string, pendingId: string, turns: unknown[], request?: string) {
  stopAnswer();
  const controller = new AbortController();
  inFlight = { id: pendingId, controller };
  const mine = () => inFlight?.id === pendingId;
  try {
    const token = await sessionToken();
    if (!mine()) return;
    const c = current();
    if (c.saved && !token) throw new SessionLost();
    const a = await streamAi(
      "chat",
      {
        message: question,
        ...(c.saved && request
          ? { conversation: c.id, request, ...(c.seed ? { seed: c.seed } : {}) }
          : { turns }),
        deep: !fastNow(),
        followUps: true,
        cards: true,
        translation,
        scope: c.scope ?? EVERYTHING,
        ...(c.work ? { work: c.work } : {}),
      },
      {
        // A guest, or a session that could not be read for a guest's conversation, asks as the site.
        token: token ?? null,
        signal: controller.signal,
        // The answer as it is written; the finished one replaces it.
        onText: (text) => {
          if (mine())
            settle(pendingId, (m) => ({ ...m, text, status: text ? "writing" : "pending" }));
        },
        // They come after the answer has settled, and belong to it alone.
        onFollowUps: (followUps) => settle(pendingId, (m) => ({ ...m, followUps })),
      },
    );
    if (!mine()) return;
    // The service has opened the saved conversation on its overview; later sends need not carry it.
    if (current().saved && current().seed) {
      const { seed: _seed, ...rest } = current();
      set(rest);
    }
    settle(pendingId, (m) => ({
      id: m.id,
      role: m.role,
      text: a.text,
      sources: a.sources,
      ...(m.request ? { request: m.request } : {}),
      ...(a.seal ? { seal: a.seal } : {}),
    }));
  } catch (error) {
    // Stopped: the message was settled as it was stopped.
    if (!mine()) return;
    const failure =
      error instanceof SessionLost
        ? { message: SIGN_IN_AGAIN }
        : error instanceof AiRequestError
          ? {
              message: aiLimitMessage(error),
              kind: error.kind,
              reason: error.reason,
              retryAt: error.retryAfter ? Date.now() + error.retryAfter * 1000 : undefined,
            }
          : undefined;
    settle(pendingId, (m) => ({ ...m, status: "failed", failure }));
    // A saved send the service refused as already answered (its first answer went on to be kept
    // after the connection dropped): the conversation is read again, with that answer in place.
    const c = current();
    if (c.saved && request && error instanceof AiRequestError && error.kind === "input") {
      inFlight = null;
      void readAnswered(c, request);
    }
  } finally {
    if (mine()) inFlight = null;
  }
}

/** A saved conversation's session could not be read: it is not answered as a guest's. */
export class SessionLost extends Error {}

/**
 * Whether a conversation beginning now is saved: when its reader is signed in. Read once, as its
 * first message is sent, or its first follow-up when it opens on an overview; a guest's
 * conversation stays a guest's until Save this chat.
 */
async function signedIn() {
  return Boolean(await sessionToken());
}

/**
 * Sends a message and asks for the answer, with the conversation so far as context. A chat about
 * one verse or one sura sends its first question naming it, where the question does not.
 */
export async function sendMessage(raw: string) {
  const typed = raw.trim();
  if (!typed) return;
  stopAnswer();
  const before = current();
  const first = !before.messages.length;
  const text =
    first && before.verse
      ? aboutVerseQuestion(before.verse, typed)
      : first && before.sura
        ? aboutSuraQuestion(before.sura, typed)
        : typed;
  const revision = accountRevision;
  const opening = before.seed ? 2 : 0;
  const signed = await signedIn();
  if (revision !== accountRevision || current().id !== before.id) return;
  if (before.messages.length === opening && !before.saved && signed)
    set({ ...before, id: isUuid(before.id) ? before.id : conversationId(), saved: true });
  const c = current();
  const pendingId = serial();
  const request = crypto.randomUUID();
  const turns = turnsBefore(c.messages);
  set({
    ...c,
    messages: [
      ...c.messages,
      { id: serial(), role: "user", text, request },
      { id: pendingId, role: "assistant", text: "", status: "pending", request },
    ],
  });
  void answer(text, pendingId, turns, request);
}

/** Asks again for an answer that failed or was stopped, with the question before it. */
export function retryAnswer(id: string) {
  const messages = current().messages;
  const at = messages.findIndex((m) => m.id === id);
  const question = messages[at - 1];
  if (at < 1 || question?.role !== "user") return;
  stopAnswer();
  const turns = turnsBefore(messages.slice(0, at - 1));
  // A saved send is asked again under its own request, so the service answers it in its place.
  const request = question.request;
  settle(id, (m) => ({
    id: m.id,
    role: m.role,
    text: "",
    status: "pending",
    ...(request ? { request } : {}),
  }));
  void answer(question.text, id, turns, request);
}

/**
 * A new conversation that opens on a question already answered: a search's overview, or a page's,
 * carried into the chat to be followed up, in the scope it was searched in. Nothing is asked. The
 * conversation that already opens on this answer is kept, with whatever followed it, so a page's
 * overview opened again comes back as it was left.
 */
export function seedConversation(
  question: string,
  answer: { text: string; sources: AiSource[]; seal?: string | undefined },
  scope: ScopeId,
) {
  const [asked, answered] = current().messages;
  if (asked?.text === question.trim() && answered?.text === answer.text) return;
  stopAnswer();
  const id = conversationId();
  const seed: ChatSeed = {
    question: question.trim(),
    text: answer.text,
    sources: answer.sources,
    ...(answer.seal ? { seal: answer.seal } : {}),
  };
  set({
    id,
    scope,
    seed,
    messages: [
      { id: serial(), role: "user", text: question.trim() },
      // Its seal kept on the answer too, so a guest can share the follow-up as it stands.
      {
        id: serial(),
        role: "assistant",
        text: answer.text,
        sources: answer.sources,
        ...(answer.seal ? { seal: answer.seal } : {}),
      },
    ],
  });
  void openSeeded(id, seed, scope);
}

/**
 * A signed-in reader's follow-up saved the moment it opens, as the app's is: in History and
 * shareable before anything is written. Where that fails, its first message carries the overview,
 * as before.
 */
async function openSeeded(id: string, seed: ChatSeed, scope: ScopeId) {
  const token = await sessionToken();
  if (!token || current().id !== id) return;
  try {
    await postAi("open", { conversation: id, scope, seed }, undefined, token);
  } catch {
    return;
  }
  const now = current();
  if (now.id !== id) return;
  const { seed: _seed, ...rest } = now;
  set({ ...rest, saved: true });
}

/** Narrows the conversation in this tab: what its next answers draw on. */
export function setChatScope(scope: ScopeId) {
  const c = current();
  if (c.work || (c.scope ?? EVERYTHING) !== scope) {
    const { work: _work, workTitle: _title, ...rest } = c;
    set({ ...rest, scope });
  }
}

export function beginWorkChat(work: string, title: string) {
  stopAnswer();
  set({ ...fresh(), work, workTitle: title });
}

/** A new conversation about one verse (Ask on a verse), by its key: nothing is asked yet. */
export function beginVerseChat(key: string) {
  stopAnswer();
  set({ ...fresh(), verse: key });
}

/** A new conversation about one sura (Ask in a sura's menu): nothing is asked yet. */
export function beginSuraChat(n: number, title: string) {
  stopAnswer();
  set({ ...fresh(), sura: n, suraTitle: title });
}

/**
 * A conversation begun about a work, a verse or a sura with nothing asked in it yet lets it go, once the
 * reader has left it (its sheet closed, the chat's own page opened): the chat had stayed "Ask
 * about" that work wherever it opened next. One with something asked keeps what it is about.
 */
export function releaseUnaskedSubject() {
  const c = current();
  if ((!c.work && !c.verse && !c.sura) || c.messages.length) return;
  const {
    work: _work,
    workTitle: _title,
    verse: _verse,
    sura: _sura,
    suraTitle: _suraTitle,
    ...rest
  } = c;
  set(rest);
}

/** A new conversation, with a new id. An answer on its way is let go. */
export function resetConversation() {
  stopAnswer();
  set(fresh());
}
/**
 * A chat asked for afresh (Ask, the composer, New chat): a new conversation, unless the one in
 * hand is still writing its answer, which it comes back to rather than stopping, as the app's
 * does. One with nothing said is already new.
 */
export function chatAnew() {
  if (inFlight || !current().messages.length) return;
  resetConversation();
}
// A link that asks for a new chat (`data-new-chat`) starts one through the link rule.
provideNewChat(chatAnew);

/**
 * Opens a saved conversation in the chat, as the account may read it now; `still` false once it
 * is read leaves the chat as it is.
 */
export async function openSavedChat(id: string, still: () => boolean = () => true): Promise<void> {
  watchOwner();
  // The chat already open, with an answer on its way: it is shown as it is, the answer still
  // arriving, rather than read again without it.
  const open = current();
  if (open.id === id && open.saved && open.messages.some(busy)) return;
  if (!(await sessionToken())) throw new SessionLost();
  const revision = accountRevision;
  const db = browserAuth();
  // The messages and their sends a page at a time, in order: one answer stops at the API's row
  // cap, which a long conversation outgrows. A read that fails is kept as its error, thrown below
  // once the answer still matters.
  const [{ data: convo, error: e1 }, read, sends] = await Promise.all([
    db.from("ai_conversations").select("id, scope, work").eq("id", id).maybeSingle(),
    readAll((from, to) =>
      db.rpc("ai_conversation_messages", { p_conversation: id }).order("seq").range(from, to),
    ).then(
      (rows) => ({ rows, error: null }),
      (error: unknown) => ({ rows: [], error }),
    ),
    // Each message's send, so an answer cut short is asked again under its own name and the
    // service puts the new answer in its place.
    readAll((from, to) =>
      db
        .from("ai_messages")
        .select("seq, request_id")
        .eq("conversation_id", id)
        .order("seq")
        .range(from, to),
    ).catch(() => []),
  ]);
  if (revision !== accountRevision || !still()) return;
  if (e1 || read.error || !convo) throw e1 ?? read.error ?? new Error("no such conversation");
  const sendOf = new Map(sends.map((s) => [s.seq, s.request_id]));
  stopAnswer();
  set({
    id: convo.id,
    saved: true,
    scope: convo.scope,
    ...(convo.work ? { work: convo.work } : {}),
    messages: read.rows.map((m) => ({
      id: m.id,
      role: m.role as ChatMessage["role"],
      text: m.text,
      sources: (m.sources ?? []) as AiSource[],
      ...(m.role === "user" && sendOf.has(m.seq) ? { request: sendOf.get(m.seq) as string } : {}),
      ...(m.withheld ? { withheld: true } : {}),
      ...(m.status === "failed" || m.status === "stopped" ? { status: m.status } : {}),
    })),
  });
}

/*
 * The scope a question brought from search was asked in, for the conversation it starts: a search
 * of the recordings asked of SubmissionAI is answered from the recordings. The chat takes it once,
 * as it opens (`takeHandedScope`), into a conversation with nothing asked yet.
 */
let handedScope: ScopeId | null = null;

export function handScopeToChat(scope: string) {
  // A scope is a section's slug; the service answers Everything for one the Library lacks.
  handedScope = typeof scope === "string" && scope ? scope : EVERYTHING;
}

/** The scope handed over from search, if one was and is not taken yet. */
export function takeHandedScope(): ScopeId | null {
  const scope = handedScope;
  handedScope = null;
  return scope;
}
