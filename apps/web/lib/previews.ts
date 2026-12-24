import "server-only";

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, open, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { promisify } from "node:util";
import { byteRange, etagMatches, refusal } from "./library/files";

/*
 * The small MP4s a messenger plays where a link is posted: a track's (`music/preview-file.ts`) and a
 * clip's (`studio/preview-file.ts`). Each is made when it is asked for. Those asked for last are kept
 * in a temporary folder of this process, since a messenger asks several times over, a range at a time.
 */
const run = promisify(execFile);

/** Messages gives the card and the video together ten megabytes. */
export const ROOM = 9_500_000;
/** The longest any one step may take. */
export const STEP_MS = 60_000;
/** How many are made at once; the rest wait, so a burst of links never takes the server's cores. */
const AT_ONCE = 2;
/** How many are kept, the least lately asked for going first. */
const KEPT = 24;

let folder: Promise<string> | null = null;
const home = () => {
  folder ??= mkdtemp(join(tmpdir(), "ws-previews-"));
  return folder;
};

/** Those made or being made, by key, in the order they were last asked for. */
const kept = new Map<string, Promise<string | null>>();

let making = 0;
const waiting: Array<() => void> = [];
/** Runs a task once fewer than `AT_ONCE` others are running. */
async function inTurn<T>(task: () => Promise<T>): Promise<T> {
  if (making >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else making++;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else making--;
  }
}

/** ffmpeg on files alone, never an address, and never waiting on a keyboard. */
export const ffmpeg = (args: string[]) =>
  run("ffmpeg", ["-v", "error", "-nostdin", "-y", "-protocol_whitelist", "file", ...args], {
    timeout: STEP_MS,
  });

/** How long a file on this server plays, in seconds; NaN where it does not say. */
export async function lengthOf(path: string): Promise<number> {
  const { stdout } = await run(
    "ffprobe",
    [
      ...["-v", "error", "-protocol_whitelist", "file"],
      ...["-show_entries", "format=duration", "-of", "csv=p=0", path],
    ],
    { timeout: STEP_MS },
  );
  return Number.parseFloat(stdout);
}

/**
 * Makes one into a file of its own, given where to put each part of the work, and answers with the
 * finished part, or null where it can have none.
 */
export type Make = (at: (part: string) => string) => Promise<string | null>;

async function made(key: string, make: Make): Promise<string | null> {
  const dir = await home();
  // A name of its own each time, so one let go and made again is never the file being removed.
  const name = `${key}-${randomUUID()}`;
  const parts = new Set<string>();
  const at = (part: string) => {
    const path = join(dir, `${name}.${part}`);
    parts.add(path);
    return path;
  };
  try {
    const draft = await make(at);
    if (!draft) return null;
    // Under its own name only once it is whole.
    const file = join(dir, `${name}.mp4`);
    await rename(draft, file);
    return file;
  } finally {
    await Promise.all([...parts].map((f) => rm(f, { force: true })));
  }
}

/** A preview as a file on this server, made now where it is not kept, or null where it can have none. */
export function previewOf(key: string, make: Make): Promise<string | null> {
  const file = kept.get(key) ?? inTurn(() => made(key, make));
  kept.delete(key);
  kept.set(key, file);
  // One that failed is made again when next asked for.
  file.catch(() => {
    if (kept.get(key) === file) kept.delete(key);
  });
  for (const [old, was] of kept) {
    if (kept.size <= KEPT) break;
    kept.delete(old);
    // A reader partway through it holds it open, and reads to its end.
    was.then((gone) => (gone ? rm(gone, { force: true }) : undefined)).catch(() => {});
  }
  return file;
}

/**
 * Sends a preview whole or a range at a time. `key` is asked before it is made and again after, and
 * is null for what may not be shown, so one taken down or deleted stops here at once. No cache may
 * answer without asking (`no-cache`), or Cloudflare, which keeps an MP4 by its name, would go on
 * playing it.
 */
export async function servePreview(
  request: Request,
  {
    what,
    key,
    file,
  }: {
    what: string;
    key: () => Promise<string | null>;
    file: () => Promise<string | null>;
  },
) {
  const asked = await key();
  if (!asked) return refusal(404, "Not found");
  const etag = `"${asked}"`;
  const headers = new Headers({
    "content-type": "video/mp4",
    "cache-control": "private, no-cache",
    "accept-ranges": "bytes",
    etag,
  });
  if (etagMatches(request.headers.get("if-none-match"), etag))
    return new Response(null, { status: 304, headers });

  let path: string | null;
  try {
    path = await file();
  } catch (error) {
    console.error(`preview ${what}: ${error instanceof Error ? error.message : error}`);
    return refusal(503, "The preview is unavailable. Try again.", { "retry-after": "30" });
  }
  if (!path || (await key()) !== asked) return refusal(404, "Not found");

  // Opened before it is measured, so a preview let go meanwhile is still read to its end.
  const held = await open(path).catch(() => null);
  if (!held) {
    kept.delete(asked);
    return refusal(503, "The preview is unavailable. Try again.", { "retry-after": "1" });
  }
  const { size } = await held.stat();
  const range = request.headers.get("range")?.trim() ?? "";
  const ifRange = request.headers.get("if-range");
  const ranged = range.startsWith("bytes=") && !range.includes(",");
  const part = ranged && (!ifRange || etagMatches(ifRange, etag)) ? byteRange(range, size) : null;
  if (ranged && !ifRange && !part) {
    await held.close();
    return refusal(416, null, { "content-range": `bytes */${size}` });
  }
  const { start, end } = part ?? { start: 0, end: size - 1 };
  headers.set("content-length", String(end - start + 1));
  if (part) headers.set("content-range", `bytes ${start}-${end}/${size}`);
  const status = part ? 206 : 200;
  if (request.method === "HEAD") {
    await held.close();
    return new Response(null, { status, headers });
  }
  const body = Readable.toWeb(held.createReadStream({ start, end }));
  return new Response(body as unknown as ReadableStream<Uint8Array>, { status, headers });
}
