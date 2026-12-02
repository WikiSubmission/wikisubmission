// Embeddings: a passage or a question as a vector, so search can compare meanings. OpenAI's small
// embedding model, shortened to the 768 dimensions the passages column holds. Changing the model
// or the size is a migration for the column and a full re-index; the model's name is kept on
// every passage and document so a run can tell what is stale.
import { AiError } from "../errors.ts";

export const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_DIMENSIONS = 768;
/** Inputs per request. The API takes more; this keeps one request small and quick to retry. */
export const EMBED_BATCH = 128;
/** The model reads about 8,000 tokens; a passage is far shorter, so this only guards a runaway. */
const MAX_INPUT_CHARS = 8000;
const TIMEOUT_MS = 60_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Embeds up to EMBED_BATCH texts, in order. Retries a rate limit or a server error twice. */
export async function embed(texts: string[], signal?: AbortSignal): Promise<number[][]> {
  if (!texts.length) return [];
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new AiError("config", "OPENAI_API_KEY is not set");
  for (let attempt = 0; ; attempt++) {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const res = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        dimensions: EMBEDDING_DIMENSIONS,
        input: texts.map((t) => t.slice(0, MAX_INPUT_CHARS) || " "),
      }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    }).catch((error) => {
      throw new AiError("upstream", `embeddings: ${String(error)}`);
    });
    if (res.ok) {
      const body = (await res.json()) as { data: Array<{ index: number; embedding: number[] }> };
      return body.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
    }
    const retry = res.status === 429 || res.status >= 500;
    if (!retry || attempt >= 2) {
      throw new AiError("upstream", `embeddings answered ${res.status}: ${await res.text()}`);
    }
    await res.body?.cancel();
    await sleep(2000 * (attempt + 1));
  }
}

/** A vector as Postgres's vector type reads it from PostgREST. */
export const asVector = (v: number[]) => `[${v.join(",")}]`;
