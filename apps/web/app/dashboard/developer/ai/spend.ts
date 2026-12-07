import "server-only";

import { site } from "@ws/site";

import {
  type ClaudeCostBucket,
  type ClaudeUsageBucket,
  foldClaude,
  foldOpenAi,
  type OpenAiCompletionsBucket,
  type OpenAiCostBucket,
  type OpenAiEmbeddingsBucket,
  type Spend,
} from "../../../../lib/ai/spend";

/** Days the tab looks back, the most Anthropic's reports give in one page. */
export const WINDOW_DAYS = 31;
/**
 * How long a read is kept before the next render asks the providers again. Every render in an
 * hour shares one read, kept in this process alone: Next's data cache is not used, since it
 * served a read past its hour while it fetched the next behind it, and nothing could ask it for
 * a fresh one.
 */
const KEEP_MS = 60 * 60 * 1000;
/** The least between two reads a developer asks for: Anthropic allows a read a minute. */
const MIN_REFRESH_MS = 60 * 1000;

/** A read, with when it was made. */
export type SpendRead = Spend & { at: string };

export type Provider = "claude" | "openai";

/** The provider's admin key, set on the web service alone; never sent to the browser. */
const keyFor = (provider: Provider) =>
  provider === "claude" ? process.env.ANTHROPIC_ADMIN_KEY : process.env.OPENAI_ADMIN_KEY;

/** Whether the dashboard can read a provider's bill. */
export const spendConfigured = (provider: Provider) => Boolean(keyFor(provider));

/**
 * A provider that refused with a rate limit, and when it said to come back: nothing is asked of
 * it before then, whichever page or process asks. Anthropic allows the organization ninety
 * admin requests an hour and answers a `retry-after` in seconds; OpenAI the same shape.
 */
const limited = new Map<Provider, number>();

/** The provider refused with a rate limit: what it said, and until when. */
class RateLimited extends Error {
  constructor(
    readonly provider: Provider,
    readonly until: number,
  ) {
    super(`${provider}: rate limited until ${new Date(until).toISOString()}`);
  }
}

/** A GET of one page, through Next's data cache; a rate limit is remembered and rethrown as one. */
async function page<T>(provider: Provider, url: string, headers: Record<string, string>) {
  const res = await fetch(url, {
    headers: { ...headers, "user-agent": `WikiSubmission dashboard (${site.url})` },
    cache: "no-store",
    // A report that hangs would hold the dashboard's page open.
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 429) {
    const after = Number(res.headers.get("retry-after"));
    const until = Date.now() + (Number.isFinite(after) && after > 0 ? after : 60) * 1000;
    limited.set(provider, until);
    throw new RateLimited(provider, until);
  }
  if (!res.ok) throw new Error(`${new URL(url).pathname} answered ${res.status}`);
  return (await res.json()) as T;
}

/** Minutes until a time, never under one, for a sentence. */
const minutesUntil = (at: number) => Math.max(1, Math.ceil((at - Date.now()) / 60_000));

const MAKER: Record<Provider, string> = { claude: "Anthropic", openai: "OpenAI" };

/** The wait a rate limiting provider asks for, as a sentence. */
const waitFor = (provider: Provider, until: number) =>
  `${MAKER[provider]} is rate limiting the organization's reports; they answer again in about ${minutesUntil(until)} minutes.`;

/** Anthropic's report, every page of it, in its own pagination. */
async function claudeReport<T>(path: string, params: Record<string, string | string[]>) {
  const key = keyFor("claude") ?? "";
  const headers = { "x-api-key": key, "anthropic-version": "2023-06-01" };
  const buckets: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 8; i++) {
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) {
      if (Array.isArray(value)) for (const v of value) search.append(`${name}[]`, v);
      else search.set(name, value);
    }
    if (cursor) search.set("page", cursor);
    const body: { data: T[]; has_more: boolean; next_page: string | null } = await page(
      "claude",
      `https://api.anthropic.com/v1/organizations/${path}?${search}`,
      headers,
    );
    buckets.push(...body.data);
    if (!body.has_more || !body.next_page) break;
    cursor = body.next_page;
  }
  return buckets;
}

