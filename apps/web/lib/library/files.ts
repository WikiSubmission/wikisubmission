import { LIBRARY_MEDIA, libraryMedia, type Row } from "@ws/db";

/**
 * How the site serves a kept Library file at /library/file/<code>, as pure rules the route applies:
 * its name, type, disposition, cache policy and validator. The route streams the bytes; these say
 * what to call them.
 */

/** How long a browser or the edge keeps a public file before asking whether it changed, in seconds. */
const PUBLIC_FILE_SECONDS = 300;

/** A file's address in Storage's object API, each segment encoded, the slashes between kept. */
export const storagePath = (bucket: string, path: string) =>
  `/storage/v1/object/authenticated/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;

/**
 * The name a download is saved under: the work's title with the file's own extension, never
 * "Stored copy" with none. Characters a header or a file system would trip on become underscores.
 */
export function fileName(
  title: string | null | undefined,
  label: string | null | undefined,
  mediaType: string | null,
  path: string,
) {
  const ext = libraryMedia(mediaType)?.ext ?? path.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? "";
  const base = [...(title || label || "file")]
    .map((c) => (c < " " || '"\\/'.includes(c) ? "_" : c))
    .join("");
  return !ext || base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`;
}

/** A kept file's address at its shortest, to show and to copy: its row's code alone. */
export const fileAddress = (
  file: Pick<Row<"library_resources">, "code">,
  /** An unlisted work's id, which its page's address stands for. */
  link?: string,
) => `/library/file/${file.code}${link ? `?link=${link}` : ""}`;

/**
 * A kept file's address as a button opens it: its row's code, then its name as the download is saved, so a browser's
 * tab, its viewer and its history call the file by the work's title rather than by the code. The
 * route reads the code alone. `download` asks to save it rather than show it.
 */
export function fileHref(
  file: Pick<Row<"library_resources">, "code" | "label" | "media_type" | "storage_path">,
  title: string | null | undefined,
  download = false,
  /** An unlisted work's id, which its page's address stands for. */
  link?: string,
) {
  const name = encodeURIComponent(
    fileName(title, file.label, file.media_type, file.storage_path ?? ""),
  );
  const query = [download ? "download" : "", link ? `link=${link}` : ""].filter(Boolean).join("&");
  return `/library/file/${file.code}/${name}${query ? `?${query}` : ""}`;
}

/**
 * The type the response declares and whether a browser may show it in place. Only a type the
 * Library keeps is shown; anything else (a row from before the check) is saved as bytes.
 */
export function fileType(mediaType: string | null) {
  const known = libraryMedia(mediaType);
  if (!known || !mediaType) return { type: "application/octet-stream", inline: false };
  return {
    type: mediaType.startsWith("text/") ? `${mediaType}; charset=utf-8` : mediaType,
    inline: true,
  };
}

export const fileDisposition = (name: string, inline: boolean) =>
  `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`;

/**
 * A public work's file is the same for everyone, so a browser and the edge may keep it; a newer
 * file can take its place at its address, so they ask again after five minutes, which the hash
 * answers with a 304 while it is the same. Those minutes are also how long a work made private
 * stays reachable from a cache. Anything else is the viewer's alone.
 */
export const fileCache = (isPublic: boolean) =>
  isPublic ? `public, max-age=${PUBLIC_FILE_SECONDS}` : "private, no-store";

/**
 * A refusal or a failure from a file or captions route. Never kept by a browser or a cache, so a
 * file that becomes readable, or a Storage outage that ends, is asked about again.
 */
export const refusal = (status: number, body: string | null = null, headers?: HeadersInit) => {
  const all = new Headers(headers);
  all.set("cache-control", "private, no-store");
  return new Response(body, { status, headers: all });
};

/** The validator for a file, from the SHA-256 it is kept under; null when none was recorded. */
export const fileEtag = (hash: string | null) => (hash ? `"${hash}"` : null);

