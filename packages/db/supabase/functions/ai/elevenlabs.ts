// The one client for ElevenLabs: a plan in and a recording out, or words in and a picture out. It
// knows nothing of what either is for. The key is ELEVENLABS_API_KEY; without it nothing here is
// asked (studio/runner.ts).

import { encodeBase64 } from "@std/encoding/base64";
import { env } from "../_shared/env.ts";
import { warn } from "../_shared/log.ts";
import type { Plan } from "./studio/score.ts";

/** Always named: a request that names none is played by a model ElevenLabs is retiring. */
export const MUSIC_MODEL = "music_v2_5";
/** 192 kilobits a second, constant, so a file's size says its length. */
const FORMAT = "mp3_48000_192";
const BYTES_A_SECOND = 24_000;
/** A ten-minute piece takes minutes to make; past this it is not coming. */
const LIMIT_MS = 600_000;

export interface Recording {
  audio: Uint8Array;
  seconds: number;
  /** ElevenLabs' id of the copy it keeps, which mending and references need; null if it gave none. */
  song: string | null;
}

/** A refusal ElevenLabs answered with: nothing was made, so nothing is counted. */
export class Refused extends Error {}

export const elevenLabsKey = () => env("ELEVENLABS_API_KEY", "optional");

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What ElevenLabs said went wrong, in a line, with the wording it suggests instead. */
export function refusalIn(status: number, body: string): string {
  let detail: unknown;
  try {
    detail = (JSON.parse(body) as { detail?: unknown }).detail;
  } catch {
    // Not JSON: a proxy's page.
  }
  if (Array.isArray(detail)) {
    const first = detail[0] as { loc?: unknown[]; msg?: string } | undefined;
    return `ElevenLabs refused: ${first?.loc?.join(".") ?? ""} ${first?.msg ?? ""}`.trim();
  }
  const d = (detail ?? {}) as { status?: string; message?: string; data?: unknown };
  const said = typeof detail === "string" ? detail : (d.message ?? d.status ?? `status ${status}`);
  const instead = d.data ? ` It suggests: ${JSON.stringify(d.data).slice(0, 1500)}` : "";
  return `ElevenLabs refused: ${said}${instead}`;
}

/** Plays a plan and keeps a copy there, so a section can be made again. A busy answer waits its turn. */
export async function compose(
  plan: Plan,
  { send = fetch, wait = 10_000 }: { send?: typeof fetch; wait?: number } = {},
): Promise<Recording> {
  for (let attempt = 0; ; attempt++) {
    const res = await send(`https://api.elevenlabs.io/v1/music?output_format=${FORMAT}`, {
      method: "POST",
      headers: { "xi-api-key": elevenLabsKey() ?? "", "content-type": "application/json" },
      body: JSON.stringify({
        model_id: MUSIC_MODEL,
        composition_plan: plan,
        store_for_inpainting: true,
      }),
      signal: AbortSignal.timeout(LIMIT_MS),
    });
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 429 && attempt < 3) {
        await pause(wait * 2 ** attempt);
        continue;
      }
      // A failure on their side may have made the music and lost it, so only a refusal is free.
      const why = refusalIn(res.status, body);
      throw res.status < 500 ? new Refused(why) : new Error(why);
    }
    const audio = new Uint8Array(await res.arrayBuffer());
    if (audio.length < BYTES_A_SECOND) throw new Error("ElevenLabs answered with no music.");
    // Their documentation says the id is in the headers without naming the header.
    const song = [...res.headers].find(([name]) => /^(x-)?song[-_]?id$/iu.test(name))?.[1] ?? null;
    if (!song) warn("elevenlabs: no song id in the headers", [...res.headers.keys()].join(", "));
    return { audio, seconds: Math.round((audio.length / BYTES_A_SECOND) * 10) / 10, song };
  }
}

/** Always named, as with the music. It draws from reference pictures, which keeps a set alike. */
export const PICTURE_MODEL = "gemini-3.1-flash-image";
/** A picture takes seconds, a busy one a few minutes; past this it is not coming. */
const PICTURE_LIMIT_MS = 300_000;

export interface Picture {
  bytes: Uint8Array;
  type: string;
}

/** Draws one picture from words, and beside another where one is given. */
export async function paint(
  { prompt, aspect, beside }: { prompt: string; aspect: string; beside?: Picture | null },
  { send = fetch, wait = 3000 }: { send?: typeof fetch; wait?: number } = {},
): Promise<Picture> {
  const url = "https://api.elevenlabs.io/v1/flows/image";
  const headers = { "xi-api-key": elevenLabsKey() ?? "", "content-type": "application/json" };
  const until = Date.now() + PICTURE_LIMIT_MS;
  const ask = async (address: string, init: RequestInit) => {
    for (let attempt = 0; ; attempt++) {
      const res = await send(address, { ...init, headers, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return (await res.json()) as Record<string, string | undefined>;
      const body = await res.text();
      if (res.status !== 429 || attempt >= 3) throw new Refused(refusalIn(res.status, body));
      await pause(wait * 2 ** attempt);
    }
  };
  let made = await ask(url, {
    method: "POST",
    body: JSON.stringify({
      model_id: PICTURE_MODEL,
      prompt,
      aspect_ratio: aspect,
      resolution: "1K",
      ...(beside
        ? {
            images: [
              {
                type: "inline_base64",
                content_base64: encodeBase64(beside.bytes),
                mime_type: beside.type,
              },
            ],
          }
        : {}),
    }),
  });
  while (made.status === "pending" || made.status === "generating") {
    if (Date.now() > until) throw new Error("ElevenLabs did not finish the picture in time.");
    await pause(wait);
    made = await ask(`${url}/${made.id}`, { method: "GET" });
  }
  if (made.status !== "completed" || !made.content_url)
    throw new Refused(
      `ElevenLabs drew nothing: ${made.error_message ?? made.failure_reason ?? made.status}`,
    );
  const file = await send(made.content_url, { signal: AbortSignal.timeout(60_000) });
  if (!file.ok) throw new Error(`The picture could not be fetched: status ${file.status}`);
  return {
    bytes: new Uint8Array(await file.arrayBuffer()),
    type: made.content_mime_type ?? "image/png",
  };
}
