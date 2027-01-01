import { decodeBase64 } from "@std/encoding/base64";
import { env } from "../_shared/env.ts";
import { ask, readJson, type Tally, WRITER } from "./write/common.ts";

export const PICTURE_MODEL = "gpt-image-2.6-sunburst";

export interface Picture {
  bytes: Uint8Array;
  type: string;
}

export async function paint({ prompt }: { prompt: string }, send = fetch): Promise<Picture> {
  const response = await send("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env("OPENAI_API_KEY")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: PICTURE_MODEL,
      prompt,
      size: "1024x1024",
      quality: "high",
      output_format: "jpeg",
    }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!response.ok) throw new Error(`OpenAI could not draw the cover (status ${response.status}).`);
  const result = await response.json();
  const image = result.data?.[0]?.b64_json;
  if (!image) throw new Error("OpenAI returned no cover.");
  return { bytes: decodeBase64(image), type: "image/jpeg" };
}

export type Painter = typeof paint;

/** The scene to paint, for what the picture is for, unlike the scenes already drawn. */
export async function sceneFor(
  instructions: string,
  { about, note, drawn }: { about: string; note: string; drawn: string[] },
  tally: Tally,
  claude: typeof ask = ask,
): Promise<string> {
  const prompt = [
    instructions,
    `What the picture is for\n${about.trim()}`,
    drawn.length ? `Already drawn, so choose another scene\n- ${drawn.join("\n- ")}` : "",
    note ? `This time, also: ${note}` : "",
    "The reply is the scene as JSON, in English.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const answer = await claude(
    {
      model: WRITER,
      max_tokens: 4000,
      thinking: { type: "adaptive" },
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["scene"],
            properties: { scene: { type: "string" } },
          },
        },
      },
      messages: [{ role: "user", content: prompt }],
    },
    tally,
  );
  const scene = String((readJson(answer.text) as { scene?: unknown }).scene ?? "").trim();
  if (!scene) throw new Error("Claude gave no scene to paint.");
  return scene.slice(0, 1200);
}

/** The scene, in the look every cover shares. */
export const paintScene = (
  scene: string,
  look: string,
  painter: Painter = paint,
): Promise<Picture> => painter({ prompt: [scene, look].filter(Boolean).join("\n\n") });
