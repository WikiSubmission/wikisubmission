import { linkHeaders } from "@ws/db";
import { serverSupabaseEnv } from "../auth/env";
import { errorDetail, etagMatches, fileEtag, refusal, satisfiable, storagePath } from "./files";

/** One byte range, the form a PDF viewer or a player asks for; anything else gets the whole file. */
const RANGE = /^bytes=(\d+-\d*|-\d+)$/;

/** How long Storage may take to begin answering, and to send each next piece once it has. */
const HEADERS_MS = 15_000;
const IDLE_MS = 60_000;

/**
 * The upstream body passed through as the client reads it, cut off when Storage sends nothing for
 * `IDLE_MS` while the client waits on it. Only the wait on Storage is timed, never the client's
 * own pace, so a long recording played slowly is never cut short.
 */
function idleBounded(body: ReadableStream<Uint8Array>, abort: () => void) {
  const reader = body.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const stalled = setTimeout(abort, IDLE_MS);
      try {
        const { value, done } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      } finally {
        clearTimeout(stalled);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

/**
 * A kept file's bytes alone, as any reader may have them, for a route that puts several together.
 * Held to the same waits as one served by itself. It throws where Storage does not send the file.
 */
export async function keptBody(
  bucket: string,
  path: string,
  signal: AbortSignal,
  what: string,
  link?: string,
) {
  const { url, key } = serverSupabaseEnv();
  const upstream = new AbortController();
  const abort = () => upstream.abort();
  signal.addEventListener("abort", abort, { once: true });
  const waiting = setTimeout(abort, HEADERS_MS);
  try {
    signal.throwIfAborted();
    const answer = await fetch(`${url}${storagePath(bucket, path)}`, {
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        "accept-encoding": "identity",
        ...linkHeaders(link),
      },
      signal: upstream.signal,
      cache: "no-store",
    });
    if (!answer.ok || !answer.body) throw new Error(`Storage ${answer.status}`);
    return idleBounded(answer.body, abort);
  } catch (error) {
    if (!signal.aborted) console.error(`${what}:`, error);
    throw error;
  } finally {
    clearTimeout(waiting);
  }
}

/**
 * A file a bucket keeps, the Library's unless `bucket` says another, streamed from Storage as it
 * arrives: the second half of every route that serves one, once the route has found the row that names the file and said
 * what to call it (`headers`: its type, disposition and cache policy). `hash` and `size` are the
 * row's, for the validator and the length; `token` gives the reader Storage answers as (none is
 * any reader), whose policies decide whether the object is there at all, and is asked only once
 * the file is to be fetched; `what` names the file in the log. A byte range is served when the
 * browser asks for one, so a long book opens on its first page and a recording seeks.
 */
export async function serveKept(
  request: Request,
  file: {
    what: string;
    bucket?: string;
    path: string;
    hash: string | null;
    size: number | null;
    token?: () => Promise<string | null>;
    /** What the address names, for an unlisted item's file (`link` in `createWsClient`). */
    link?: string;
    headers: Headers;
  },
) {
  const { what, headers } = file;
  const etag = fileEtag(file.hash);
  if (etag) headers.set("etag", etag);
  if (etagMatches(request.headers.get("if-none-match"), etag))
    return new Response(null, { status: 304, headers });

  // A range asked of an older copy than this one would splice two files; it gets the whole file.
  const range = request.headers.get("range")?.trim() ?? "";
  const ifRange = request.headers.get("if-range");
  const ranged = RANGE.test(range) && (!ifRange || etagMatches(ifRange, etag));
  // Production's Storage fails a range past the end rather than refusing it, so it is refused here.
  if (ranged && file.size !== null && !satisfiable(range, file.size))
    return refusal(416, null, { "content-range": `bytes */${file.size}` });

  // By the private network where there is one, so the bytes skip the public proxy and Cloudflare.
  const { url, key } = serverSupabaseEnv();
  const token = (await file.token?.()) ?? key;
  // The client's leaving ends the upstream request, and so does Storage's silence: past
  // `HEADERS_MS` before it answers, or `IDLE_MS` between pieces (`idleBounded`).
  const upstreamAbort = new AbortController();
  const abort = () => upstreamAbort.abort();
  request.signal.addEventListener("abort", abort, { once: true });
  const waiting = setTimeout(abort, HEADERS_MS);
  let upstream: Response;
  try {
    upstream = await fetch(`${url}${storagePath(file.bucket ?? "library", file.path)}`, {
      method: request.method,
      headers: {
        apikey: key,
        authorization: `Bearer ${token}`,
        // The bytes as stored: the public proxy gzips a recording for a client that accepts it,
        // and its length and any range are then lost on the way through.
        "accept-encoding": "identity",
        ...linkHeaders(file.link),
        ...(ranged ? { range } : {}),
      },
      signal: upstreamAbort.signal,
      cache: "no-store",
    });
  } catch (e) {
    if (request.signal.aborted) return refusal(499);
    if (upstreamAbort.signal.aborted) {
      console.error(`${what}: Storage did not answer in ${HEADERS_MS} ms`);
      return refusal(504, "The file is unavailable. Try again.");
    }
    console.error(`${what}: ${e instanceof Error ? e.message : e}`);
    return refusal(502, "The file is unavailable. Try again.");
  } finally {
    clearTimeout(waiting);
  }

  if (upstream.status === 416) {
    await upstream.body?.cancel();
    return refusal(416, null, {
      "content-range": upstream.headers.get("content-range") ?? "bytes */*",
    });
  }
  if (!upstream.ok) {
    const detail = await errorDetail(upstream.body, abort);
    // Storage answers a missing object, or one the viewer may not read, as not found.
    if (upstream.status === 404 || /not.?found/i.test(detail)) return refusal(404, "Not found");
    console.error(`${what}: Storage ${upstream.status} ${detail.slice(0, 200)}`);
    return refusal(502, "The file is unavailable. Try again.");
  }
  for (const name of ["content-length", "content-range", "last-modified"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Production's Storage sends a whole file without its length. A player seeks only in a file
  // whose length it knows, and the CDN keeps a copy it can serve a byte range of only then, so
  // the whole file says its length from the row.
  if (upstream.status !== 206 && !headers.has("content-length") && file.size !== null)
    headers.set("content-length", String(file.size));
  const body =
    request.method === "HEAD" || !upstream.body ? null : idleBounded(upstream.body, abort);
  return new Response(body, {
    status: upstream.status === 206 ? 206 : 200,
    headers,
  });
}
