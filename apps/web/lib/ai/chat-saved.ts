"use client";

import { EVERYTHING } from "@ws/db/contract";
import { browserAuth } from "../auth/client";
import { postAi } from ".";
import { sharedChatHref } from "./chat-links";
import {
  accountRevision,
  busy,
  type ChatMessage,
  type Conversation,
  conversationId,
  current,
  finishedPairs,
  openSavedChat,
  resetConversation,
  SessionLost,
  sessionToken,
  set,
} from "./chat-session";

/* Saved conversations: the account's, read and removed as its own (ai_conversations). */

/** A saved conversation as History lists it. */
export interface SavedChat {
  id: string;
  title: string;
  updated: string;
  /** Shared under a link. */
  shared: boolean;
}

/** How many History shows at a time. */
export const HISTORY_PAGE = 30;

/**
 * The account's saved conversations, the latest first, a page at a time from `from`: the number
 * already listed, so a page read after a removal starts at the chat that moved up into its place.
 */
export async function listSavedChats(from = 0): Promise<SavedChat[]> {
  const { data, error } = await browserAuth()
    .from("ai_conversations")
    .select("id, title, updated_at, share_id")
    .order("updated_at", { ascending: false })
    .range(from, from + HISTORY_PAGE - 1);
  if (error) throw error;
  return data.map((c) => ({
    id: c.id,
    title: c.title,
    updated: c.updated_at,
    shared: Boolean(c.share_id),
  }));
}

/** Renames a saved conversation; its first question named it. */
export async function renameSavedChat(id: string, title: string): Promise<void> {
  const { error } = await browserAuth().rpc("rename_ai_conversation", {
    p_conversation: id,
    p_title: title,
  });
  if (error) throw error;
}

/** Removes a saved conversation, or every one when no id is given; the open one goes too. */
export async function removeSavedChats(id?: string): Promise<void> {
  const { error } = await browserAuth().rpc("remove_ai_conversations", {
    p_conversation: (id ?? null) as string,
  });
  if (error) throw error;
  if (!id || current().id === id) resetConversation();
}

/**
 * Removes every saved conversation last carried on since `since`, read from the account so those
 * past History's page go too; the open one goes too if it is among them.
 */
export async function removeSavedChatsSince(since: Date): Promise<void> {
  const { data, error } = await browserAuth()
    .from("ai_conversations")
    .select("id")
    .gte("updated_at", since.toISOString());
  if (error) throw error;
  for (const { id } of data) await removeSavedChats(id);
}

/** A chat's questions on one day, as History lists them: the latest, when, and how many. */
export interface ChatQuestions {
  id: string;
  conversation: string;
  latest: string;
  at: string;
  count: number;
}

/**
 * The account's latest questions to SubmissionAI, a chat's on one day (the reader's day) gathered
 * as one, the latest first. Questions alone: History holds what was asked, the chat the answers.
 */
export async function chatQuestions(limit = 500): Promise<ChatQuestions[]> {
  const { data, error } = await browserAuth()
    .from("ai_messages")
    .select("conversation_id, text, created_at")
    .eq("role", "user")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const gathered = new Map<string, ChatQuestions>();
  for (const row of data ?? []) {
    const day = new Date(row.created_at).toDateString();
    const id = `${row.conversation_id}-${day}`;
    const had = gathered.get(id);
    if (had) had.count += 1;
    else
      gathered.set(id, {
        id,
        conversation: row.conversation_id,
        latest: row.text,
        at: row.created_at,
        count: 1,
      });
  }
  return [...gathered.values()];
}

/** The link a saved chat is shared under, or null while it is not shared. */
export async function sharedLinkOf(id: string): Promise<string | null> {
  const { data, error } = await browserAuth()
    .from("ai_conversations")
    .select("share_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data?.share_id ? `${window.location.origin}${sharedChatHref(data.share_id)}` : null;
}

/**
 * Shares a saved chat as it stands now, under its link (made the first time, kept after), and
 * answers with the link. Anyone who has it reads the chat; an answer from staff-only material
 * never shows on it.
 */
export async function shareChat(id: string): Promise<string> {
  const { data, error } = await browserAuth().rpc("share_ai_conversation", { p_conversation: id });
  if (error || !data) throw error ?? new Error("not shared");
  return `${window.location.origin}${sharedChatHref(data)}`;
}

/**
 * What a guest's share carries: each question with the answer that finished it, as the service
 * keeps a saved chat's share. An answer stopped or failed is left out with its question, as it
 * was left out of the context after it. The share ends before the first finished answer with no
 * seal (one from before seals): the answers after it were sealed with it among their context.
 */
export function sharedTurns(c: Conversation): ChatMessage[] {
  const pairs = finishedPairs(c.messages);
  const out: ChatMessage[] = [];
  for (let i = 0; i + 1 < pairs.length; i += 2) {
    const [asked, answered] = [pairs[i], pairs[i + 1]];
    if (!asked || !answered?.seal) break;
    out.push(asked, answered);
  }
  return out;
}

/**
 * Whether this tab's guest conversation can be shared: a question answered and sealed by the
 * service, and nothing on its way.
 */
export function guestShareable(c: Conversation = current()): boolean {
  return !c.saved && !c.messages.some(busy) && sharedTurns(c).length >= 2;
}

/**
 * Shares this tab's guest conversation as it stands: the service checks its seal on every answer,
 * keeps the copy under a link, and the link is kept here with the conversation. Shared again
 * after more was said, a new link is made for the longer chat; the first keeps opening the first.
 */
export async function shareGuestChat(): Promise<string> {
  const c = current();
  const revision = accountRevision;
  if (!guestShareable(c)) throw new Error("This chat cannot be shared yet.");
  const { share } = await postAi<{ share: string }>("share", {
    scope: c.scope ?? EVERYTHING,
    ...(c.work ? { work: c.work } : {}),
    turns: sharedTurns(c).map((m) => ({
      role: m.role,
      text: m.text,
      sources: m.sources ?? [],
      ...(m.seal ? { seal: m.seal } : {}),
    })),
  });
  const link = `${window.location.origin}${sharedChatHref(share)}`;
  if (accountRevision === revision && current().id === c.id) set({ ...current(), shared: link });
  return link;
}

/** Takes a chat's link away: it opens nothing after. */
export async function unshareChat(id: string): Promise<void> {
  const { error } = await browserAuth().rpc("unshare_ai_conversation", { p_conversation: id });
  if (error) throw error;
}

/**
 * Saves the conversation held in this tab, begun before signing in, to the account: at the
 * reader's asking, never on its own. Only finished messages go, marked as brought over.
 */
export async function saveThisChat(): Promise<void> {
  const c = current();
  const revision = accountRevision;
  const messages = c.messages
    .filter((m) => !m.status && m.text)
    .map((m) => ({ role: m.role, text: m.text, sources: m.sources ?? [] }));
  if (!messages.length || c.saved) return;
  const token = await sessionToken();
  if (!token) throw new SessionLost();
  if (revision !== accountRevision || current().id !== c.id) return;
  const id = conversationId();
  const { error } = await browserAuth()
    .rpc("import_ai_conversation", {
      p_conversation: id,
      p_scope: c.scope ?? EVERYTHING,
      p_messages: messages as never,
    })
    .setHeader("Authorization", `Bearer ${token}`);
  if (error) throw error;
  if (revision === accountRevision && current().id === c.id) await openSavedChat(id);
}
