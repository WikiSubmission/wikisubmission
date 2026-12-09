import {
  type AiAnswer,
  type AiErrorKind,
  type AiLimitReason,
  type AiSource,
  type CanvaAuthorizeInput,
  type CanvaConnectInput,
  type ChatTurn,
  DEFAULT_IMAGE_ENGINE,
  IMAGE_ENGINES,
  type ImageEngine,
  type ImageInput,
  type ImageResult,
  MAX_TURN_CHARS,
  MAX_TURNS,
  type ScopeId,
  type SearchResults,
} from "@ws/db/contract";
import { DECLINED } from "../../content/assistant.ts";
import { supabaseEnv } from "../auth/env.ts";
import { timeOfDay } from "../format.ts";

export class AiRequestError extends Error {
  readonly reason: AiLimitReason | undefined;
  readonly retryAfter: number | undefined;
  readonly resetsAt: string | undefined;
  /** The kind of refusal the service gave, where it said: a declined question, a bad input. */
  readonly kind: AiErrorKind | undefined;
  constructor(reason?: AiLimitReason, retryAfter?: number, resetsAt?: string, kind?: AiErrorKind) {
    super("The AI request could not be completed.");
    this.reason = reason;
    this.retryAfter = retryAfter;
    this.resetsAt = resetsAt;
    this.kind = kind;
  }
}

/** Limit details are safe to show; upstream errors remain private. */
export function aiLimitMessage(error: AiRequestError): string {
  const reset = error.resetsAt
    ? timeOfDay(new Date(error.resetsAt), { month: "short", day: "numeric" })
    : "midnight UTC";
  switch (error.reason) {
    // The chat follows this with Sign in, since a member's allowance is larger.
    case "guest_daily":
      return `You've reached today's guest allowance. Sign in for more, or wait until it resets ${reset}.`;
    case "member_daily":
      return `You've used today's chat allowance. It resets ${reset}.`;
    case "deep_daily":
      return `You've used today's deeper answers. Turn Fast on to keep chatting, or wait until ${reset}.`;
    case "busy":
      return "An answer is already being written. Wait for it to finish before asking again.";
    case "burst":
      return `Please wait ${error.retryAfter ?? 30} seconds before asking again.`;
    case "overview_daily":
      return `This address has reached today's overviews. They reset ${reset}.`;
    case "service_daily":
    case "service_budget":
      return `SubmissionAI has reached today's service allowance. It resets ${reset}.`;
    default:
      // A declined question is declined again if asked again; a failure may clear.
      return error.kind === "declined" ? DECLINED : "SubmissionAI could not answer just now.";
  }
}

export type { AiAnswer, AiSource } from "@ws/db/contract";

/**
 * The site's one AI function, asked by task: its own service at NEXT_PUBLIC_AI_URL, in production
 * and locally (`pnpm db ai:serve`). Unset, the AI is off: `aiConfigured` is false and every call
 * throws. The stack's own copy at /functions/v1/ai is never asked in its place, since its edge
 * runtime cuts a streamed chat short. The anon key is public by design and is what the service
 * asks of a caller who is not signed in.
 */
const url = process.env.NEXT_PUBLIC_AI_URL ?? "";
const anonKey = () => supabaseEnv().key;

/** Whether the site has an AI service; a surface that asks it shows only when this is true. */
export const aiConfigured = url !== "";

/**
 * The AI service's origin, for the page to open a connection to before a search or the chat asks
 * it; empty without one. No ask carries cookies, so the connection is an anonymous one.
 */
export const aiOrigin = (() => {
  try {
    return url ? new URL(url).origin : "";
  } catch {
    return "";
  }
})();

/** The chat task's bounds, for a caller that sizes what it sends. */
export { MAX_TURN_CHARS as CHAT_TURN_CHARS, MAX_TURNS as CHAT_TURNS } from "@ws/db/contract";

/**
 * The turns of a conversation as the chat task reads them: the last few, each bounded. Sending
 * more only grows the body toward the service's cap, past which every later message in a long
 * chat would be refused.
 */
export const chatTurns = (turns: ReadonlyArray<ChatTurn>): ChatTurn[] =>
  turns.slice(-MAX_TURNS).map((t) => ({ role: t.role, text: t.text.slice(0, MAX_TURN_CHARS) }));

/**
 * Asks a task; throws when the function is missing, fails, or has no answer. The browser keeps
 * an answer for as long as the service's headers allow: a served overview, five minutes.
 */
