// The one client for Claude's Messages API that the service's live requests go through, and how
// each request's reservation against the day's spending is settled. One failure policy for every
// caller: a busy answer is asked once more, a request is bounded by its silences, a reply lost or
// broken partway keeps the bound it reserved because its cost is unknown, and a round the reader
// stopped settles at what it had used. The offline writer (write/common.ts) keeps its own client:
// it is held by --max-dollars, not by the day's ceilings. The key is ANTHROPIC_API_KEY.

import {
  knownUsage,
  reserveSpend,
  spendOf,
  spendReservation,
  type TokenPool,
} from "./allowances.ts";
import { AiError } from "./errors.ts";
import { later } from "./serve.ts";
import { quiet, ReplyBuilder, type StreamEvent, sseEvents } from "./stream.ts";

/**
 * How long a request may wait for Claude to begin, and once a reply streams, how long it may go
 * without a word: a long answer still arriving is never cut, a stalled one is.
 */
const REQUEST_MS = 60_000;

export type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: string; [key: string]: unknown };

export interface Reply {
  content: Block[];
  stop_reason: string | null;
  /** Set when the model declined: why, in the API's categories. */
  stop_details?: { category?: string | null; explanation?: string | null } | null;
  /** The tokens the request was billed for, as far as the reply said. */
  usage: Partial<Usage>;
}

/** The tokens a request to Claude is billed for, by kind. */
export interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

export const USAGE_KEYS = [
  "input_tokens",
  "output_tokens",
  "cache_read_input_tokens",
  "cache_creation_input_tokens",
] as const;

/** The counts a reply's `usage` holds; a missing or null one is left out. */
function counted(raw: unknown): Partial<Usage> {
  const out: Partial<Usage> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of USAGE_KEYS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === "number") out[k] = v;
  }
  return out;
}

/**
 * The usage a streamed event carries: the input's at the start, and the output's, counted so
 * far, in each message_delta, so the last word stands.
 */
const usageOf = (event: StreamEvent): Partial<Usage> =>
  event.type === "message_start"
    ? counted((event.message as { usage?: unknown } | undefined)?.usage)
    : event.type === "message_delta"
      ? counted(event.usage)
      : {};

const utf8 = new TextEncoder();
/** The bytes of answer, thinking or tool input one streamed event adds to its reply. */
function writtenIn(event: StreamEvent): number {
  if (event.type !== "content_block_delta") return 0;
  const delta = (event.delta ?? {}) as Record<string, unknown>;
  const piece = delta.text ?? delta.thinking ?? delta.partial_json;
  return typeof piece === "string" ? utf8.encode(piece).byteLength : 0;
}

const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/**
 * What a streamed round the reader stopped is counted as: the input the provider reported as it
 * began, and the output it had reported or, where no count had come yet, the text it had written,
 * taken at a token for every three bytes; never less than it reported and never more than the
 * round reserved. The thinking a model keeps to itself is not in the text, so a round stopped
 * while thinking counts a little under. With nothing reported at all, the request may have been
 * read whole and nothing written: its input's bound, without its output's.
 */
export function stoppedSpend(
  body: Record<string, unknown>,
  usage: Partial<Usage>,
  writtenBytes: number,
): number {
  const bound = spendReservation(body);
  if (typeof usage.input_tokens !== "number")
    return Math.min(bound, spendReservation({ ...body, max_tokens: 0 }));
  const output = Math.max(usage.output_tokens ?? 0, Math.ceil(writtenBytes / 3));
  return Math.min(bound, spendOf(String(body.model), { ...usage, output_tokens: output }));
}

/** Each model round reserves its own complete request before any paid work starts. */
export class Spending {
  private held: ((microdollars: number) => Promise<void>) | null = null;
  constructor(private readonly pool: TokenPool | null) {}

  async ready(body: Record<string, unknown>): Promise<void> {
    if (this.pool && !this.held) this.held = await reserveSpend(spendReservation(body), this.pool);
  }

  private finish(cost: number) {
    const held = this.held;
    this.held = null;
    if (held) later(held(cost));
  }

  replied(body: Record<string, unknown>, usage: Record<string, number>) {
    this.finish(knownUsage(usage) ? spendOf(String(body.model), usage) : spendReservation(body));
  }

  broke(body: Record<string, unknown>) {
    this.finish(spendReservation(body));
  }
  /** The reader gave a streamed round up partway (`stoppedSpend`). */
  stopped(body: Record<string, unknown>, usage: Partial<Usage>, writtenBytes: number) {
    this.finish(stoppedSpend(body, usage, writtenBytes));
  }
  settle() {
    this.finish(0);
  }
}

/** The wait before the one retry when Claude is busy, unless it asks for longer, up to the cap. */
const RETRY_MS = 1500;
const MAX_RETRY_MS = 20_000;

/** How long Claude asked to be left before a retry (its `retry-after` seconds), within reason. */
function retryWait(res: Response): number {
  const asked = Number(res.headers.get("retry-after"));
  return asked > 0 ? Math.min(asked * 1000, MAX_RETRY_MS) : RETRY_MS;
}

