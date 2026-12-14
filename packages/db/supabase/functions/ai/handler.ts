// One AI function for every use on the site, asked by task: `GET ?task=overview&q=mercy`, or
// `POST ?task=chat` with a JSON body for a conversation. Answers are JSON, `{ ok: true, task, text,
// sources, useful? }` or `{ ok: false, error }`. A chat asked with `stream=1` is answered as it is
// written instead: newline-delimited JSON parts (`text`, `reset`), then `done` with the answer as
// JSON would have given it, or `error`; a chat then sends `followups`, the questions it offers
// to ask next, before the stream closes. A plain search and a useful overview may be kept by the
// reader's browser for five minutes (`KEPT`); every other answer, a chat, a stream, an error or a
// refusal, is `no-store`. Every call carries a bearer token: the site's anon
// key, or a reader's session, which is what lets a signed-in reader ask for the deeper model.

import type { AiAnswer, AiErrorKind, AnswerPart } from "../_shared/contract/index.ts";
import { admitAddress, admitCaller } from "./admission.ts";
import { reserveChat, returnServiceAllowance, takeServiceAllowance } from "./allowances.ts";
import { authenticate, ready, requireRole } from "./auth.ts";
import { AiError } from "./errors.ts";
import { loadSections } from "./library/sections.ts";
import { addressKey, clientKey } from "./limits.ts";
import { readBody } from "./request.ts";
import { TASKS, type Task } from "./tasks.ts";
import type { Spent } from "./wikisubmission.ts";

export { resetLimits } from "./admission.ts";

/** A request whose caller left before its answer, as proxies log one: client closed request. */
const LEFT = 499;

const STATUS: Record<AiErrorKind, number> = {
  input: 400,
  auth: 401,
  declined: 422,
  limit: 429,
  config: 503,
  upstream: 502,
  shape: 502,
};

/**
 * Browsers call this directly from the site. The origins it answers come from AI_ALLOWED_ORIGINS;
 * unset, only the local web app is answered, so a deployment names its own site.
 */
const LOCAL_ORIGINS = "http://localhost:3000,http://127.0.0.1:3000";
function cors(req: Request): Record<string, string> {
  const allowed = (Deno.env.get("AI_ALLOWED_ORIGINS") ?? LOCAL_ORIGINS)
    .split(",")
    .map((s) => s.trim());
  const origin = req.headers.get("origin") ?? "";
  const allow = allowed.includes("*") ? "*" : allowed.includes(origin) ? origin : "";
  return {
    ...(allow ? { "access-control-allow-origin": allow } : {}),
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "authorization, apikey, x-client-info, content-type",
    // Every call sends a bearer, so every call is preflighted; without a max age a browser asks
    // again after five seconds. Browsers cap it lower (Chrome at two hours).
    "access-control-max-age": "86400",
    "access-control-expose-headers": "retry-after",
    vary: "origin",
  };
}

/**
 * How a GET answer its task lets the browser keep is kept: by this reader's browser alone, for
 * five minutes, and apart for each bearer, so a session's answer is never another's.
 */
const KEPT = { "cache-control": "private, max-age=300", vary: "origin, authorization" };

const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });

/** Refusals of the caller's own making, whose detail stays out of the log as it does the answer. */
const CALLERS_OWN = new Set<AiError["kind"]>(["input", "auth"]);

/**
 * One line per request, in JSON a log reader shows by its `message` and `level`: the task, who
 * asked (never which address or account), the status, how long it took, and the kind of any
 * failure, with its detail unless the caller made it. A spent day shows here as a 429 `limit`.
 * When Claude answered, the model, its rounds and their tokens too, so spend can be read by task,
 * and where its time went: the passages found and the first part written, from the start.
 */
function logged(
  task: string,
  caller: string,
  status: number,
  started: number,
  e?: AiError,
  spent?: Spent,
) {
  const detail = e && !CALLERS_OWN.has(e.kind) ? e.message : "";
  console.log(
    JSON.stringify({
      message: `ai ${task} ${status}${e ? ` ${e.kind}` : ""}${detail ? `: ${detail}` : ""}`,
      level: status >= 500 ? "error" : status >= 400 && status !== LEFT ? "warn" : "info",
      task,
      caller,
      status,
      ms: Date.now() - started,
      ...(e ? { error: e.kind } : {}),
      ...(spent
        ? { model: spent.model, rounds: spent.rounds, ...spent.usage, ...(spent.timing ?? {}) }
        : {}),
    }),
  );
}

