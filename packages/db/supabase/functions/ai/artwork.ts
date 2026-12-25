// Pictures made for what WikiSubmission shows, in the one house look (docs/Rules/artwork.md). Claude
// chooses the scene, by the `artwork-subject` prompt; the look is the `artwork-look` prompt, sent to
// the image model word for word. It knows nothing of what a picture is for: a caller says, and may
// add a palette of its own and a picture the new one should stand beside. A reciter's is the exception:
// one standard picture, filled in for whoever it is of, with no scene chosen.

import { type Picture, paint } from "./elevenlabs.ts";
import { inColors, RECITER_COLORS, trimmed } from "./finish-picture.ts";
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

/** Whose voice a reciter's picture shows, by the line of the standard prompt that lists its people. */
const PEOPLE = { male: "Men", female: "Women" } as const;
export type ReciterVoice = keyof typeof PEOPLE;
export const isReciterVoice = (value: string): value is ReciterVoice =>
  Object.hasOwn(PEOPLE, value);

/** The colors a picture was given, kept at the end of what it shows so the next can take others. */
const COLORED = /\n\nColors: (.+)$/;
const nameOf = (colors: (typeof RECITER_COLORS)[number]) => colors.join(" and ");

/**
 * The standard picture of a reciter (`artwork-reciter`), filled in for one of them: who is seen, what
 * the voice is made of, and its colors. No scene is chosen, since each one then came out as a picture
 * of something else. Each part is given in turn by `place`, where the reciter comes among them all,
 * and by how many were drawn of them before (`own`), so another is never the same again. The lists
 * differ in length, so what comes round together is hundreds away. Colors no other reciter wears
 * (`worn`) come first.
 */
export function reciterPicture(
  standard: string,
  {
    voice,
    place,
    own,
    worn,
  }: { voice: ReciterVoice; place: number; own: string[]; worn: string[] },
) {
  const listed = (name: string) => {
    const found = standard.match(new RegExp(`^${name}:(.*)$`, "m"))?.[1] ?? "";
    const parts = found.split(";").map((part) => part.trim());
    if (parts.some((part) => !part))
      throw new Error(`The reciter's picture prompt has lost its line for ${name}.`);
    return parts;
  };
  const colorsIn = (scenes: string[]) => scenes.flatMap((s) => COLORED.exec(s)?.[1] ?? []);
  const before = colorsIn(own);
  const turn = place + before.length;
  const at = <T>(list: readonly T[], i: number) => list[i % list.length] as T;
  const inTurn = RECITER_COLORS.map((_, i) => at(RECITER_COLORS, place + i));
  const taken = colorsIn(worn);
  const colors =
    inTurn.find((c) => !taken.includes(nameOf(c)) && !before.includes(nameOf(c))) ??
    inTurn.find((c) => !before.includes(nameOf(c))) ??
    at(RECITER_COLORS, turn);
  const scene = standard
    .replace(/^(Men|Women|Voices):.*$/gm, "")
    .replaceAll("{person}", at(listed(PEOPLE[voice]), turn))
    .replaceAll("{voice}", at(listed("Voices"), turn))
    .trim();
  return { scene, colors, subject: `${scene}\n\nColors: ${nameOf(colors)}` };
}

/**
 * A reciter's picture, drawn in gray and given its colors here. It is drawn beside no other: shown one
 * of the set, the image model traced its head and took its color, whatever it was told to change.
 */
export async function paintReciter(
  { scene, colors }: Pick<ReturnType<typeof reciterPicture>, "scene" | "colors">,
  note: string,
  painter: Painter = paint,
): Promise<Picture> {
  const prompt = note ? `${scene}\n\nThis time, also: ${note}` : scene;
  return inColors(trimmed(await painter({ prompt, aspect: "1:1" })), colors);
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
