/**
 * What the site spends on its AI providers, as each bills it: Anthropic's and OpenAI's cost and
 * usage reports folded into one shape the dashboard shows the same way for both. Plain data and
 * pure functions, so the folds are tested; the reads are the AI tab's
 * (`app/dashboard/ai/spend.ts`).
 */

/** A day of Anthropic's cost report, grouped by description, as the API answers it. */
export interface ClaudeCostBucket {
  starting_at: string;
  results: Array<{
    amount: string;
    currency: string;
    cost_type: string | null;
    model: string | null;
    token_type: string | null;
  }>;
}

/** A day of Anthropic's usage report, grouped by model, as the API answers it. */
export interface ClaudeUsageBucket {
  starting_at: string;
  results: Array<{
    model: string | null;
    uncached_input_tokens: number;
    cache_read_input_tokens: number;
    cache_creation: { ephemeral_5m_input_tokens: number; ephemeral_1h_input_tokens: number };
    output_tokens: number;
  }>;
}

/** A day of OpenAI's costs, grouped by line item, as the API answers it. */
export interface OpenAiCostBucket {
  start_time: number;
  results: Array<{
    amount: { value: number; currency: string };
    line_item: string | null;
  }>;
}

/** A day of OpenAI's completions usage, grouped by model; the image model reports here too. */
export interface OpenAiCompletionsBucket {
  start_time: number;
  results: Array<{
    model: string | null;
    num_model_requests: number;
    input_tokens: number;
    input_cached_tokens: number;
    output_tokens: number;
  }>;
}

/** A day of OpenAI's embeddings usage, grouped by model. */
export interface OpenAiEmbeddingsBucket {
  start_time: number;
  results: Array<{ model: string | null; num_model_requests: number; input_tokens: number }>;
}

export interface ModelSpend {
  model: string;
  cents: number;
  /** Requests the provider counted, where it counts them (OpenAI does; Anthropic does not). */
  requests: number | null;
  /** Input tokens paid at the full price (Anthropic's cache writes included). */
  input: number;
  /** Input tokens read from the cache, at the cache price. */
  cached: number;
  output: number;
}

export interface DaySpend {
  /** YYYY-MM-DD, UTC. */
  date: string;
  cents: number;
  input: number;
  cached: number;
  output: number;
  requests: number | null;
}

export interface Spend {
  /** Each day of the window, oldest first. */
  days: DaySpend[];
  /** Spent since the first of the current month, UTC, in cents. */
  monthCents: number;
  /** Spent across the whole window, in cents. */
  windowCents: number;
  /** By model, the dearest first. */
  models: ModelSpend[];
  /** Of every input token, the share read from the cache: how much the caching is saving. */
  cacheShare: number | null;
  /** Requests across the window, where the provider counts them. */
  requests: number | null;
  /** The read is an older one, kept because the provider refused a fresh one just now. */
  stale?: boolean;
}

/** The first of the month a time is in, as YYYY-MM-DD in UTC. */
export const monthStart = (now: Date) => `${now.toISOString().slice(0, 7)}-01`;

/** A unix time (seconds) as YYYY-MM-DD in UTC. */
const dayOfUnix = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

class Fold {
  days = new Map<string, DaySpend>();
  models = new Map<string, ModelSpend>();
  counted = false;

  day(date: string): DaySpend {
    const got = this.days.get(date);
    if (got) return got;
    const made = { date, cents: 0, input: 0, cached: 0, output: 0, requests: null };
    this.days.set(date, made);
    return made;
  }

  model(id: string): ModelSpend {
    const got = this.models.get(id);
    if (got) return got;
    const made = { model: id, cents: 0, requests: null, input: 0, cached: 0, output: 0 };
    this.models.set(id, made);
    return made;
  }

  /** A day's and a model's usage, added; requests count only where the provider counts them. */
  use(
    date: string,
    model: string,
    tokens: { input: number; cached: number; output: number },
    requests?: number,
  ) {
    const d = this.day(date);
    const m = this.model(model);
    for (const at of [d, m]) {
      at.input += tokens.input;
      at.cached += tokens.cached;
      at.output += tokens.output;
      if (requests !== undefined) at.requests = (at.requests ?? 0) + requests;
    }
    if (requests !== undefined) this.counted = true;
  }