/**
 * How often a stream says it is still working while nothing else goes out: Claude thinking, a
 * search between rounds. A reader's client gives up a stream silent for longer than a few of these
 * (`STREAM_IDLE_MS` on the web), which is a connection that stalled.
 */
const STILL_WORKING_MS = 15_000;

/**
 * An answer written out as it comes: each part a line of JSON, then the finished answer, or the
 * kind of error that stopped it, with a `wait` line now and then while nothing else goes, which a
 * client reads as the stream being alive and otherwise ignores. Whatever fails before the first
 * line (the caller, the limits, the input) is answered as JSON with its status, as any other call.
 */
function streamed(
  name: string,
  ask: (onText: (part: AnswerPart) => void) => ReturnType<Task<unknown>["ask"]>,
  headers: Record<string, string>,
  ended: (error?: AiError) => void,
  cancel: () => void,
  after?: (answer: Awaited<ReturnType<Task<unknown>["ask"]>>) => Promise<string[]>,
): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    cancel,
    async start(controller) {
      let open = true;
      let lastSent = Date.now();
      const send = (line: unknown) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
          lastSent = Date.now();
        } catch {
          // The reader left; the rest of the answer has nowhere to go.
          open = false;
        }
      };
      const alive = setInterval(() => {
        if (Date.now() - lastSent >= STILL_WORKING_MS) send({ type: "wait" });
      }, STILL_WORKING_MS / 3);
      try {
        const answer = await ask(send);
        send({ type: "done", ok: true, task: name, ...answer });
        ended();
        // What to ask next, once the answer stands: the reader may already be reading it.
        const questions = after ? await after(answer).catch(() => []) : [];
        if (questions.length) send({ type: "followups", questions });
      } catch (error) {
        const e = error instanceof AiError ? error : new AiError("upstream", String(error));
        ended(e);
        send({
          type: "error",
          ok: false,
          error: e.kind,
          reason: e.reason,
          retryAfter: e.retryAfter,
          resetsAt: e.resetsAt,
        });
      } finally {
        clearInterval(alive);
      }
      if (open) controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: {
      ...headers,
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      // A proxy that buffers would hold the answer back until it was finished.
      "x-accel-buffering": "no",
    },
  });
}

