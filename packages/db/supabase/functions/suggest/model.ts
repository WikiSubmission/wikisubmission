import { env } from "../_shared/env.ts";
import { SuggestError } from "./errors.ts";
import { MODEL, MODEL_TIMEOUT_MS } from "./shelves.ts";
import type { Message, Proposal } from "./types.ts";

function isProposal(value: unknown): value is Proposal {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  return (
    ["section", "slot", "kind", "title", "note"].every((key) => typeof p[key] === "string") &&
    ["chapter", "verse", "appendix"].every((key) => p[key] === null || Number.isInteger(p[key]))
  );
}

/** The batch asked for as proposals, with the raw answer kept for the repair turn. */
export async function propose(
  fetcher: typeof fetch,
  messages: Message[],
  schema: unknown,
  deadline: AbortSignal,
  retryDelayMs: number,
): Promise<{ proposals: Proposal[]; raw: string }> {
  const { parsed, raw } = await complete(
    fetcher,
    messages,
    "shelves",
    schema,
    deadline,
    retryDelayMs,
  );
  const proposals = (parsed as { proposals?: unknown })?.proposals;
  if (!Array.isArray(proposals))
    throw new SuggestError("shape", "the model's JSON has no proposals array");
  if (!proposals.every(isProposal))
    throw new SuggestError("shape", "the model returned a malformed proposal");
  return { proposals, raw };
}

/**
 * The most a turn may write: a night's two dozen cards come to a few thousand tokens, so this is
 * room to spare, and a model that runs on stops here rather than at the account's expense.
 */
export const MAX_OUTPUT_TOKENS = 8000;

/**
 * One turn with the model, answered in the named strict schema, tried once more after a moment
 * when it is busy or failing upstream.
 */
export async function complete(
  fetcher: typeof fetch,
  messages: Message[],
  name: string,
  schema: unknown,
  deadline: AbortSignal,
  retryDelayMs: number,
): Promise<{ parsed: unknown; raw: string }> {
  const body = JSON.stringify({
    model: MODEL,
    messages,
    max_completion_tokens: MAX_OUTPUT_TOKENS,
    response_format: {
      type: "json_schema",
      json_schema: { name, strict: true, schema },
    },
  });
  let res: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, retryDelayMs));
    try {
      res = await fetcher("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${env("OPENAI_API_KEY")}`,
        },
        body,
        signal: AbortSignal.any([deadline, AbortSignal.timeout(MODEL_TIMEOUT_MS)]),
      });
    } catch (error) {
      if (deadline.aborted) throw new SuggestError("model", "the run's deadline passed");
      if (attempt)
        throw new SuggestError("model", `the model could not be reached: ${String(error)}`);
      continue;
    }
    if (res.ok) break;
    // Busy or broken upstream is worth one more try; anything else is our request. The answer
    // that said so is let go first, so its connection is not held through the wait.
    if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
      await res.body?.cancel();
      continue;
    }
    throw new SuggestError(
      "model",
      `Model error ${res.status}: ${(await res.text()).slice(0, 300)}`,
    );
  }
  if (!res?.ok)
    throw new SuggestError("model", `Model error ${res?.status ?? "none"} after two attempts`);

  let completion: {
    choices?: Array<{
      message?: { content?: string | null; refusal?: string | null };
      finish_reason?: string | null;
    }>;
  };
  try {
    completion = await res.json();
  } catch {
    throw new SuggestError("shape", "the model's answer was not JSON");
  }
  const message = completion.choices?.[0]?.message;
  if (completion.choices?.[0]?.finish_reason === "length")
    throw new SuggestError("shape", `the model ran past ${MAX_OUTPUT_TOKENS} tokens`);
  if (message?.refusal) throw new SuggestError("shape", `the model refused: ${message.refusal}`);
  const raw = message?.content;
  if (typeof raw !== "string" || !raw)
    throw new SuggestError("shape", "the model returned no content");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SuggestError("shape", `the model returned broken JSON: ${raw.slice(0, 200)}`);
  }
  return { parsed, raw };
}
