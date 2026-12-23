import "server-only";

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebStream } from "node:stream/web";
import { promisify } from "node:util";
import { serverSupabaseEnv } from "../auth/env";
import { drawCard } from "../meta/draw-card";
import { PREVIEW_LONGEST, type Previewed, previewKey } from "./preview";

/*
 * Makes a track's preview: its card as a still picture and its recording as the sound, in one MP4.
 * A few seconds of the picture are encoded and repeated without encoding them again, so it takes as
 * long as the sound does, a second or two for a song. The sound is always AAC: Apple's player opens
 * an MP4 with an MP3 inside and plays it silent. Those made last are kept in a temporary folder of
 * this process, since a messenger asks for one several times over, a range at a time.
 */
const run = promisify(execFile);

/** Messages gives the card and the video together ten megabytes. */
const ROOM = 9_500_000;
/** The still: its seconds, and its frames a second, both as few as players seek well in. */
const STILL = { seconds: 30, rate: 10 } as const;
/** The rates the sound may take, the best that fits first, in thousands of bits a second. */
const RATES = [160, 128, 96, 64] as const;
/** How many are made at once; the rest wait, so a burst of links never takes the server's cores. */
const AT_ONCE = 2;
/** How many are kept, the least lately asked for going first. */
const KEPT = 24;
/** The longest any one step may take. */
const STEP_MS = 60_000;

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
const ffmpeg = (args: string[]) =>
  run("ffmpeg", ["-v", "error", "-nostdin", "-y", "-protocol_whitelist", "file", ...args], {
    timeout: STEP_MS,
  });

async function make(track: Previewed, key: string): Promise<string | null> {
  const dir = await home();
  // A name of its own each time, so one let go and made again is never the file being removed.
  const name = `${key}-${randomUUID()}`;
  const at = (part: string) => join(dir, `${name}.${part}`);
  const parts = { card: at("card.jpg"), sound: at("sound"), still: at("still.mp4") };
  const draft = at("draft.mp4");
  try {
    // By the private network where there is one, as the Library's files are read.
    const recording = `${serverSupabaseEnv().url}${new URL(track.src).pathname}`;
    const [card] = await Promise.all([
      drawCard({ kind: "track", slug: track.slug }),
      fetch(recording, { signal: AbortSignal.timeout(STEP_MS), cache: "no-store" }).then(
        async (answer) => {
          if (!answer.ok || !answer.body)
            throw new Error(`the recording answered ${answer.status}`);
          await pipeline(
            Readable.fromWeb(answer.body as WebStream<Uint8Array>),
            createWriteStream(parts.sound),
          );
        },
      ),
    ]);
    if (!card) return null;
    await writeFile(parts.card, card);
    const probed = await run(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", parts.sound],
      { timeout: STEP_MS },
    );
    const length = Number(probed.stdout.trim());
    // The row's length is what the dashboard was told; the file's own is what must fit.
    if (!(length > 0 && length <= PREVIEW_LONGEST + 1)) return null;
    await ffmpeg([
      ...["-loop", "1", "-framerate", String(STILL.rate), "-i", parts.card],
      ...["-t", String(STILL.seconds), "-threads", "2"],
      ...["-c:v", "libx264", "-preset", "veryfast", "-profile:v", "high", "-tune", "stillimage"],
      ...["-crf", "20", "-bf", "0", "-g", String(STILL.seconds * STILL.rate)],
      ...["-vf", "scale=out_color_matrix=bt709:out_range=tv", "-pix_fmt", "yuv420p"],
      ...["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"],
      parts.still,
    ]);
    const picture = (await stat(parts.still)).size * Math.ceil(length / STILL.seconds);
    const left = ROOM - card.byteLength - picture;
    // A little over the rate, for what the file says of itself.
    const rate = RATES.find((k) => (k * 1050 * length) / 8 < left);
    if (!rate) return null;
    await ffmpeg([
      ...["-stream_loop", "-1", "-i", parts.still, "-i", parts.sound],
      ...["-map", "0:v:0", "-map", "1:a:0", "-t", String(length), "-c:v", "copy"],
      ...["-c:a", "aac", "-aac_coder", "fast", "-b:a", `${rate}k`, "-ac", "2", "-ar", "48000"],
      ...["-movflags", "+faststart", "-map_metadata", "-1", draft],
    ]);
    // Under its own name only once it is whole.
    const file = at("mp4");
    await rename(draft, file);
    return file;
  } finally {
    await Promise.all([...Object.values(parts), draft].map((f) => rm(f, { force: true })));
  }
}

/** A track's preview as a file on this server, made now where it is not kept, or null where it can have none. */
export function previewFile(track: Previewed): Promise<string | null> {
  const key = previewKey(track);
  const file = kept.get(key) ?? inTurn(() => make(track, key));
  kept.delete(key);
  kept.set(key, file);
  // One that failed is made again when next asked for.
  file.catch(() => {
    if (kept.get(key) === file) kept.delete(key);
  });
  for (const [old, made] of kept) {
    if (kept.size <= KEPT) break;
    kept.delete(old);
    // A reader partway through it holds it open, and reads to its end.
    made.then((gone) => (gone ? rm(gone, { force: true }) : undefined)).catch(() => {});
  }
  return file;
}

/** Lets a kept preview go, for one whose file is no longer there. */
export const forgetPreview = (track: Previewed) => kept.delete(previewKey(track));
