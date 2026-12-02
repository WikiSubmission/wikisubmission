// The database keeps allowances across deploys and replicas; the service alone spends them.

import type { AiAllowance, AiLimitReason } from "../_shared/contract/index.ts";
import { warn } from "../_shared/log.ts";
import { AiError } from "./errors.ts";
import { serviceDb } from "./library/db.ts";
import { priceOf } from "./models.ts";
import type { Allowance, Caller } from "./tasks.ts";

const DB_MS = 5000;
const TOMORROW = () => new Date((Math.floor(Date.now() / 86400000) + 1) * 86400000).toISOString();
const until = (at: string) => Math.max(1, Math.ceil((Date.parse(at) - Date.now()) / 1000));

/**
 * An account is its id. A guest's address is kept only as a hash keyed with its own secret, so
 * rotating the service role key does not reset every guest's count, and the hash says nothing
 * about that key.
 */
export async function chatSubject(caller: Caller, address: string): Promise<string> {
  if (!caller.anonymous) return `user:${caller.userId}`;
  const secret = Deno.env.get("AI_GUEST_SECRET");
  if (!secret) throw new AiError("config", "AI_GUEST_SECRET is required");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(address));
  return `guest:${Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * What the caller has left of the day's chat, as my_ai_allowance answers an account. A guest is
 * known only here, by their address, so this is how a guest reads their day.
 */
export async function chatAllowance(caller: Caller, address: string, signal: AbortSignal) {
  const { data, error } = await serviceDb()
    .rpc("ai_chat_allowance_of", {
      p_subject: await chatSubject(caller, address),
      p_user: caller.anonymous ? undefined : caller.userId,
    })
    .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(DB_MS)]));
  if (error) throw new AiError("upstream", `chat allowance: ${error.message}`);
  if (!data) throw new AiError("shape", "chat allowance was not returned");
  return data as unknown as AiAllowance;
}

/**
 * Admits a chat in one call: the reader's allowance and the answering lease, and one of the
 * service's answers for the day, or a refusal that takes neither. Answers how to let it go: a
 * refund (no model was asked) gives back the reader's message and the service's answer together.
 */
export async function reserveChat(caller: Caller, address: string, deep: boolean) {
  const subject = await chatSubject(caller, address);
  const request = crypto.randomUUID();
  const { data, error } = await serviceDb()
    .rpc("reserve_ai_chat", {
      p_subject: subject,
      p_user: caller.anonymous ? undefined : caller.userId,
      p_deep: deep,
      p_request: request,
    })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) throw new AiError("upstream", `chat allowance: ${error.message}`);
  const result = data as {
    allowed?: boolean;
    reason?: AiLimitReason;
    retryAfter?: number;
    resetsAt?: string;
  } | null;
  if (!result?.allowed) {
    if (!result?.reason) throw new AiError("shape", "chat allowance was not returned");
    throw new AiError(
      "limit",
      result.reason === "service_daily"
        ? "the service allowance is spent"
        : "chat allowance reached",
      result.retryAfter,
      result.reason,
      result.resetsAt,
    );
  }
  return async (refund: boolean) => {
    const { error } = await serviceDb()
      .rpc("finish_ai_chat", {
        p_subject: subject,
        p_request: request,
        p_refund: refund,
      })
      .abortSignal(AbortSignal.timeout(DB_MS));
    // A failed release stays locked only until the lease expires. Never hide an answer for it.
    if (error) warn("ai chat release", error.message);
  };
}

export async function takeServiceAllowance(allowance: Allowance) {
  const { data, error } = await serviceDb()
    .rpc("take_ai_service_allowance", {
      p_allowance: allowance,
    })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) throw new AiError("upstream", `service allowance: ${error.message}`);
  if (data !== true) {
    const reset = TOMORROW();
    throw new AiError(
      "limit",
      "the service allowance is spent",
      until(reset),
      "service_daily",
      reset,
    );
  }
}

/** Gives back one of today's service allowance, for a request refused before its model started. */
export async function returnServiceAllowance(allowance: Allowance) {
  const { error } = await serviceDb()
    .rpc("return_ai_service_allowance", { p_allowance: allowance })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) warn("ai service allowance return", error.message);
}

/**
 * One overview a model writes for this caller, within the day's allowance for an address (or an
 * account): every word search asks for one, so an address could otherwise spend the service's.
 */
export async function takeOverview(caller: Caller, address: string) {
  const { data, error } = await serviceDb()
    .rpc("take_ai_overview", { p_subject: await chatSubject(caller, address) })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) throw new AiError("upstream", `overview allowance: ${error.message}`);
  if (data !== true) {
    const reset = TOMORROW();
    throw new AiError(
      "limit",
      "the address's overviews are spent",
      until(reset),
      "overview_daily",
      reset,
    );
  }
}

/** Gives the caller back one of today's overviews, for one that failed before its model started. */
export async function returnOverview(caller: Caller, address: string) {
  const { error } = await serviceDb()
    .rpc("return_ai_overview", { p_subject: await chatSubject(caller, address) })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) warn("ai overview return", error.message);
}

/**
 * The daily spending ceilings: answers (chats, accounts and drawings) and overviews, apart so the
 * overviews every word search writes cannot spend what a chat needs.
 */
export type TokenPool = "answers" | "overviews";

/**
 * What a call cost, in millionths of a dollar at the model's list price: a price per million
 * tokens is a price per token in microdollars. A cache read costs a tenth of an input token, a
 * cache write one and a quarter times one.
 */
export function spendOf(model: string, usage: Record<string, number>): number {
  const [input, output] = priceOf(model);
  const n = (key: string) => Math.max(0, usage[key] ?? 0);
  return upTo(
    n("input_tokens") * input +
      n("cache_creation_input_tokens") * input * 1.25 +
      n("cache_read_input_tokens") * input * 0.1 +
      n("output_tokens") * output,
  );
}

/**
 * A fractional price summed, rounded up to a whole microdollar. Haiku's tenth of a microdollar a
 * token leaves a sum like 100.00000000000001, which is 100, not 101.
 */
const upTo = (microdollars: number) => Math.ceil(microdollars - 1e-6);

/** Room for what the provider adds to a request: its framing, the tools' preamble. */
const FRAMING_TOKENS = 1024;

/** What a request body may cost, by the same measure. */
export function spendReservation(body: Record<string, unknown>): number {
  // UTF-8 bytes bound token counts even for Arabic and other non-Latin text. Cache creation
  // can cost more than ordinary input; fallback requests reserve the highest configured price.
  const [input, output] = priceOf(body.fallbacks ? "fallback" : String(body.model));
  const bytes = new TextEncoder().encode(JSON.stringify(body)).byteLength;
  return upTo((bytes + FRAMING_TOKENS) * input * 1.25 + Number(body.max_tokens) * output);
}

/** Whether a reply said what it used, every count a number: else its cost is not known. */
export const knownUsage = (usage: Record<string, number>) =>
  Number.isFinite(usage.input_tokens) &&
  Number.isFinite(usage.output_tokens) &&
  Object.values(usage).every((v) => Number.isFinite(v));

/**
 * Holds `microdollars` against the day's ceiling for `pool`, or throws a `limit` when it would pass
 * it. Answers how to settle it: with what was spent, once, which frees the rest.
 */
export async function reserveSpend(microdollars: number, pool: TokenPool = "answers") {
  const id = crypto.randomUUID();
  const { data, error } = await serviceDb()
    .rpc("reserve_ai_spend", {
      p_id: id,
      p_microdollars: Math.max(1, microdollars),
      p_pool: pool,
    })
    .abortSignal(AbortSignal.timeout(DB_MS));
  if (error) throw new AiError("upstream", `spend allowance: ${error.message}`);
  if (data !== true) {
    const reset = TOMORROW();
    throw new AiError(
      "limit",
      "the service's spending allowance is spent",
      until(reset),
      "service_budget",
      reset,
    );
  }
  return async (spent: number) => {
    const { error } = await serviceDb()
      .rpc("settle_ai_spend", { p_id: id, p_microdollars: spent })
      .abortSignal(AbortSignal.timeout(DB_MS));
    if (error) warn("ai spend settlement", error.message);
  };
}