export async function handle(
  req: Request,
  info?: { remoteAddr?: { hostname?: string } } | null,
): Promise<Response> {
  const started = Date.now();
  const headers = cors(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  const url = new URL(req.url);
  // The health check: the server is up and has what it needs. It says nothing about the model or
  // the database, which it does not call. An uptime monitor asks it with HEAD, so HEAD gets the
  // same status, without a body.
  if (url.pathname.endsWith("/health") && (req.method === "GET" || req.method === "HEAD")) {
    const res = ready()
      ? json({ ok: true }, 200, headers)
      : json({ ok: false, error: "config" }, 503, headers);
    return req.method === "HEAD"
      ? new Response(null, { status: res.status, headers: res.headers })
      : res;
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return json({ ok: false, error: "GET or POST" }, 405, {
      ...headers,
      allow: "GET, POST, OPTIONS",
    });
  }
  const params = url.searchParams;
  const name = params.get("task") ?? "";
  const task = Object.hasOwn(TASKS, name) ? TASKS[name] : undefined;
  if (!task) {
    return json({ ok: false, error: `unknown task: ${name || "(none)"}` }, 400, {
      ...headers,
      "cache-control": "no-store",
    });
  }
  let who = "unknown";
  let spent: Spent | undefined;
  const onUsage = (s: Spent) => {
    spent = s;
  };
  try {
    // An IPv6 caller is counted by their /64, so rotating through it buys nothing.
    const address = addressKey(clientKey(req, info?.remoteAddr));
    admitAddress(address);
    const caller = await authenticate(req, address);
    who = caller.anonymous ? "anonymous" : "signed-in";
    // A signed-in reader is limited as one reader wherever they connect from.
    admitCaller(name, caller.anonymous ? address : caller.userId);
    const body = req.method === "POST" ? await readBody(req, task.body) : null;
    // The scopes are the Library's sections, read before a task reads its scope from the input.
    await loadSections(req.signal);
    const input = task.parse({ params, body });
    if (task.role) await requireRole(caller, task.role);
    if (name === "chat") req.signal.throwIfAborted();
    // What the task reads before it answers goes alongside the admission rather than after it. A
    // refusal is the admission's to give first; what the task read is then let go.
    const prepared = task.prepare?.(input, { caller, signal: req.signal });
    prepared?.catch(() => {});
    // A chat's admission takes the reader's allowance, the answering lease and the service's
    // answer for the day in one call; its release gives back both allowances on a refund.
    const release =
      name === "chat"
        ? await reserveChat(caller, address, !caller.anonymous && (input as { deep: boolean }).deep)
        : null;
    let startedModel = false;
    const answerController = new AbortController();
    const signal = AbortSignal.any([req.signal, answerController.signal]);
    const spend = () => takeServiceAllowance(task.spends ?? "answers");
    const run = async (onText?: (part: AnswerPart) => void) => {
      let took = false;
      let done = false;
      try {
        if (name === "chat") signal.throwIfAborted();
        if (task.day && !release) {
          await takeServiceAllowance(task.day);
          took = true;
        }
        const answer = await task.ask(input, signal, {
          caller,
          address,
          onText,
          spend,
          onUsage,
          onModelStart: () => {
            startedModel = true;
          },
          ...(prepared ? { prepared } : {}),
        });
        done = true;
        return answer;
      } finally {
        // Let go before the answer is said to be done, a single quick call once its words are
        // all out: a message held while it was written is sent the moment it is done, and a
        // guest, allowed one answer at a time, would otherwise be told one is still being
        // written. A refund when no model was asked gives the reader and the service their
        // answer back. A saved conversation was kept before this, inside the task, so a message
        // sent the moment it is done finds the answer there.
        if (release) await release(!startedModel);
        // A task that failed before any model ran costs the service nothing: its allowance goes
        // back, as a chat refunded to its reader is.
        if (took && task.day && !startedModel && !done) await returnServiceAllowance(task.day);
      }
    };
    if (task.streams && params.get("stream") === "1") {
      return streamed(
        name,
        (onText) => run(onText),
        headers,
        // The stream opened with 200; a failure inside it is logged with the status it stands for,
        // unless the reader left (their Stop, or their next message): that is their leaving, as
        // for an answer that was not streamed, not an upstream failure.
        (e) =>
          e && signal.aborted
            ? logged(name, who, LEFT, started, undefined, spent)
            : logged(name, who, e ? STATUS[e.kind] : 200, started, e, spent),
        () => answerController.abort(),
        task.followUps
          ? (answer) => task.followUps?.(input, answer as AiAnswer, signal) ?? Promise.resolve([])
          : undefined,
      );
    }
    const answer = await run();
    logged(name, who, 200, started, undefined, spent);
    const kept = req.method === "GET" && task.keep?.(answer) === true;
    return json({ ok: true, task: name, ...answer }, 200, {
      ...headers,
      ...(kept ? KEPT : { "cache-control": "no-store" }),
    });
  } catch (error) {
    // The caller left before the answer (a reader who searched again, or closed the page): nothing
    // failed, so it is logged as their leaving rather than as an upstream error, and no one reads
    // the reply.
    if (req.signal.aborted) {
      logged(name, who, LEFT, started, undefined, spent);
      return new Response(null, {
        status: LEFT,
        headers: { ...headers, "cache-control": "no-store" },
      });
    }
    const e = error instanceof AiError ? error : new AiError("upstream", String(error));
    logged(name, who, STATUS[e.kind], started, e, spent);
    // An input refusal says what was wrong with the caller's own input, so the caller may read it.
    // No other kind does: those can name a key, a table or an upstream's reply.
    return json(
      {
        ok: false,
        error: e.kind,
        reason: e.reason,
        retryAfter: e.retryAfter,
        resetsAt: e.resetsAt,
        ...(e.kind === "input" ? { message: e.message } : {}),
      },
      STATUS[e.kind],
      {
        ...headers,
        "cache-control": "no-store",
        ...(e.retryAfter ? { "retry-after": String(e.retryAfter) } : {}),
      },
    );
  }
}