export async function askAi(
  task: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<AiAnswer> {
  if (!url) throw new Error("the AI function is not configured");
  const anon = anonKey();
  const res = await fetch(`${url}?${new URLSearchParams({ task, ...params })}`, {
    headers: { authorization: `Bearer ${anon}`, apikey: anon },
    ...(signal ? { signal } : {}),
  });
  return read(res);
}

/**
 * Posts a JSON body to a task that answers with plain JSON, as a guest: the anon key names the
 * caller, and the function's own bounds on the address hold. The body's `ok` says it answered;
 * a refused input says why, in the reader's own terms.
 */
export async function postAi<T>(
  task: string,
  body: unknown,
  signal?: AbortSignal,
  /** The reader's session, for a task that keeps something of theirs; the anon key otherwise. */
  token?: string,
): Promise<T> {
  if (!url) throw new Error("The AI service is not configured.");
  const anon = anonKey();
  const res = await fetch(`${url}?${new URLSearchParams({ task })}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token ?? anon}`,
      apikey: anon,
    },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  }).catch(() => {
    throw new Error(`The AI service at ${new URL(url).host} did not answer.`);
  });
  const answer = (await res.json().catch(() => ({ ok: false }))) as T & {
    ok: boolean;
    error?: AiErrorKind;
    message?: string;
  };
  if (!res.ok || !answer.ok) {
    if (answer.error === "input" && answer.message) throw new Error(answer.message);
    throw new Error("The AI service did not answer. Try again.");
  }
  return answer;
}

/**
 * How long a streamed answer may go without a byte before it is given up. The service says it is
 * still working every few seconds while Claude thinks (`wait`), so silence this long is a
 * connection that stalled, not an answer still to come.
 */
const STREAM_IDLE_MS = 45_000;

/**
 * Posts to a task with a JSON body, for a conversation, and watches the answer being written.
 * Never cached. A signed-in reader's session token goes in place of the anon key, which is how
 * the function knows who is asking and lets them choose the deeper model. `onText` is given the
 * text so far each time more arrives (empty when what came turned out not to be the answer), and
 * the finished answer is returned, its text the one that stands. A function that answers with
 * plain JSON (an error before the answer began) is read as any other answer. `onFollowUps` is
 * given the questions the service writes once the answer is done, if it writes any; the answer
 * is returned without waiting for them, and the stream is read on for them in the background.
 */
export async function streamAi(
  task: string,
  body: unknown,
  {
    signal,
    token,
    onText,
    onFollowUps,
  }: {
    signal?: AbortSignal;
    token?: string | null;
    onText: (text: string) => void;
    onFollowUps?: (questions: string[]) => void;
  },
): Promise<AiAnswer> {
  if (!url) throw new Error("the AI function is not configured");
  const anon = anonKey();
  // The clock on the connection's silences, wound again by every byte that arrives.
  const stalled = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wind = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () => stalled.abort(new Error("the AI function went quiet")),
      STREAM_IDLE_MS,
    );
  };
  wind();
  try {
    const res = await fetch(`${url}?${new URLSearchParams({ task, stream: "1" })}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token || anon}`,
        apikey: anon,
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, stalled.signal]) : stalled.signal,
    });
    wind();
    if (!res.body || !res.headers.get("content-type")?.includes("ndjson")) return await read(res);
    return await readStream(res.body, onText, wind, onFollowUps);
  } finally {
    clearTimeout(timer);
  }
}

/** A streamed answer's lines, read as they come; `wind` is told of each piece that arrives. */
async function readStream(
  body: NonNullable<Response["body"]>,
  onText: (text: string) => void,
  wind: () => void,
  onFollowUps?: (questions: string[]) => void,
): Promise<AiAnswer> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    wind();
    if (value) buffer += value;
    for (let at = buffer.indexOf("\n"); at >= 0; at = buffer.indexOf("\n")) {
      const line = buffer.slice(0, at).trim();
      buffer = buffer.slice(at + 1);
      if (!line) continue;
      const part = JSON.parse(line) as {
        type: string;
        text?: string;
        error?: AiErrorKind;
        reason?: AiLimitReason;
        retryAfter?: number;
        resetsAt?: string;
      };
      if (part.type === "text") {
        text += part.text ?? "";
        onText(text);
      } else if (part.type === "reset") {
        text = "";
        onText("");
      } else if (part.type === "done") {
        const answer = answerOf(part);
        if (onFollowUps) void readFollowUps(reader, buffer, onFollowUps);
        else void reader.cancel().catch(() => {});
        return answer;
      } else if (part.type === "error") {
        throw new AiRequestError(part.reason, part.retryAfter, part.resetsAt, part.error);
      }
    }
    if (done) throw new Error("the AI function stopped before its answer");
  }
}

