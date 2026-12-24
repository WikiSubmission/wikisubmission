import "server-only";

import { createWriteStream } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebStream } from "node:stream/web";
import { serverSupabaseEnv } from "../auth/env";
import { drawCard } from "../meta/draw-card";
import { ffmpeg, lengthOf, type Make, previewOf, ROOM, STEP_MS } from "../previews";
import { PREVIEW_LONGEST, type Previewed, previewKey } from "./preview";

/*
 * Makes a track's preview: its card as a still picture and its recording as the sound, in one MP4.
 * A few seconds of the picture are encoded and repeated without encoding them again, so it takes as
 * long as the sound does, a second or two for a song. The sound is always AAC: Apple's player opens
 * an MP4 with an MP3 inside and plays it silent.
 */

/** The still: its seconds, and its frames a second, both as few as players seek well in. */
const STILL = { seconds: 30, rate: 10 } as const;
/** The rates the sound may take, the best that fits first, in thousands of bits a second. */
const RATES = [160, 128, 96, 64] as const;

const make =
  (track: Previewed): Make =>
  async (at) => {
    const parts = { card: at("card.jpg"), sound: at("sound"), still: at("still.mp4") };
    const draft = at("draft.mp4");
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
    const length = await lengthOf(parts.sound);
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
    return draft;
  };

/** A track's preview as a file on this server, or null where it can have none. */
export const previewFile = (track: Previewed) => previewOf(previewKey(track), make(track));
