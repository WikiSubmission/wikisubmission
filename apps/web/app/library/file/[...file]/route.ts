import { isUuid } from "@ws/db";
import { serverSupabaseEnv } from "../../../../lib/auth/env";
import { authClient, bearerClient, bearerToken } from "../../../../lib/auth/server";
import {
  errorDetail,
  etagMatches,
  fileCache,
  fileDisposition,
  fileEtag,
  fileName,
  fileType,
  refusal,
  satisfiable,
  storagePath,
} from "../../../../lib/library/files";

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
 * A kept file, shown in the browser (a PDF in its viewer, a recording in its player) unless
 * `?download` asks to save it. The address is the row's id, then the file's name (`fileHref`
 * writes it, so a tab and a viewer call the file by its title); only the id is read. The work's
 * policy is checked on every request, as the viewer (the browser's session, or the app's token
 * as it sends it): the row and the Storage object each answer only if the viewer may read them. The bytes stream from Storage as they arrive, a byte range at
 * a time when the browser asks for one, so a long book opens on its first page and a recording
 * seeks.
 */
async function serve(request: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const [resource = ""] = (await params).file;
  if (!isUuid(resource)) return refusal(404, "Not found");
  const bearer = bearerClient(request);
  const db = bearer ?? (await authClient());
  const { data: r, error } = await db
    .from("library_resources")
    .select("storage_path,media_type,label,file_hash,size_bytes,library_works(title,status,access)")
    .eq("id", resource)
    .maybeSingle();
  if (error) {
    // A token Auth no longer takes (the app's, expired) is the asker's to renew, not an outage.
    if (bearer && error.code?.startsWith("PGRST3")) return refusal(401, "Sign in again.");
    console.error(`library file ${resource}: ${error.message}`);
    return refusal(503, "The Library is unavailable. Try again.");
  }
  if (!r?.storage_path) return refusal(404, "Not found");

  const work = r.library_works;
  const etag = fileEtag(r.file_hash);
  const { type, inline } = fileType(r.media_type);
  const download = new URL(request.url).searchParams.has("download");
  const headers = new Headers({
    "content-type": type,
    "content-disposition": fileDisposition(
      fileName(work?.title, r.label, r.media_type, r.storage_path),
      inline && !download,
    ),
    "cache-control": fileCache(work?.status === "published" && work.access === "public"),
    "accept-ranges": "bytes",
  });
  if (etag) headers.set("etag", etag);
  if (etagMatches(request.headers.get("if-none-match"), etag))
    return new Response(null, { status: 304, headers });

  // A range asked of an older copy than this one would splice two files; it gets the whole file.
  const range = request.headers.get("range")?.trim() ?? "";
  const ifRange = request.headers.get("if-range");
  const ranged = RANGE.test(range) && (!ifRange || etagMatches(ifRange, etag));
  // Production's Storage fails a range past the end rather than refusing it, so it is refused here.
  if (ranged && r.size_bytes !== null && !satisfiable(range, r.size_bytes))
    return refusal(416, null, { "content-range": `bytes */${r.size_bytes}` });

  // By the private network where there is one, so the bytes skip the public proxy and Cloudflare.
  const { url, key } = serverSupabaseEnv();
  const token =
    bearerToken(request) ?? (await db.auth.getSession()).data.session?.access_token ?? key;
  // The client's leaving ends the upstream request, and so does Storage's silence: past
  // `HEADERS_MS` before it answers, or `IDLE_MS` between pieces (`idleBounded`).
  const upstreamAbort = new AbortController();
  const abort = () => upstreamAbort.abort();
  request.signal.addEventListener("abort", abort, { once: true });
  const waiting = setTimeout(abort, HEADERS_MS);
  let upstream: Response;
  try {
    upstream = await fetch(`${url}${storagePath("library", r.storage_path)}`, {
      method: request.method,
      headers: {
        apikey: key,
        authorization: `Bearer ${token}`,
        // The bytes as stored: the public proxy gzips a recording for a client that accepts it,
        // and its length and any range are then lost on the way through.
        "accept-encoding": "identity",
        ...(ranged ? { range } : {}),
      },
      signal: upstreamAbort.signal,
      cache: "no-store",
    });
  } catch (e) {
    if (request.signal.aborted) return refusal(499);
    if (upstreamAbort.signal.aborted) {
      console.error(`library file ${resource}: Storage did not answer in ${HEADERS_MS} ms`);
      return refusal(504, "The file is unavailable. Try again.");
    }
    console.error(`library file ${resource}: ${e instanceof Error ? e.message : e}`);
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
    console.error(`library file ${resource}: Storage ${upstream.status} ${detail.slice(0, 200)}`);
    return refusal(502, "The file is unavailable. Try again.");
  }
  for (const name of ["content-length", "content-range", "last-modified"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Production's Storage sends a whole file without its length. A player seeks only in a file
  // whose length it knows, and the CDN keeps a copy it can serve a byte range of only then, so
  // the whole file says its length from the row.
  if (upstream.status !== 206 && !headers.has("content-length") && r.size_bytes !== null)
    headers.set("content-length", String(r.size_bytes));
  const body =
    request.method === "HEAD" || !upstream.body ? null : idleBounded(upstream.body, abort);
  return new Response(body, {
    status: upstream.status === 206 ? 206 : 200,
    headers,
  });
}

export const GET = serve;
export const HEAD = serve;