/** OpenAI's report, every page of it, in its own pagination. */
async function openAiReport<T>(path: string, params: Record<string, string>) {
  const headers = { authorization: `Bearer ${keyFor("openai") ?? ""}` };
  const buckets: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 8; i++) {
    const search = new URLSearchParams(params);
    if (cursor) search.set("page", cursor);
    const body: { data: T[]; has_more: boolean; next_page: string | null } = await page(
      "openai",
      `https://api.openai.com/v1/organization/${path}?${search}`,
      headers,
    );
    buckets.push(...body.data);
    if (!body.has_more || !body.next_page) break;
    cursor = body.next_page;
  }
  return buckets;
}

/** The window's first day, UTC midnight, `WINDOW_DAYS` back including today. */
function windowStart(now: Date) {
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - (WINDOW_DAYS - 1));
  start.setUTCHours(0, 0, 0, 0);
  return start;
}

async function readClaude(now: Date): Promise<Spend> {
  const window = {
    starting_at: windowStart(now).toISOString(),
    bucket_width: "1d",
    limit: String(WINDOW_DAYS),
  };
  const cost = await claudeReport<ClaudeCostBucket>("cost_report", {
    ...window,
    group_by: ["description"],
  });
  const usage = await claudeReport<ClaudeUsageBucket>("usage_report/messages", {
    ...window,
    group_by: ["model"],
  });
  return foldClaude(cost, usage, now);
}

async function readOpenAi(now: Date): Promise<Spend> {
  const window = {
    start_time: String(Math.floor(windowStart(now).getTime() / 1000)),
    bucket_width: "1d",
    limit: String(WINDOW_DAYS),
  };
  const [cost, completions, embeddings] = await Promise.all([
    openAiReport<OpenAiCostBucket>("costs", { ...window, group_by: "line_item" }),
    openAiReport<OpenAiCompletionsBucket>("usage/completions", { ...window, group_by: "model" }),
    openAiReport<OpenAiEmbeddingsBucket>("usage/embeddings", { ...window, group_by: "model" }),
  ]);
  return foldOpenAi(cost, completions, embeddings, now);
}

/**
 * The last read each provider gave this process, kept beyond its hour so a provider that refuses
 * the next read (a rate limit, an outage) leaves the tab with yesterday's figures, said to be
 * stale, rather than with nothing.
 */
const last = new Map<Provider, { at: number; spend: Spend }>();
/** One read in flight a provider, shared by every render that asks meanwhile. */
const reading = new Map<Provider, Promise<SpendRead>>();

const dated = (kept: { at: number; spend: Spend }, stale = false): SpendRead => ({
  ...kept.spend,
  at: new Date(kept.at).toISOString(),
  ...(stale ? { stale: true } : {}),
});

/**
 * What a provider has cost over the last month, as it bills the organization, read once an hour,
 * one read at a time however many pages ask. The reports are the organization's, so they hold
 * every key the organization uses, not the service's alone. While the provider has the
 * organization rate limited, nothing is asked and the last read stands. With `fresh`, a read
 * within its hour is read again rather than kept. Throws only when there is no key, or no read
 * has ever succeeded.
 */
export async function spendOf(
  provider: Provider,
  now = new Date(),
  fresh = false,
): Promise<SpendRead> {
  if (!keyFor(provider)) throw new Error(`${provider}: no admin key`);
  const kept = last.get(provider);
  if (kept && !fresh && now.getTime() - kept.at < KEEP_MS) return dated(kept);
  const until = limited.get(provider) ?? 0;
  if (until > now.getTime()) {
    if (kept) return dated(kept, true);
    throw new RateLimited(provider, until);
  }
  const inFlight = reading.get(provider);
  if (inFlight) return inFlight;
  const read = (async () => {
    try {
      const spend = provider === "claude" ? await readClaude(now) : await readOpenAi(now);
      const made = { at: now.getTime(), spend };
      last.set(provider, made);
      limited.delete(provider);
      return dated(made);
    } catch (error) {
      if (!kept) throw error;
      console.warn(`${provider} spend: kept the last read, ${String(error)}`);
      return dated(kept, true);
    } finally {
      reading.delete(provider);
    }
  })();
  reading.set(provider, read);
  return read;
}

/**
 * Whether a developer may ask for a fresh read now, or why not: the provider is rate limiting
 * the organization (the sentence names the wait), or the last read is under a minute old (null
 * either way then, since there is nothing to say beneath "just now").
 */
