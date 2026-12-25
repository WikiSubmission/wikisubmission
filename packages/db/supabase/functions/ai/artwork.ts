// Pictures made for what WikiSubmission shows, in the one house look (docs/Rules/artwork.md). Claude
// chooses the scene, by the `artwork-subject` prompt; the look is the `artwork-look` prompt, sent to
// the image model word for word. It knows nothing of what a picture is for: a caller says, and may
// add a palette of its own and a picture the new one should stand beside.

import { type Picture, paint } from "./elevenlabs.ts";
import { trimmed } from "./finish-picture.ts";
import { ask, readJson, type Tally, WRITER } from "./write/common.ts";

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

/** What the image model is asked: the scene, the house look, the set's own, and its neighbor. */
export const picturePrompt = (scene: string, look: string, own: string, beside: boolean) =>
  [
    scene,
    look,
    own && `The palette, light and materials of this set: ${own}`,
    beside &&
      "The reference picture is from the same set. Match its hand, materials, palette and light, and paint an entirely different scene.",
  ]
    .filter(Boolean)
    .join("\n\n");

/** A scene painted in the house look, square unless another shape is asked for. */
export const paintScene = async (
  scene: string,
  {
    look,
    own = "",
    beside = null,
    aspect = "1:1",
  }: { look: string; own?: string; beside?: Picture | null; aspect?: string },
  painter: Painter = paint,
): Promise<Picture> =>
  trimmed(
    await painter({ prompt: picturePrompt(scene, look, own, beside !== null), aspect, beside }),
  );
