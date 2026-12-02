// Keeping a conversation where a link or a history can find it, with no model asked: a guest's
// chat copied under a share link, each answer checked against the seal the chat task gave it, and
// a signed-in reader's follow-up saved the moment it opens on an overview.

import {
  type AiSource,
  type ChatSeed,
  type ChatTurn,
  EVERYTHING,
  MAX_ANSWER_CHARS,
  MAX_SHARE_BODY_BYTES,
  MAX_TURN_CHARS,
  type Scope,
} from "../_shared/contract/index.ts";
import { isUuid } from "../_shared/ids.ts";
import { openingOf, openSaved, seedOf } from "./conversations.ts";
import { AiError } from "./errors.ts";
import { serviceDb } from "./library/db.ts";
import { scopeOf } from "./library/sections.ts";
import { sealedQuestion } from "./seal.ts";
import type { Task } from "./tasks.ts";

/** A guest's chat to share: its scope, the work it is about, and its turns with their seals. */
function readShare(body: unknown): {
  scope: Scope;
  work?: string;
  turns: Array<{ role: "user" | "assistant"; text: string; sources: AiSource[]; seal?: string }>;
} {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const turns = (Array.isArray(b.turns) ? b.turns : [])
    .filter(
      (t): t is Record<string, unknown> =>
        !!t &&
        typeof t === "object" &&
        ((t as ChatTurn).role === "user" || (t as ChatTurn).role === "assistant") &&
        typeof (t as ChatTurn).text === "string" &&
        ((t as ChatTurn).text as string).trim() !== "",
    )
    .slice(0, 80)
    .map((t) => ({
      role: t.role as "user" | "assistant",
      // A question is cut as the chat task cut it. An answer is kept whole, for its seal was made
      // over all of it; one longer than a saved message keeps is refused below.
      text: t.role === "user" ? String(t.text).slice(0, MAX_TURN_CHARS) : String(t.text),
      sources: (Array.isArray(t.sources) ? t.sources : []) as AiSource[],
      ...(typeof t.seal === "string" ? { seal: t.seal } : {}),
    }));
  if (turns.length < 2 || turns[0]?.role !== "user" || !turns.some((t) => t.role === "assistant"))
    throw new AiError("input", "A shared chat holds a question and its answer.");
  if (turns.some((t) => t.text.length > MAX_ANSWER_CHARS))
    throw new AiError("input", "An answer here is longer than the service writes.");
  if (b.work !== undefined && !isUuid(b.work))
    throw new AiError("input", "Choose a valid Library work.");
  return {
    scope: scopeOf(typeof b.scope === "string" ? b.scope : EVERYTHING),
    ...(typeof b.work === "string" ? { work: b.work } : {}),
    turns,
  };
}

/**
 * A guest's chat kept under a link, as a member's Share this chat: `POST ?task=share` with the
 * conversation's turns, each answer carrying the seal the chat task gave it. The service checks
 * every seal against the answer and the question before it, so the words on the link are its
 * own and stand under what was asked, then keeps the copy with no owner
 * (`share_guest_conversation`) and answers with the link's id. A member shares through their
 * saved conversation instead. No model, nothing spent of the day; the address's own bound holds.
 */
export const share = {
  parse: ({ body }) => readShare(body),
  ask: async (input, _signal, { caller }) => {
    const { scope, work, turns } = input as ReturnType<typeof readShare>;
    if (!caller.anonymous) throw new AiError("input", "Share a saved chat from its own page.");
    // Every answer stands under the question the service sealed it with, so a question is
    // kept only as the service read it and none can be put above another's answer.
    const kept: typeof turns = [];
    for (const [i, t] of turns.entries()) {
      if (t.role === "user") {
        if (turns[i + 1]?.role !== "assistant")
          throw new AiError("input", "A shared chat holds each question with its answer.");
        continue;
      }
      const asked = turns[i - 1];
      const question =
        asked?.role === "user"
          ? await sealedQuestion(asked.text, t, t.seal, {
              scope: scope.id,
              work,
              turns: turns.slice(0, i - 1),
            })
          : null;
      if (!asked || question === null)
        throw new AiError("input", "An answer here is not one the service wrote.");
      kept.push({ ...asked, text: question }, t);
    }
    const { data, error } = await serviceDb().rpc("share_guest_conversation", {
      p_scope: scope.id,
      p_work: (work ?? null) as never,
      p_messages: kept.map((t) => ({ role: t.role, text: t.text, sources: t.sources })) as never,
    });
    if (error || !data) throw new AiError("upstream", error?.message ?? "the chat was not kept");
    return { share: String(data) };
  },
  body: MAX_SHARE_BODY_BYTES,
  day: null,
} satisfies Task<ReturnType<typeof readShare>> as Task<unknown>;

/**
 * A signed-in reader's follow-up saved the moment it opens: `POST ?task=open` with the
 * conversation's id, its scope (and work), and the overview it follows up (`seed`). The service
 * vouches for the overview as a first message's seed is vouched for, then keeps the conversation
 * opened on it (`ai_chat_open`), in the reader's history and shareable before anything is
 * asked. No model, nothing spent of the day; opening the same one again changes nothing.
 */
export const open = {
  parse: ({ body }) => {
    const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    if (!isUuid(b.conversation)) throw new AiError("input", "A conversation needs its id.");
    if (b.work !== undefined && !isUuid(b.work))
      throw new AiError("input", "Choose a valid Library work.");
    const seed = seedOf(b);
    if (!seed)
      throw new AiError("input", "An overview followed up has its question and its words.");
    return {
      conversation: b.conversation,
      scope: scopeOf(typeof b.scope === "string" ? b.scope : EVERYTHING),
      ...(typeof b.work === "string" ? { work: b.work } : {}),
      seed,
    };
  },
  ask: async (input, signal, { caller }) => {
    const { conversation, scope, work, seed } = input as {
      conversation: string;
      scope: Scope;
      work?: string;
      seed: ChatSeed;
    };
    if (caller.anonymous) throw new AiError("auth", "Sign in to keep a conversation.");
    const opening = await openingOf(seed, signal, scope.id, work);
    await openSaved(caller, conversation, opening, { scope: scope.id, work });
    return { conversation };
  },
  day: null,
} satisfies Task<unknown> as Task<unknown>;
