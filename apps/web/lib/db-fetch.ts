/**
 * How long one attempt at a database read may take. Reads answer in milliseconds; production
 * reaches the database through Cloudflare and Envoy, where a dropped request has hung for about
 * 45 seconds before failing (docs/Features/ai-library.md), and a render waiting on it holds the
 * page open.
 */
const ATTEMPT_MS = 10_000;

/** Statuses a proxy in front of the database answers with when the request never got through. */
const TRANSIENT = new Set([408, 502, 503, 504, 520, 521, 522, 523, 524]);

/**
 * A fetch whose every attempt is cut off after `limit` milliseconds, and which tries a read once
 * more when it fails on the way (a dropped connection, a timeout, a proxy's 5xx), as the Deno
 * services' `retrying` does. Only GET and HEAD are tried again, so a write that may have landed is
 * never sent twice, and a request its caller aborted is not.
 */
export function timed(
  send: typeof fetch = (input, init) => fetch(input, init),
  limit = ATTEMPT_MS,
): typeof fetch {
  return async (input, init) => {
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const signal =
      init?.signal === null
        ? null
        : (init?.signal ?? (input instanceof Request ? input.signal : undefined));
    const attempt = () => {
      signal?.throwIfAborted();
      const cut = AbortSignal.timeout(limit);
      return send(input, {
        ...init,
        signal: signal ? AbortSignal.any([signal, cut]) : cut,
      });
    };
    if (method !== "GET" && method !== "HEAD") return attempt();
    try {
      const res = await attempt();
      if (!TRANSIENT.has(res.status)) return res;
      await res.body?.cancel();
    } catch (error) {
      if (signal?.aborted) throw error;
    }
    return attempt();
  };
}

/** The fetch the web server's database clients use. */
export const timedFetch = timed();

/** A Storage upload from the server carries up to 95 MB, so it has minutes, not seconds. */
const STORAGE_MS = 300_000;
const storageFetch = timed(undefined, STORAGE_MS);

/**
 * The fetch the clients that act as a person use: `timedFetch` for the database and Auth, and a
 * longer bound for Storage, where a dashboard action keeps a file.
 */
export const sessionFetch: typeof fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  return (url.includes("/storage/v1/") ? storageFetch : timedFetch)(input, init);
};
