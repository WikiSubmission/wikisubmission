"use client";

import { EVERYTHING, type ScopeId } from "@ws/db/contract";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ANSWERING_PROMPT,
  askAbout,
  FOLLOW_UP_PROMPT,
  MESSAGE_PROMPT,
  suraSubject,
} from "../../content/assistant";
import {
  busy,
  type ChatMessage,
  current,
  EMPTY,
  owner,
  resetConversation,
  retryAnswer,
  sendMessage,
  setChatScope,
  stopAnswer,
  subscribeChat,
} from "./chat-session";

/** The conversation in this tab, and the ways to carry it on. Empty until hydrated. */
export function useChat() {
  const chat = useSyncExternalStore(subscribeChat, current, () => EMPTY);
  // The stored conversation is read on the client only, so the server's markup and the first
  // client render agree; `ready` says it has been.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const send = useCallback(sendMessage, []);
  const retry = useCallback(retryAnswer, []);
  const reset = useCallback(resetConversation, []);
  const stop = useCallback(stopAnswer, []);
  return { chat, ready: ready && owner !== undefined, send, retry, reset, stop };
}

export function useChatWorkTitle() {
  return useSyncExternalStore(
    subscribeChat,
    () => current().workTitle ?? "",
    () => "",
  );
}

/** The verse the conversation in this tab was begun about, as its key; empty for none. */
export function useChatVerse() {
  return useSyncExternalStore(
    subscribeChat,
    () => current().verse ?? "",
    () => "",
  );
}

/** The sura the conversation in this tab was begun about, and its name; null for none. */
export function useChatSura(): { n: number; title: string } | null {
  const n = useSyncExternalStore(
    subscribeChat,
    () => current().sura ?? 0,
    () => 0,
  );
  const title = useSyncExternalStore(
    subscribeChat,
    () => current().suraTitle ?? "",
    () => "",
  );
  return n ? { n, title } : null;
}

/**
 * What the conversation in this tab is about, for the composer's prompt: the work it was begun
 * from, the verse ("Ask about 79:18") or the sura ("Ask about Sura 78"); empty for everything.
 */
export function useChatSubject() {
  return useSyncExternalStore(
    subscribeChat,
    () => {
      const c = current();
      return c.workTitle || c.verse || (c.sura ? suraSubject(c.sura) : "");
    },
    () => "",
  );
}

/** What the conversation in this tab draws on, and a way to narrow it. Everything on the server. */
export function useChatScope(): [ScopeId, (scope: ScopeId) => void] {
  const scope = useSyncExternalStore(
    subscribeChat,
    () => current().scope ?? EVERYTHING,
    () => EVERYTHING,
  );
  return [scope, setChatScope];
}

/*
 * Where the chat stands, for the dock that composes for it: nothing said yet, an answer on its
 * way, or an answer given (or missed) that a next message follows up.
 */
export type ChatPhase = "empty" | "answering" | "answered";

/** The phase of a conversation, from its last message. */
function phaseOf(messages: ChatMessage[]): ChatPhase {
  const last = messages.at(-1);
  if (!last) return "empty";
  return busy(last) ? "answering" : "answered";
}

/**
 * The composer's prompt for where the chat stands: an opening (about the work or the verse the
 * chat was begun from, where it was), a wait, or a follow-up.
 */
export function chatPrompt(phase: ChatPhase, subject = "") {
  if (phase === "answering") return ANSWERING_PROMPT;
  if (phase === "answered") return FOLLOW_UP_PROMPT;
  return subject ? askAbout(subject) : MESSAGE_PROMPT;
}

/** Where the chat in this tab stands; empty during the server render. */
export function useChatPhase(): ChatPhase {
  return useSyncExternalStore(
    subscribeChat,
    () => phaseOf(current().messages),
    () => "empty",
  );
}

/** How the last answer ended, for a message held until it is in: still coming, given, or missed. */
function outcomeOf(messages: ChatMessage[]): "empty" | "answering" | "answered" | "missed" {
  const last = messages.at(-1);
  if (!last) return "empty";
  if (busy(last)) return "answering";
  return last.status === "failed" || last.status === "stopped" ? "missed" : "answered";
}

/**
 * Enter in the composer while an answer is on its way holds the message in the field (`hold`),
 * since sending it would stop the answer; it goes (`send`) once the answer is in. An answer that
 * fails, is stopped, or gives way to a new chat leaves it in the field unsent, as does the
 * composer going (`active` false) or `drop`, for the reader to send or change.
 */
export function useHeldMessage(
  active: boolean,
  send: () => void,
): { held: boolean; hold: () => void; drop: () => void } {
  const [held, setHeld] = useState(false);
  const outcome = useSyncExternalStore(
    subscribeChat,
    () => outcomeOf(current().messages),
    () => "empty" as const,
  );
  // The send of the render the answer ends in, so it takes what the field holds then.
  const sendNow = useRef(send);
  sendNow.current = send;
  useEffect(() => {
    if (!held) return;
    if (active && outcome === "answering") return;
    setHeld(false);
    if (active && outcome === "answered") sendNow.current();
  }, [held, active, outcome]);
  const hold = useCallback(() => setHeld(true), []);
  const drop = useCallback(() => setHeld(false), []);
  return { held, hold, drop };
}