  done(now: Date): Spend {
    const first = monthStart(now);
    const days = [...this.days.values()].sort((a, b) => a.date.localeCompare(b.date));
    const models = [...this.models.values()].sort((a, b) => b.cents - a.cents);
    const input = models.reduce((sum, m) => sum + m.input + m.cached, 0);
    const cached = models.reduce((sum, m) => sum + m.cached, 0);
    return {
      days,
      monthCents: days.filter((d) => d.date >= first).reduce((sum, d) => sum + d.cents, 0),
      windowCents: days.reduce((sum, d) => sum + d.cents, 0),
      models,
      cacheShare: input ? cached / input : null,
      requests: this.counted ? models.reduce((sum, m) => sum + (m.requests ?? 0), 0) : null,
    };
  }
}

/**
 * Anthropic's reports folded: cost by day and by model from the cost report (every cost type
 * counted toward a day, token costs toward their model) and tokens by model from the usage
 * report. A model named by one report and not the other keeps what it has.
 */
export function foldClaude(cost: ClaudeCostBucket[], usage: ClaudeUsageBucket[], now: Date): Spend {
  const fold = new Fold();
  for (const bucket of cost) {
    const day = fold.day(bucket.starting_at.slice(0, 10));
    for (const r of bucket.results) {
      const cents = Number(r.amount);
      if (!Number.isFinite(cents)) continue;
      day.cents += cents;
      if (r.model) fold.model(r.model).cents += cents;
    }
  }
  for (const bucket of usage) {
    for (const r of bucket.results) {
      if (!r.model) continue;
      fold.use(bucket.starting_at.slice(0, 10), r.model, {
        input:
          r.uncached_input_tokens +
          r.cache_creation.ephemeral_5m_input_tokens +
          r.cache_creation.ephemeral_1h_input_tokens,
        cached: r.cache_read_input_tokens,
        output: r.output_tokens,
      });
    }
  }
  return fold.done(now);
}

/**
 * The product an OpenAI line item or usage model names, so the two reports meet: a line item is
 * "gpt-image-1 image, output" or "gpt-4o-mini-2024-07-18, input", a usage model
 * "gpt-image-1-2025-04-23". The date suffix and the input, output and image or text parts go.
 */
export const openAiProduct = (name: string) =>
  name
    .split(",")[0]
    ?.trim()
    .replace(/ (image|text|audio)$/i, "")
    .replace(/-\d{4}-\d{2}-\d{2}$/, "") ?? name;

/**
 * OpenAI's reports folded: cost by day and by product from the costs report (every line item
 * counted toward a day and its product), and requests and tokens by product from the completions
 * usage, where the image model reports too, and the embeddings usage.
 */
export function foldOpenAi(
  cost: OpenAiCostBucket[],
  completions: OpenAiCompletionsBucket[],
  embeddings: OpenAiEmbeddingsBucket[],
  now: Date,
): Spend {
  const fold = new Fold();
  for (const bucket of cost) {
    const day = fold.day(dayOfUnix(bucket.start_time));
    for (const r of bucket.results) {
      const cents = r.amount.value * 100;
      if (!Number.isFinite(cents)) continue;
      day.cents += cents;
      if (r.line_item) fold.model(openAiProduct(r.line_item)).cents += cents;
    }
  }
  for (const bucket of completions) {
    for (const r of bucket.results) {
      if (!r.model) continue;
      fold.use(
        dayOfUnix(bucket.start_time),
        openAiProduct(r.model),
        {
          input: r.input_tokens - r.input_cached_tokens,
          cached: r.input_cached_tokens,
          output: r.output_tokens,
        },
        r.num_model_requests,
      );
    }
  }
  for (const bucket of embeddings) {
    for (const r of bucket.results) {
      if (!r.model) continue;
      fold.use(
        dayOfUnix(bucket.start_time),
        openAiProduct(r.model),
        { input: r.input_tokens, cached: 0, output: 0 },
        r.num_model_requests,
      );
    }
  }
  return fold.done(now);
}

/** Cents as dollars, to the cent, as a bill is written. */
export const dollars = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** A model id as its maker names it: "claude-haiku-5-5" is Haiku 5.5; anything else is itself. */
export const modelName = (id: string) => {
  const m = id.match(/^claude-([a-z]+)-(\d+)(?:-(\d+))?/);
  if (!m) return id;
  const [, family, major, minor] = m;
  return `${(family ?? "").replace(/^./, (c) => c.toUpperCase())} ${major}${minor ? `.${minor}` : ""}`;
};
