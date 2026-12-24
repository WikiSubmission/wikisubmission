import "server-only";

import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebStream } from "node:stream/web";
import { keptBody } from "../library/kept";
import { ffmpeg, lengthOf, type Make, previewOf, ROOM, STEP_MS } from "../previews";
import { BUCKET, type StudioFile } from "./index";
import { previewKey, previewSeconds, previewSize } from "./preview";

/** What the card may take of the room the two share. */
const CARD = 300_000;
/** The sound, and the most the picture takes, in bits a second. */
const SOUND = 96_000;
const PICTURE = 1_800_000;

/** A clip as H.264 and AAC, which every messenger plays, small enough for the strictest of them. */
const make =
  (file: StudioFile): Make =>
  async (at) => {
    const size = previewSize(file);
    if (!size) return null;
    const source = at("source");
    const body = await keptBody(
      BUCKET,
      file.id,
      AbortSignal.timeout(STEP_MS),
      `studio preview ${file.id}`,
    );
    await pipeline(
      Readable.fromWeb(body as unknown as WebStream<Uint8Array>),
      createWriteStream(source),
    );
    const length = Math.min(await lengthOf(source), previewSeconds(file));
    if (!(length > 0)) return null;
    // A little under what fits, for what the file says of itself.
    const rate = Math.min(PICTURE, Math.floor(((ROOM - CARD) * 8 * 0.92) / length) - SOUND);
    const draft = at("draft.mp4");
    await ffmpeg([
      ...["-threads", "2", "-i", source, "-t", String(length)],
      ...["-map", "0:v:0", "-map", "0:a:0?", "-threads", "2"],
      ...["-vf", `scale=${size.width}:${size.height},setsar=1`, "-fpsmax", "30"],
      ...["-c:v", "libx264", "-preset", "veryfast", "-profile:v", "high", "-pix_fmt", "yuv420p"],
      ...["-crf", "23", "-maxrate", String(rate), "-bufsize", String(rate * 2)],
      ...["-c:a", "aac", "-b:a", String(SOUND), "-ac", "2", "-ar", "48000"],
      ...["-movflags", "+faststart", "-map_metadata", "-1", draft],
    ]);
    return draft;
  };

/** A clip's preview as a file on this server, or null where it can have none. */
export const previewFile = (file: StudioFile) => previewOf(previewKey(file), make(file));
