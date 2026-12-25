// Pictures made for what WikiSubmission shows, in the one house look (docs/Rules/artwork.md). Claude
// chooses the scene, by the `artwork-subject` prompt; the look is the `artwork-look` prompt, sent to
// the image model word for word. It knows nothing of what a picture is for: a caller says, and may
// add a palette of its own and a picture the new one should stand beside. A reciter's is the exception:
// one standard picture, filled in for whoever it is of, with no scene chosen.

import { type Picture, paint } from "./elevenlabs.ts";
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

/** Whose voice a reciter's picture shows, by the line of the standard prompt that draws it. */
const FIGURES = { male: "A man", female: "A woman" } as const;
export type ReciterVoice = keyof typeof FIGURES;
export const isReciterVoice = (value: string): value is ReciterVoice =>
  Object.hasOwn(FIGURES, value);

/**
 * The standard picture of a reciter (`artwork-reciter`), filled in for one of them. No scene is
 * chosen: asked for one unlike the rest, each reciter's picture was of something else, and the set
 * was not one. `place` is where the reciter comes among them all, which settles the color.
 */
export function reciterScene(standard: string, voice: ReciterVoice, place: number): string {
  const line = (name: string) => {
    const found = standard.match(new RegExp(`^${name}:[ \\t]*(.+)$`, "m"))?.[1]?.trim();
    if (!found) throw new Error(`The reciter's picture prompt has lost its line for ${name}.`);
    return found;
  };
  const colors = line("Colors")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  const color = colors[place % colors.length] ?? "";
  return standard
    .replace(/^(A man|A woman|Colors):.*$/gm, "")
    .replaceAll("{figure}", line(FIGURES[voice]))
    .replaceAll("{color}", color)
    .trim();
}

/** Whether a scene is the standard one as it stands now, whichever voice and color it was filled with. */
export function isReciterScene(standard: string, scene: string): boolean {
  const colors = standard.match(/^Colors:(.+)$/m)?.[1]?.split(",").length ?? 0;
  return Object.keys(FIGURES).some((voice) =>
    Array.from({ length: colors }, (_, i) =>
      reciterScene(standard, voice as ReciterVoice, i),
    ).includes(scene),
  );
}

/** One more of a set that is one picture: its neighbor is copied, where a cover's is only matched. */
export const paintVersion = (
  scene: string,
  { look, note, beside }: { look: string; note: string; beside: Picture | null },
  painter: Painter = paint,
): Promise<Picture> =>
  painter({
    prompt: [
      scene,
      look,
      beside &&
        "The reference picture is another of this set. Copy its composition exactly: the size, place and angle of the head, the shoulders, the number, width and spacing of the arcs, the plain ground and the hand. Change only the person and the color, as described above.",
      note && `This time, also: ${note}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    aspect: "1:1",
    beside,
  });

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
export const paintScene = (
  scene: string,
  {
    look,
    own = "",
    beside = null,
    aspect = "1:1",
  }: { look: string; own?: string; beside?: Picture | null; aspect?: string },
  painter: Painter = paint,
): Promise<Picture> =>
  painter({ prompt: picturePrompt(scene, look, own, beside !== null), aspect, beside });