/** Whether an If-None-Match or If-Range header names this validator. */
export function etagMatches(header: string | null, etag: string | null) {
  if (!header || !etag) return false;
  if (header.trim() === "*") return true;
  return header.split(",").some((tag) => tag.trim().replace(/^W\//, "") === etag);
}

/** Whether a single byte range (`bytes=0-99`, `bytes=100-`, `bytes=-100`) falls inside a file. */
export function satisfiable(range: string, size: number) {
  const [, start, end] = range.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (start === undefined) return false;
  if (start === "") return Number(end) > 0 && size > 0;
  return Number(start) < size && (end === "" || Number(end) >= Number(start));
}

/** The most a link's file may be for the site to host a copy in one request: what the edge carries. */
export const HOST_LIMIT = 95 * 1024 * 1024;

/**
 * Whether a link points at a file the Library could host a copy of, and what it would be: an
 * https address on a public host (never an address literal, a local or a private name, which
 * the server must not be sent to fetch) whose path ends in a kept kind of file. A page, a
 * YouTube watch address or a bare host answers null; a recording on YouTube is hosted from the
 * command line, which knows how to fetch it.
 */
/** The hosts a recording lives on, whose watch addresses `pnpm db library:media` can fetch. */
const VIDEO_HOSTS = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i;

/**
 * The kind a link is by its address, where the address says: a YouTube page is a recording's
 * video, not a page, so a link added to a work lands as the kind the media run looks for.
 * Null where the address says nothing, and the kind chosen stands.
 */
export function linkKindFor(url: string): "video" | null {
  try {
    return VIDEO_HOSTS.test(new URL(url).hostname) ? "video" : null;
  } catch {
    return null;
  }
}

export function linkHostable(url: string | null | undefined) {
  let at: URL;
  try {
    at = new URL(url ?? "");
  } catch {
    return null;
  }
  if (at.protocol !== "https:" || at.username || at.password) return null;
  const host = at.hostname.toLowerCase();
  if (
    !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ||
    /^\d+(\.\d+){3}$/.test(host) ||
    /\.(localhost|local|internal|lan|home|test)$/.test(host)
  )
    return null;
  const ext = at.pathname.match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toLowerCase() ?? "";
  const found = Object.entries(LIBRARY_MEDIA).find(([, m]) => m.ext === ext);
  if (!found) return null;
  const [media, m] = found;
  const name = decodeURIComponent(at.pathname.split("/").pop() ?? "") || `file.${ext}`;
  return { media, ext, kind: m.kind, name };
}

/** The day a contributor asked for a work's recording to be hosted, from the work's meta, or none. */
export function hostRequestedOn(meta: unknown): string | null {
  const at =
    meta && typeof meta === "object" ? (meta as { host_requested?: unknown }).host_requested : null;
  return typeof at === "string" && at ? at : null;
}

/** How much of a refusal's body is read, and for how long, to tell a missing file from a failure. */
const ERROR_BYTES = 4096;
const ERROR_MS = 5_000;

/**
 * The start of an error's body, for the log and to read "not found" in it: at most `ERROR_BYTES`
 * within `ERROR_MS`, the rest cancelled, so a stalled or a huge body never holds the request or
 * fills memory for the 200 characters logged.
 */
export async function errorDetail(body: ReadableStream<Uint8Array> | null, abort: () => void) {
  if (!body) return "";
  const reader = body.getReader();
  const stalled = setTimeout(abort, ERROR_MS);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < ERROR_BYTES) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
  } catch {
    // Cut off or failed: what came is enough to log.
  } finally {
    clearTimeout(stalled);
    void reader.cancel().catch(() => undefined);
  }
  const bytes = new Uint8Array(Math.min(size, ERROR_BYTES));
  let at = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, bytes.length - at);
    bytes.set(part, at);
    at += part.byteLength;
    if (at >= bytes.length) break;
  }
  return new TextDecoder().decode(bytes);
}

/** The bytes a range names in a file, first and last, or null for one that falls outside it. */
export function byteRange(range: string, size: number): { start: number; end: number } | null {
  if (!satisfiable(range, size)) return null;
  const [, from = "", to = ""] = /^bytes=(\d*)-(\d*)$/.exec(range) ?? [];
  if (from === "") return { start: Math.max(0, size - Number(to)), end: size - 1 };
  return { start: Number(from), end: to === "" ? size - 1 : Math.min(Number(to), size - 1) };
}
