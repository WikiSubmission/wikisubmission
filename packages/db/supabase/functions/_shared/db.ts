// The database client every function uses, typed by the schema packages/db generates, so a
// renamed table or column is a type error here as it is in the web app.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types.gen.ts";

export type Db = SupabaseClient<Database>;
export type { Json } from "./types.gen.ts";
export type Tables = Database["public"]["Tables"];
export type Row<T extends keyof Tables> = Tables[T]["Row"];
export type TableName = keyof Tables;

/**
 * A value the code builds as a plain object, handed to a jsonb column. The generated Json type is
 * stricter than Record<string, unknown>; this is the one place the two meet. It is never null, so
 * it suits a column that refuses null as well as one that takes it.
 */
export const json = (value: unknown) => value as NonNullable<import("./types.gen.ts").Json>;

/** Statuses a proxy in front of the database answers with when the request never got through. */
const TRANSIENT = new Set([408, 502, 503, 504, 520, 521, 522, 523, 524]);
/** The waits before the second and third attempts. */
const BACKOFF_MS = [1_000, 4_000];

/**
 * A fetch that tries a read again when it fails on the way: the connection drops, a proxy answers
 * 502 to 524, or the body breaks off while it is read. The body is read here, inside the attempt,
 * so a broken one counts as a failed attempt rather than an error the caller sees. Only GET and
 * HEAD are tried again: a write that may have landed is never sent twice. Production reaches the
 * database through Cloudflare and Envoy, and a fresh cron container's first request sometimes
 * dies between them.
 */
export function retrying(base?: typeof fetch, backoff: number[] = BACKOFF_MS): typeof fetch {
  // The global is read at each call, not at creation, so a stand-in set after a client is made
  // (the tests' upstream) is the one used.
  const send: typeof fetch = (input, init) => (base ?? globalThis.fetch)(input, init);
  return async (input, init) => {
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    if (method !== "GET" && method !== "HEAD") return send(input, init);
    const signal =
      init?.signal === null
        ? null
        : (init?.signal ?? (input instanceof Request ? input.signal : undefined));
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const last = attempt >= backoff.length;
      try {
        const res = await send(input, init);
        if (!TRANSIENT.has(res.status) || last) {
          const body = method === "HEAD" || res.body === null ? null : await res.arrayBuffer();
          return new Response(body, {
            status: res.status,
            statusText: res.statusText,
            headers: res.headers,
          });
        }
        await res.body?.cancel();
      } catch (error) {
        if (last || signal?.aborted) throw error;
      }
      await new Promise<void>((resolve, reject) => {
        const stop = () => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", stop);
          reject(signal?.reason);
        };
        const timer = setTimeout(() => {
          signal?.removeEventListener("abort", stop);
          resolve();
        }, backoff[attempt]);
        signal?.addEventListener("abort", stop, { once: true });
        if (signal?.aborted) stop();
      });
    }
  };
}

/**
 * A fetch whose every call ends by `ms`, whatever its own signal: retries included, so a
 * half-open connection fails the call rather than holding its caller for good.
 */
export const within =
  (send: typeof fetch, ms: number): typeof fetch =>
  (input, init) => {
    const deadline = AbortSignal.timeout(ms);
    return send(input, {
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline,
    });
  };

/**
 * A client for the given URL and key that keeps no session: every call carries the key alone.
 * Reads are tried again when the network drops them (`retrying`).
 */
export function connect(url: string, key: string, fetcher?: typeof fetch): Db {
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetcher ?? retrying() },
  });
}

/** PostgREST answers at most this many rows at a time. */
export const PAGE = 1000;

/**
 * Every row of a read, a page at a time: the API cuts a read to its row cap without saying so. A
 * failed page throws, prefixed with `what` when given; a proxy's error page has no body, so the
 * status speaks for it then.
 */
export async function everyRow<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null; status?: number }>,
  what?: string,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error, status } = await read(from, from + PAGE - 1);
    if (error) {
      const message = error.message || `HTTP ${status ?? "error"} with no body`;
      throw new Error(what ? `${what}: ${message}` : message);
    }
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}