export function refreshable(
  provider: Provider,
  now = Date.now(),
): { ok: boolean; why: string | null } {
  const until = limited.get(provider) ?? 0;
  if (until > now) return { ok: false, why: waitFor(provider, until) };
  const kept = last.get(provider);
  if (kept && now - kept.at < MIN_REFRESH_MS) return { ok: false, why: null };
  return { ok: true, why: null };
}

/**
 * A developer asks for the bill again: read now unless the provider is rate limiting the
 * organization or the last read is under a minute old. Answers with why it was not read, or
 * null once it was.
 */
export async function rereadSpend(provider: Provider): Promise<string | null> {
  if (!spendConfigured(provider)) return `${MAKER[provider]} has no admin key here.`;
  const may = refreshable(provider);
  if (!may.ok) return may.why ?? "Read less than a minute ago.";
  try {
    const spend = await spendOf(provider, new Date(), true);
    return spend.stale ? `${MAKER[provider]} refused the read; the last one stands.` : null;
  } catch (error) {
    if (error instanceof RateLimited) return waitFor(provider, error.until);
    console.error(`${provider} spend:`, error);
    return `The bill could not be read from ${MAKER[provider]} just now.`;
  }
}

/**
 * The bill, or why it is not shown: null with no key; a sentence when the read failed with
 * nothing to fall back on, naming the wait when the provider is rate limiting the organization,
 * so the rest of a page stands whatever a provider answers.
 */
export async function spendOrWhy(provider: Provider): Promise<SpendRead | string | null> {
  if (!spendConfigured(provider)) return null;
  try {
    return await spendOf(provider);
  } catch (error) {
    if (error instanceof RateLimited) return waitFor(provider, error.until);
    console.error(`${provider} spend:`, error);
    return `The bill could not be read from ${MAKER[provider]} just now.`;
  }
}

/** An Anthropic API key, as the organization lists it. */
export interface ClaudeKey {
  id: string;
  name: string;
  status: string;
  created_at: string;
  partial_key_hint: string | null;
}

/** The organization's Anthropic API keys, every status, newest first. */
export async function claudeKeys(): Promise<ClaudeKey[]> {
  const key = keyFor("claude");
  if (!key) return [];
  if ((limited.get("claude") ?? 0) > Date.now())
    throw new RateLimited("claude", limited.get("claude") ?? 0);
  const body: { data: ClaudeKey[] } = await page(
    "claude",
    "https://api.anthropic.com/v1/organizations/api_keys?limit=100",
    { "x-api-key": key, "anthropic-version": "2023-06-01" },
  );
  return [...body.data].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * A key's hint as a table cell can hold it: OpenAI redacts a key to its prefix and a run of
 * stars as long as the key, which no column should be asked to show.
 */
const hintOf = (redacted: string) => {
  const m = redacted.match(/^([^*]*)\*+([^*]*)$/);
  return m ? `${m[1] ?? ""}\u2026${m[2] ?? ""}` : redacted;
};

/** An OpenAI project API key, with when it was last used. */
export interface OpenAiKey {
  id: string;
  name: string | null;
  project: string;
  redacted_value: string;
  created_at: number;
  last_used_at: number | null;
}

/** Every project's API keys at OpenAI, the most recently used first. */
export async function openAiKeys(): Promise<OpenAiKey[]> {
  const key = keyFor("openai");
  if (!key) return [];
  const headers = { authorization: `Bearer ${key}` };
  if ((limited.get("openai") ?? 0) > Date.now())
    throw new RateLimited("openai", limited.get("openai") ?? 0);
  const projects: { data: Array<{ id: string; name: string }> } = await page(
    "openai",
    "https://api.openai.com/v1/organization/projects?limit=100",
    headers,
  );
  const keys = await Promise.all(
    projects.data.map(async (project) => {
      const body: {
        data: Array<{
          id: string;
          name: string | null;
          redacted_value: string;
          created_at: number;
          last_used_at: number | null;
        }>;
      } = await page(
        "openai",
        `https://api.openai.com/v1/organization/projects/${project.id}/api_keys?limit=100`,
        headers,
      );
      return body.data.map((k) => ({
        ...k,
        project: project.name,
        redacted_value: hintOf(k.redacted_value),
      }));
    }),
  );
  return keys.flat().sort((a, b) => (b.last_used_at ?? 0) - (a.last_used_at ?? 0));
}