/**
 * The rest of a stream after its answer, read for the `followups` line. Losing it costs nothing:
 * the answer already stands, so a stream cut or aborted here offers no questions.
 */
async function readFollowUps(
  reader: ReadableStreamDefaultReader<string>,
  start: string,
  onFollowUps: (questions: string[]) => void,
): Promise<void> {
  let buffer = start;
  try {
    for (;;) {
      for (let at = buffer.indexOf("\n"); at >= 0; at = buffer.indexOf("\n")) {
        const line = buffer.slice(0, at).trim();
        buffer = buffer.slice(at + 1);
        if (!line) continue;
        const part = JSON.parse(line) as { type: string; questions?: unknown };
        if (part.type === "followups" && Array.isArray(part.questions)) {
          const questions = part.questions.filter((q): q is string => typeof q === "string");
          if (questions.length) onFollowUps(questions);
          return;
        }
      }
      const { value, done } = await reader.read();
      if (done) return;
      buffer += value;
    }
  } catch {
    // The answer stands without them.
  } finally {
    void reader.cancel().catch(() => {});
  }
}

/** The answer in a body the function sent, or an error when it has none. */
function answerOf(body: {
  text?: string;
  sources?: AiSource[];
  useful?: boolean;
  seal?: string;
}): AiAnswer {
  if (!body.text) throw new Error("the AI function sent no answer");
  return {
    text: body.text,
    sources: body.sources ?? [],
    ...(body.useful !== undefined ? { useful: body.useful } : {}),
    ...(typeof body.seal === "string" ? { seal: body.seal } : {}),
  };
}

/**
 * The reader's search, ranked by relevance: the `search` task, the library's public sources by
 * meaning and by words, each document once with its best places. Everything gives the best few of
 * each source; a scope gives up to `count` of its own. The service lets the browser keep a plain
 * search for five minutes (`private, max-age=300`), so going back to a results page, or making
 * the same search again, in that time asks nothing. Throws when the function fails.
 */
export async function searchEverything(
  q: string,
  scope: ScopeId,
  { count, signal }: { count?: number; signal?: AbortSignal } = {},
): Promise<SearchResults> {
  if (!url) throw new Error("the AI function is not configured");
  const anon = anonKey();
  const params = new URLSearchParams({ task: "search", q, scope });
  if (count) params.set("n", String(count));
  const res = await fetch(`${url}?${params}`, {
    headers: { authorization: `Bearer ${anon}`, apikey: anon },
    ...(signal ? { signal } : {}),
  });
  const body = (await res.json().catch(() => ({ ok: false }))) as Partial<SearchResults> & {
    ok: boolean;
  };
  if (!res.ok || !body.ok) throw new Error(`the AI function answered ${res.status}`);
  return {
    query: body.query ?? q,
    scope: body.scope ?? scope,
    hits: body.hits ?? [],
    byMeaning: body.byMeaning ?? false,
  };
}

async function read(res: Response): Promise<AiAnswer> {
  const body = (await res.json().catch(() => ({ ok: false }))) as {
    ok: boolean;
    text?: string;
    sources?: AiSource[];
    useful?: boolean;
    error?: AiErrorKind;
    reason?: AiLimitReason;
    retryAfter?: number;
    resetsAt?: string;
  };
  if (!res.ok || !body.ok || !body.text)
    throw new AiRequestError(body.reason, body.retryAfter, body.resetsAt, body.error);
  return answerOf(body);
}

/** What each of the function's refusals means to the person who asked for an image. */
const IMAGE_ERRORS: Partial<Record<AiErrorKind, string>> = {
  auth: "Generating images needs a developer account. Sign in again if you have one.",
  declined: "The image model declined this topic. Try other words.",
  limit: "Too many images for now. Try again later.",
  input: "The AI service did not accept that. Check the topic and try again.",
};

/**
 * The sentence for an image the function refused or failed to draw. Each engine has its own keys
 * on the service, so a `config` refusal names the engine that was asked: Canva missing its
 * service app says nothing about OpenAI. A refused input says why in the service's own words (no
 * such kind, a topic too long).
 */
export function imageErrorMessage(
  error: AiErrorKind | undefined,
  engine: ImageEngine = DEFAULT_IMAGE_ENGINE,
  message?: string,
): string {
  if (error === "input" && message) return `${message.replace(/^./, (c) => c.toUpperCase())}.`;
  if (error === "config") {
    const label = IMAGE_ENGINES.find((e) => e.id === engine)?.label ?? "The image model";
    return `${label} is not set up on the AI service.`;
  }
  return (error && IMAGE_ERRORS[error]) ?? "The image did not come back. Try again.";
}