/** Waits, unless the answer is given up first. */
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    };
    const stop = () => {
      done();
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      done();
      resolve();
    }, ms);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop);
  });

/**
 * One request to Claude. With `stream`, the reply comes as events, each handed to `onEvent` as it
 * arrives, then gathered into the same reply as without it; a request that may run long streams,
 * so it is bounded by its silences rather than by its length.
 */
export async function claude(
  body: Record<string, unknown>,
  signal: AbortSignal,
  {
    stream = false,
    onEvent,
    spending,
    onModelStart,
    caller,
    idleMs = REQUEST_MS,
  }: {
    stream?: boolean;
    onEvent?: (event: StreamEvent) => void;
    /** The answer's reservation against the day's ceiling, or none. */
    spending?: Spending;
    /**
     * Told once Claude has taken the request: it answered, or the answer was lost after the
     * request went, so its work is unknown. Not when it answered busy twice over, or refused the
     * request, which did no work, so the reader's message is given back.
     */
    onModelStart?: () => void;
    /**
     * The reader's own signal, apart from the answer's clock: a round they stop is counted by
     * what it had used, where one lost to the provider or the clock keeps its whole bound.
     */
    caller?: AbortSignal;
    /**
     * The silence allowed, for a request that does not stream and so says nothing until it is
     * whole: a drawing takes minutes where an overview takes seconds.
     */
    idleMs?: number;
  } = {},
): Promise<Reply> {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new AiError("config", "ANTHROPIC_API_KEY is not set");
  // Each attempt gets its own clock, so a retry after a busy answer is not already half spent.
  let idle = quiet(idleMs);
  // Each round must hold its budget before sending. A busy response retries under the same
  // reservation; a lost response retains the bound because its cost is unknown.
  let sent = false;
  const post = async () => {
    await spending?.ready(body);
    signal.throwIfAborted();
    sent = true;
    return await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        ...(body.fallbacks ? { "anthropic-beta": FALLBACK_BETA } : {}),
        "content-type": "application/json",
      },
      body: JSON.stringify({ ...body, ...(stream ? { stream: true } : {}) }),
      signal: AbortSignal.any([signal, idle.signal]),
    });
  };
  try {
    let res: Response;
    try {
      res = await post();
      if (res.status === 429 || res.status === 529 || res.status >= 500) {
        const wait = retryWait(res);
        await res.body?.cancel();
        // A busy answer did no work: until the next attempt goes, nothing is owed.
        sent = false;
        idle.stop();
        await pause(wait, signal);
        idle = quiet(idleMs);
        res = await post();
      }
    } catch (error) {
      if (error instanceof AiError) throw error;
      // Given up before the request went (while it reserved, or waiting to ask again): nothing
      // was asked. A streamed round the reader stopped before its first word may have been read.
      // Any other lost response cannot prove that the provider did no work.
      if (sent) onModelStart?.();
      if (!sent) spending?.settle();
      else if (stream && caller?.aborted) spending?.stopped(body, {}, 0);
      else spending?.broke(body);
      throw new AiError("upstream", `Claude did not answer: ${String(error)}`);
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new AiError("upstream", `Claude answered ${res.status}: ${detail}`);
    }
    onModelStart?.();
    // A reply that came whole rather than as events is read as JSON.
    if (res.body && res.headers.get("content-type")?.startsWith("text/event-stream")) {
      const built = new ReplyBuilder();
      let usage: Partial<Usage> = {};
      let stopped = false;
      let written = 0;
      // The reader's Stop counts what the round had used; anything else that cuts it counts all.
      const cut = () =>
        caller?.aborted ? spending?.stopped(body, usage, written) : spending?.broke(body);
      try {
        for await (const event of sseEvents(res.body)) {
          idle.touch();
          built.add(event);
          usage = { ...usage, ...usageOf(event) };
          written += writtenIn(event);
          if (event.type === "message_stop") stopped = true;
          onEvent?.(event);
        }
      } catch (error) {
        cut();
        if (error instanceof AiError) throw error;
        throw new AiError("upstream", `Claude's stream broke: ${String(error)}`);
      }
      // A body that closed before message_stop is a reply cut off, not a finished one: its text is
      // partial and its usage only what message_start said. It counts all it could have cost, as
      // any reply that broke partway does, unless the reader stopped it.
      if (!stopped) {
        cut();
        throw new AiError("upstream", "Claude's stream ended before message_stop");
      }
      spending?.replied(body, usage as Record<string, number>);
      return {
        content: built.content,
        stop_reason: built.stopReason,
        stop_details: built.stopDetails,
        usage,
      };
    }
    const reply = (await res.json().catch((error) => {
      // A reply that broke while it was read counts all it could have cost.
      spending?.broke(body);
      throw error;
    })) as Partial<Reply> & { usage?: unknown };
    spending?.replied(body, counted(reply.usage) as Record<string, number>);
    return {
      content: reply.content ?? [],
      stop_reason: reply.stop_reason ?? null,
      stop_details: reply.stop_details ?? null,
      usage: counted(reply.usage),
    };
  } finally {
    idle.stop();
  }
}