/**
 * Draws one image for a kind of image and a topic: the `image` task, asked as the signed-in
 * person, whose role the function checks. It can take a minute or two. Throws a sentence the
 * page can show when the function refuses or fails.
 */
export async function generateImage(
  body: ImageInput,
  token: string,
  signal?: AbortSignal,
): Promise<ImageResult> {
  if (!url) throw new Error("The AI service is not configured.");
  // A request that never arrives (the service down, or not started locally) throws before any
  // answer; say which service, rather than the browser's "Failed to fetch".
  const res = await fetch(`${url}?${new URLSearchParams({ task: "image" })}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      apikey: anonKey(),
    },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  }).catch(() => {
    throw new Error(
      `The AI service at ${new URL(url).host} did not answer. Locally, start it with pnpm db ai:serve.`,
    );
  });
  const answer = (await res.json().catch(() => ({ ok: false }))) as Partial<ImageResult> & {
    ok: boolean;
    error?: AiErrorKind;
    message?: string;
  };
  if (!res.ok || !answer.ok || !answer.image || !answer.id) {
    throw new Error(imageErrorMessage(answer.error, body.engine, answer.message));
  }
  return {
    id: answer.id,
    image: answer.image,
    mime: answer.mime ?? "image/webp",
    path: answer.path ?? null,
    prompt: answer.prompt ?? "",
    concept: answer.concept ?? "",
    size: answer.size ?? "",
    model: answer.model ?? "",
    transparent: answer.transparent ?? false,
  };
}

/**
 * Removes a graphic, its stored picture and its run: the `image-remove` task, asked as the
 * signed-in person, whose role the function checks. Throws a sentence the page can show.
 */
export async function removeImage(id: string, token: string): Promise<void> {
  if (!url) throw new Error("The AI service is not configured.");
  const res = await fetch(`${url}?${new URLSearchParams({ task: "image-remove" })}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      apikey: anonKey(),
    },
    body: JSON.stringify({ id }),
  }).catch(() => {
    throw new Error(`The AI service at ${new URL(url).host} did not answer.`);
  });
  const answer = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string };
  if (!res.ok || !answer.ok) {
    throw new Error(
      answer.error === "auth"
        ? "Removing graphics needs a developer account. Sign in again if you have one."
        : "The graphic was not removed. Try again.",
    );
  }
}

/** What each refusal means to the developer connecting the Canva account that draws. */
const CANVA_ERRORS: Partial<Record<AiErrorKind, string>> = {
  auth: "Connecting Canva needs a developer account. Sign in again if you have one.",
  config: "Canva is not set up on the AI service.",
};

/**
 * One step of connecting the Canva account the Graphics tool draws with, asked of the `ai` service
 * as the signed-in developer, whose role the function checks. Throws a sentence a person can read.
 */
async function canvaTask<T>(
  task: "canva-authorize" | "canva-connect",
  body: CanvaAuthorizeInput | CanvaConnectInput,
  token: string,
): Promise<T> {
  if (!url) throw new Error("The AI service is not configured.");
  const res = await fetch(`${url}?${new URLSearchParams({ task })}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      apikey: anonKey(),
    },
    body: JSON.stringify(body),
    cache: "no-store",
  }).catch(() => {
    throw new Error(`The AI service at ${new URL(url).host} did not answer.`);
  });
  const answer = (await res.json().catch(() => ({ ok: false }))) as T & {
    ok: boolean;
    error?: AiErrorKind;
    message?: string;
  };
  if (!res.ok || !answer.ok) {
    if (answer.error === "input" && answer.message)
      throw new Error(`${answer.message.replace(/^./, (c) => c.toUpperCase())}.`);
    throw new Error(
      (answer.error && CANVA_ERRORS[answer.error]) ?? "Canva did not connect. Try again.",
    );
  }
  return answer;
}

/** Where to send a developer's browser so they can let the tool draw as their Canva account. */
export const canvaAuthorizeUrl = async (input: CanvaAuthorizeInput, token: string) =>
  (await canvaTask<{ url: string }>("canva-authorize", input, token)).url;

/** Finishes that sign-in with the code Canva sent the browser back with. */
export const connectCanva = async (input: CanvaConnectInput, token: string): Promise<void> => {
  await canvaTask<{ connected: true }>("canva-connect", input, token);
};
