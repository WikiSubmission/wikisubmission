// The dashboard's Graphics tool: a developer names a kind of image and a topic, and gets back one
// image drawn by OpenAI's image model from the prompts in graphics_prompts. The prompt sent is the
// kind's chain from the house prompt down, then the topic, so every kind shares the house's bias
// and adds only what its use needs. Before drawing, OpenAI's text model, as art director, reads the
// whole topic and the maker's creative direction and writes the subject ({concept}), so topics
// about one thing still give distinct pictures. The direction also reaches the image model after
// the composed scene, keeping its concrete details influential. A tool may ask for full-color
// subjects on a transparent ground: the model is told to leave the background out, and the
// kind's `<kind>-transparent` prompt is added last.
//
// Every picture is saved here, by the service, the moment it is drawn: stored in the public
// artwork bucket as graphics/<topic>[-transparent][-v<n>].<ext> and its path recorded on the run, so it has a
// public link with no step for anyone to take. The browser never saves anything, so a closed tab
// or a deploy between loading the page and a click cannot lose or strand a picture. A developer
// removes a picture through the `image-remove` task, which deletes the file and the run. The key is
// OPENAI_API_KEY; OPENAI_IMAGE_MODEL and OPENAI_MODEL override the two models. Claude may draw an
// SVG instead (AI_DRAW_MODEL, ai/models.ts), reserving its tokens as an answer does.

import { encodeBase64 } from "@std/encoding/base64";
import {
  briefIdOf,
  DEFAULT_IMAGE_ENGINE,
  DEFAULT_TONE,
  type ImageEngine,
  type ImageInput,
  type ImageResult,
  MAX_CONTEXT,
  MAX_TOPIC,
  slug,
  TONE_PREFIX,
  transparentIdOf,
} from "../_shared/contract/index.ts";
import { env } from "../_shared/env.ts";
import { isUuid } from "../_shared/ids.ts";
import { warn } from "../_shared/log.ts";
import { openaiModel } from "../_shared/models.ts";
import type { Database } from "../_shared/types.gen.ts";
import { claude, Spending } from "./claude.ts";
import { AiError } from "./errors.ts";
import { serviceDb } from "./library/db.ts";
import { drawModel } from "./models.ts";
import type { Caller } from "./tasks.ts";

type Prompt = Pick<
  Database["public"]["Tables"]["graphics_prompts"]["Row"],
  "id" | "parent_id" | "body" | "size"
>;

/** The image model can take a minute or two at high quality. */
const TIMEOUT_MS = 180_000;
const TOPIC = "{topic}";
/** Where the art director's scene for this topic goes, written fresh each run. */
const CONCEPT = "{concept}";
/**
 * The art director's brief for a kind: its own row, `<kind>-brief`, whose body tells the text
 * model how to turn a topic into a scene (a section graphic is directed differently from a card).
 * A kind without one is drawn from the plain scene; the shared `concept-brief` it once fell back
 * to is no longer read, since every kind has its own.
 */
export function briefFor(prompts: Array<Pick<Prompt, "id" | "body">>, kind: string) {
  return prompts.find((p) => p.id === briefIdOf(kind))?.body.trim();
}
/** What stands for the scene when no director answers: the whole topic, as one clear subject. */
const PLAIN_CONCEPT = (topic: string) =>
  `A clear, specific scene that expresses ${topic}, with the subject, setting, action, and visual hierarchy all serving that idea.`;
const DIRECTOR_MS = 30_000;

/** Reads `{ prompt, topic }`: a variant id and short name, with palette and direction optional. */
export function readImageInput(body: unknown): ImageInput {
  const b = (body ?? {}) as {
    prompt?: unknown;
    topic?: unknown;
    tone?: unknown;
    context?: unknown;
    transparent?: unknown;
    engine?: unknown;
  };
  const prompt = typeof b.prompt === "string" ? b.prompt.trim() : "";
  const topic = typeof b.topic === "string" ? b.topic.trim().replace(/\s+/g, " ") : "";
  if (!/^[a-z][a-z0-9-]*$/.test(prompt)) {
    throw new AiError("input", "prompt is required");
  }
  if (!topic) throw new AiError("input", "topic is required");
  if (topic.length > MAX_TOPIC) {
    throw new AiError("input", `a topic is ${MAX_TOPIC} characters at most`);
  }
  const tone = typeof b.tone === "string" ? b.tone.trim() : "";
  if (tone && !/^[a-z][a-z0-9-]*$/.test(tone)) throw new AiError("input", "tone is a name");
  const context = typeof b.context === "string" ? b.context.trim().replace(/\s+/g, " ") : "";
  if (context.length > MAX_CONTEXT) {
    throw new AiError("input", `the creative direction is ${MAX_CONTEXT} characters at most`);
  }
  const engine = b.engine === undefined ? undefined : b.engine;
  if (engine !== undefined && engine !== "openai" && engine !== "claude" && engine !== "canva") {
    throw new AiError("input", "engine is openai, claude or canva");
  }
  return {
    prompt,
    topic,
    ...(tone ? { tone } : {}),
    ...(context ? { context } : {}),
    ...(b.transparent === true ? { transparent: true } : {}),
    ...(engine ? { engine: engine as ImageEngine } : {}),
  };
}

/**
 * A drawing of this size costs a few tens of cents: in the painting's range, so Claude is chosen
 * for what an SVG is (ink alone, scaling without loss), not for its price. The model is
 * `drawModel` in models.ts.
 */
const SVG_MAX_TOKENS = 48_000;

/** How long Claude may take over a drawing: a dense plate is tens of thousands of tokens. */
const SVG_MS = 300_000;
/** The longest SVG kept, in characters: a drawing, not a document. */
const MAX_SVG = 200_000;

/**
 * What Claude is told when it draws: the prompt is a painter's, so it says how the painting
 * becomes a drawing. One SVG element and nothing else; black ink alone on nothing, so a dark
 * page can invert it as it inverts every ink graphic; the page's own proportion; and nothing an
 * SVG can carry that a page must not run or fetch.
 */
export const SVG_SYSTEM = `You are a master engraver who works in SVG, and your plates are mistaken for scans of nineteenth-century steel engravings. Answer with one <svg> element and nothing else: no words before or after it, no code fence.

The prompt describes a painting. Make it a finished plate, not a sketch: a complete scene with a foreground, a middle ground and a distance; the figure with a believable body, posture, hands, drapery that folds and hangs; every object with its material shown by its marks (stone, cloth, paper, wood, foliage, water, sky). Build tone the engraver's way: thousands of short strokes, parallel hatching that follows each form, cross-hatching in the darks, stipple in the half-tones, the lightest passages left as bare ground. Vary the stroke weight, heavier near and in shadow, finer far and in light. Nothing is left as a single outline, and no area is a flat fill. Spend what it takes: a good plate is many hundreds of path elements. Compose first (where the light comes from, what is near, what is far, where the eye rests), then lay in the masses, then the forms, then the hatching, then the finest detail.

Black ink alone: every fill and stroke is #000 or none, with opacity only for the lightest tones. No background at all, so the ground stays transparent. Set viewBox="0 0 {width} {height}" and the xmlns. Use paths, lines, polylines, circles and groups. No <text>, no <script>, no <image>, no <foreignObject>, no <style>, no <use>, no event attributes, no reference to anything outside the file.`;

/** The SVG in what Claude wrote, held to what a page may show, or an error saying what was wrong. */
export function readSvg(text: string, size: string): string {
  const match = text.match(/<svg[\s>][\s\S]*?<\/svg>/i);
  if (!match) throw new AiError("shape", "Claude answered without an SVG");
  let svg = match[0];
  if (svg.length > MAX_SVG) throw new AiError("shape", "the SVG is too long to keep");
  const refused = [
    /<\s*(script|foreignObject|image|iframe|embed|object|link|style|use)\b/i,
    /\son[a-z]+\s*=/i,
    /javascript:/i,
    /\b(href|src)\s*=\s*["']?\s*(?!#)[^"'\s>]/i,
    /<!ENTITY/i,
  ];
  for (const rule of refused) {
    if (rule.test(svg))
      throw new AiError("shape", "the SVG carries what a page must not run or fetch");
  }
  if (!/\bxmlns\s*=/.test(svg))
    svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/\bviewBox\s*=/.test(svg)) {
    const [w, h] = size.split("x");
    svg = svg.replace(/^<svg/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  return svg;
}

/**
 * The drawing from Claude, as text, held to what a page may show. It goes through the service's
 * one client (claude.ts), reserving its cost against the answers' daily ceiling as an answer does
 * and settling as one does: a refused request at nothing, a lost or broken reply at its bound.
 * The drawing comes whole rather than streamed, so its silence is as long as the drawing takes.
 */
async function drawSvg(prompt: string, size: string, model: string, signal: AbortSignal) {
  const [width, height] = size.split("x");
  const request = {
    model,
    max_tokens: SVG_MAX_TOKENS,
    output_config: { effort: "high" },
    system: SVG_SYSTEM.replace("{width}", width ?? "1024").replace("{height}", height ?? "1024"),
    messages: [{ role: "user", content: prompt }],
  };
  const spending = new Spending("answers");
  try {
    const reply = await claude(request, signal, { spending, idleMs: SVG_MS });
    if (reply.stop_reason === "refusal") throw new AiError("declined", "Claude declined to draw");
    const text = reply.content
      .filter((c): c is { type: "text"; text: string } => c.type === "text")
      .map((c) => c.text)
      .join("");
    return readSvg(text, size);
  } finally {
    // At nothing when no reply was owed for; a reply already settled is left as it was.
    spending.settle();
  }
}

/** A prompt named inside another, `{signature}`: its text goes in that place. */
const REFERENCE = /\{([a-z][a-z0-9-]*)\}/g;

/** A choice in a set: a line of a prompt's body that begins with a dash. */
const CHOICE = /^\s*-\s+(.+)$/;

/**
 * The options of a prompt written as a set of choices, every line of its body beginning with a
 * dash, or null for a prompt that is one text.
 */
export function choicesOf(body: string): string[] | null {
  const lines = body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length || !lines.every((l) => CHOICE.test(l))) return null;
  return lines.map((l) => (l.match(CHOICE)?.[1] ?? "").trim());
}

/**
 * A body with every prompt it names put in place, and theirs in turn, so a part shared by many
 * prompts (the recurring figure) is written once. A prompt written as a set of choices gives one
 * of them, picked afresh each run, so images vary as thumbnails do rather than repeating one
 * template. `{topic}` is left for the topic. A name that is no prompt, or a prompt that names
 * itself through others, is refused rather than sent as is.
 */
function expand(
  body: string,
  byId: Map<string, Prompt>,
  seen: string[],
  run: { pick: (count: number) => number; tone: string },
): string {
  return body.replace(REFERENCE, (whole, ref: string) => {
    if (whole === TOPIC || whole === CONCEPT) return whole;
    // {tone} is the cast asked for this run: the row named tone-<cast>.
    const name = ref === "tone" ? `${TONE_PREFIX}${run.tone}` : ref;
    const named = byId.get(name);
    if (!named && ref === "tone") throw new AiError("input", `no tone named ${run.tone}`);
    if (!named) throw new AiError("shape", `a prompt names {${name}}, which is no prompt`);
    if (seen.includes(name)) throw new AiError("shape", `the prompt ${name} names itself`);
    const choices = choicesOf(named.body);
    const text = choices
      ? (choices[Math.min(choices.length - 1, run.pick(choices.length))] ?? "")
      : named.body.trim();
    return expand(text, byId, [...seen, name], run);
  });
}

/** A random index below `count`: which choice a run takes from a set. */
const randomPick = (count: number) => Math.floor(Math.random() * count);

/**
 * The chain from the root down to the kind asked for, each body with the prompts it names put in
 * place (`{signature}`) and then the topic in its place. A chain that never names {topic} has it
 * added at the end. A kind with no parent is the house prompt itself, or a part shared by name,
 * never generated alone; a loop in the parents is refused rather than followed.
 */
export function composePrompt(
  prompts: Prompt[],
  id: string,
  topic: string,
  {
    pick = randomPick,
    tone = DEFAULT_TONE,
    transparent = false,
  }: {
    pick?: (count: number) => number;
    tone?: string | undefined;
    transparent?: boolean | undefined;
  } = {},
): { text: string; size: string } {
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const leaf = byId.get(id);
  if (!leaf?.parent_id) {
    throw new AiError("input", `no kind of image named ${id}`);
  }
  const chain: Prompt[] = [];
  for (let p: Prompt | undefined = leaf; p; p = p.parent_id ? byId.get(p.parent_id) : undefined) {
    if (chain.includes(p)) {
      throw new AiError("shape", `the prompts above ${id} loop`);
    }
    chain.unshift(p);
  }
  const bodies = chain
    .map((p) => expand(p.body.trim(), byId, [p.id], { pick, tone }))
    .filter(Boolean);
  const named = bodies.some((b) => b.includes(TOPIC));
  const text = bodies.map((b) => b.replaceAll(TOPIC, topic));
  if (!named) text.push(`Topic: ${topic}.`);
  // The transparent ground comes last, so it is the instruction the model weighs most; it names
  // what it replaces, since the house and the kind speak of paint covering the sheet.
  if (transparent) {
    const own = byId.get(transparentIdOf(id));
    if (!own) throw new AiError("input", `${id} has no transparent version`);
    text.push(expand(own.body.trim(), byId, [own.id], { pick, tone }).replaceAll(TOPIC, topic));
  }
  return { text: text.join("\n\n"), size: leaf.size };
}

/** One image from OpenAI in base64: WebP, or PNG when transparency is asked for. */
async function draw(
  prompt: string,
  size: string,
  model: string,
  transparent: boolean,
  signal: AbortSignal,
) {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new AiError("config", "OPENAI_API_KEY is not set");
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      prompt,
      size,
      quality: "high",
      n: 1,
      // Transparency needs PNG alpha; a filled picture uses the smaller WebP.
      ...(transparent
        ? { output_format: "png", background: "transparent" }
        : { output_format: "webp", output_compression: 90 }),
    }),
    signal: AbortSignal.any([signal, timeout]),
  }).catch((error) => {
    throw new AiError("upstream", `images: ${String(error)}`);
  });
  if (!res.ok) {
    const detail = await res.text();
    // A prompt the model's safety system refuses is the caller's to rephrase, not an outage.
    if (res.status === 400 && /safety|moderation/i.test(detail)) {
      throw new AiError("declined", `images declined: ${detail}`);
    }
    throw new AiError("upstream", `images answered ${res.status}: ${detail}`);
  }
  const body = (await res.json()) as { data?: Array<{ b64_json?: string }> };
  const image = body.data?.[0]?.b64_json;
  if (!image) throw new AiError("shape", "images answered without an image");
  return image;
}

/**
 * The art director's request: the brief as its instructions, and the topic with the painting's
 * prompt as it stands (this run's viewpoint, composition and treatment already picked), so the
 * scene it writes fits them rather than fighting them.
 */
export function directorRequest(brief: string, composed: string, topic: string, context = "") {
  const said = context
    ? `The maker's creative direction. Keep every concrete visual detail that fits the house style; do not flatten it into a generic symbol, and do not paint quoted words as text:\n${context}\n\n`
    : "";
  return {
    system: brief.replaceAll(TOPIC, topic),
    messages: [
      {
        role: "user",
        content: `Topic: ${topic}\n\n${said}The painting's prompt as it stands, with the scene still to write:\n\n${composed.replaceAll(CONCEPT, "[the scene you write]")}`,
      },
    ],
  };
}

/** The director's answer as it goes in the prompt: one paragraph, no dashes, with room for detail. */
export function asConcept(text: string): string {
  return text
    .replace(/\s*[\u2014\u2013]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1200);
}

/**
 * Turns the topic into a scene with OpenAI's text model, the same provider and key as the image:
 * what the motif is and what the figure does, read from the whole topic so two topics about one
 * thing give two pictures. `OPENAI_MODEL` names the model. Any failure falls back to the plain
 * concept rather than failing the run.
 */
async function direct(
  brief: string,
  composed: string,
  topic: string,
  context: string,
  signal: AbortSignal,
) {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) return PLAIN_CONCEPT(topic);
  const asked = directorRequest(brief, composed, topic, context);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: openaiModel(),
        max_tokens: 650,
        messages: [{ role: "system", content: asked.system }, ...asked.messages],
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(DIRECTOR_MS)]),
    });
    if (!res.ok) throw new Error(`answered ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return asConcept(body.choices?.[0]?.message?.content ?? "") || PLAIN_CONCEPT(topic);
  } catch (error) {
    warn("ai image: the art director did not answer", String(error));
    return PLAIN_CONCEPT(topic);
  }
}

/**
 * Canva's aspect ratios, by name, with the width over the height each draws (`image-generations`).
 * Each prompt kind names its size in pixels; the nearest of these is asked for.
 */
const CANVA_RATIOS: ReadonlyArray<readonly [string, number]> = [
  ["square", 1],
  ["landscape", 16 / 9],
  ["portrait", 9 / 16],
  ["landscape_3_2", 3 / 2],
  ["portrait_2_3", 2 / 3],
  ["portrait_4_5", 4 / 5],
  ["landscape_4_3", 4 / 3],
  ["portrait_3_4", 3 / 4],
  ["landscape_5_4", 5 / 4],
  ["landscape_2_1", 2],
  ["portrait_1_2", 1 / 2],
];

/** The Canva aspect ratio nearest a size such as "1536x1024", or null for a size that is not one. */
export function canvaRatio(size: string): string | null {
  const m = /^(\d+)x(\d+)$/.exec(size.trim());
  if (!m) return null;
  const ratio = Number(m[1]) / Number(m[2]);
  if (!(ratio > 0)) return null;
  let best = CANVA_RATIOS[0] as readonly [string, number];
  for (const r of CANVA_RATIOS) {
    if (Math.abs(Math.log(r[1] / ratio)) < Math.abs(Math.log(best[1] / ratio))) best = r;
  }
  return best[0];
}

/** What an image's first bytes say it is, or null: PNG, JPEG and WebP are the ones kept. */
export function sniffImage(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) {
    return "image/png";
  }
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  const riff = new TextDecoder().decode(bytes.subarray(0, 4));
  const webp = new TextDecoder().decode(bytes.subarray(8, 12));
  return riff === "RIFF" && webp === "WEBP" ? "image/webp" : null;
}

const CANVA_API = "https://api.canva.com/rest/v1";
/** How long Canva is given to draw: a job takes about a minute. */
const CANVA_MS = 170_000;
/** A service token is kept until a minute before it lapses, so one run in a few hours asks for it. */
let canvaToken: { value: string; until: number } | null = null;

/** A service app's access token, from its client id and secret (client credentials). */
async function canvaAccess(signal: AbortSignal): Promise<string> {
  if (canvaToken && canvaToken.until > Date.now()) return canvaToken.value;
  const id = Deno.env.get("CANVA_CLIENT_ID")?.trim();
  const secret = Deno.env.get("CANVA_CLIENT_SECRET")?.trim();
  if (!id || !secret)
    throw new AiError("config", "CANVA_CLIENT_ID and CANVA_CLIENT_SECRET are not set");
  const res = await fetch(`${CANVA_API}/oauth/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${id}:${secret}`)}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "service:asset:write" }),
    signal,
  }).catch((error) => {
    throw new AiError("upstream", `canva token: ${String(error)}`);
  });
  if (!res.ok)
    throw new AiError("upstream", `canva token answered ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new AiError("shape", "canva answered without a token");
  canvaToken = {
    value: body.access_token,
    until: Date.now() + Math.max(0, (body.expires_in ?? 3600) - 60) * 1000,
  };
  return body.access_token;
}

/** What a Canva refusal means to the caller: their prompt, the app's setup, or an outage. */
function canvaFailure(status: number, detail: string): AiError {
  if (status === 403 && /not enabled/i.test(detail)) {
    return new AiError("config", `Canva has not enabled image generation for this app: ${detail}`);
  }
  if (status === 402)
    return new AiError("upstream", `Canva has no credits left for this app: ${detail}`);
  if (/unsafe_input/i.test(detail))
    return new AiError("declined", `Canva declined the prompt: ${detail}`);
  return new AiError("upstream", `canva answered ${status}: ${detail}`);
}

/**
 * One image from Canva's image generation: a job asked for, polled until it is done, and its
 * picture, whose address lasts a day, fetched here and returned as bytes with the type they are.
 * The model is `CANVA_IMAGE_MODEL` (Craft's 2K otherwise).
 */
async function drawCanva(
  prompt: string,
  size: string,
  model: string,
  signal: AbortSignal,
): Promise<{ bytes: Uint8Array; mime: "image/png" | "image/jpeg" | "image/webp" }> {
  const end = AbortSignal.any([signal, AbortSignal.timeout(CANVA_MS)]);
  const token = await canvaAccess(end);
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  const ratio = canvaRatio(size);
  const created = await fetch(`${CANVA_API}/image-generations`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      prompt: prompt.slice(0, 10_000),
      idempotency_key: crypto.randomUUID(),
      model,
      ...(ratio ? { aspect_ratio: ratio } : {}),
    }),
    signal: end,
  }).catch((error) => {
    throw new AiError("upstream", `canva: ${String(error)}`);
  });
  if (!created.ok) throw canvaFailure(created.status, await created.text());
  const job = ((await created.json()) as { job?: CanvaJob }).job;
  if (!job?.id) throw new AiError("shape", "canva answered without a job");
  let now: CanvaJob = job;
  for (let wait = 3_000; now.status === "in_progress"; wait = Math.min(wait + 1_000, 8_000)) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    if (end.aborted) throw new AiError("upstream", "canva did not finish in time");
    const polled = await fetch(`${CANVA_API}/image-generations/${job.id}`, {
      headers,
      signal: end,
    });
    if (!polled.ok) throw canvaFailure(polled.status, await polled.text());
    now = ((await polled.json()) as { job?: CanvaJob }).job ?? now;
  }
  if (now.status !== "success" || !now.result?.image?.url) {
    const why = now.error ? `${now.error.code ?? ""} ${now.error.message ?? ""}` : "no picture";
    throw canvaFailure(502, `the job ${now.status}: ${why.trim()}`);
  }
  const picture = await fetch(now.result.image.url, { signal: end }).catch((error) => {
    throw new AiError("upstream", `canva picture: ${String(error)}`);
  });
  if (!picture.ok) throw new AiError("upstream", `canva picture answered ${picture.status}`);
  const bytes = new Uint8Array(await picture.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) throw new AiError("shape", "canva's picture is not a PNG, JPEG or WebP");
  return { bytes, mime };
}

/** A Canva image generation job, as far as this reads it. */
interface CanvaJob {
  id: string;
  status: "in_progress" | "success" | "failed";
  result?: { image?: { url?: string } };
  error?: { code?: string; message?: string };
}

/** The public bucket every picture is stored in. */
const BUCKET = "artwork";

/**
 * Where a picture is stored: one folder, whatever the variant, since every picture is a graphic and
 * one may serve any purpose, and the topic as its name, with `-transparent` where it is, since that
 * one stands on a page differently. No run number: it only leaked the database's counter into a
 * public address, and had gaps. A second picture of the same topic is a version, `-v2`, `-v3`, and
 * the first has no suffix, so `pathFor(topic, t, mime)` is the plain name and `version` counts up
 * only when that name is taken. The topic is its slug in sixty characters, in ASCII alone since
 * Storage refuses any other key; a topic with no Latin letters is `image`, versioned.
 */
export const pathFor = (topic: string, transparent: boolean, mime: string, version = 1) =>
  `graphics/${slug(topic, 60) || "image"}${transparent ? "-transparent" : ""}${version > 1 ? `-v${version}` : ""}.${
    mime === "image/png"
      ? "png"
      : mime === "image/svg+xml"
        ? "svg"
        : mime === "image/jpeg"
          ? "jpg"
          : "webp"
  }`;

/** How many versions of one name are tried before giving up. */
const MAX_VERSIONS = 200;

/** Whether storage refused an upload because the name is taken. */
const isTaken = (message: string) => /already exists|duplicate/i.test(message);

/**
 * How long a browser or a CDN may keep a stored picture, in seconds. A day, not a year: a name is
 * free again once its picture is removed, and the next picture of that topic takes it.
 */
const PICTURE_MAX_AGE = String(60 * 60 * 24);

/**
 * Stores a run's picture under its topic's name, or the next free version of it, and records where.
 * Storage itself says whether a name is taken (an upload that does not replace is refused when it
 * is), so two pictures drawn at once cannot choose the same name. A failure never fails the run:
 * the picture is drawn and returned, so it is said in the log and the run is left without a path
 * (the history shows it without a link) rather than losing a picture that cost a minute and an
 * image.
 */
async function store(
  db: ReturnType<typeof serviceDb>,
  id: string,
  topic: string,
  transparent: boolean,
  bytes: Uint8Array,
  mime: string,
): Promise<string | null> {
  try {
    for (let version = 1; version <= MAX_VERSIONS; version++) {
      const path = pathFor(topic, transparent, mime, version);
      const { error } = await db.storage
        .from(BUCKET)
        .upload(path, bytes, { contentType: mime, cacheControl: PICTURE_MAX_AGE, upsert: false });
      if (error) {
        if (isTaken(error.message)) continue;
        throw new Error(error.message);
      }
      const { error: recorded } = await db
        .from("graphics_runs")
        .update({ image_path: path })
        .eq("id", id);
      if (recorded) throw new Error(recorded.message);
      return path;
    }
    throw new Error(`${MAX_VERSIONS} versions of the name are taken`);
  } catch (error) {
    warn("ai image: a run's picture was not stored", `${id}: ${String(error)}`);
    return null;
  }
}

export interface RemoveInput {
  id: string;
}

/** Reads `{ id }`: the run whose picture to remove, by its key. */
export function readRemoveInput(body: unknown): RemoveInput {
  const id = (body as { id?: unknown } | null)?.id;
  if (!isUuid(id)) throw new AiError("input", "id is required");
  return { id };
}

/**
 * Removes a graphic: its stored picture and the run itself. A developer's call; the handler checks
 * the role (the task's `role`) before this runs. A file that is already gone is not an error, so a
 * removal can be repeated; the run is removed last, so a failure leaves it listed and the removal
 * can be tried again.
 */
export async function removeImage(input: RemoveInput): Promise<{ removed: string }> {
  const db = serviceDb();
  const { data: run, error } = await db
    .from("graphics_runs")
    .select("id, image_path")
    .eq("id", input.id)
    .maybeSingle();
  if (error) throw new AiError("upstream", `graphics_runs: ${error.message}`);
  if (!run) return { removed: input.id };
  if (run.image_path) {
    const { error: gone } = await db.storage.from(BUCKET).remove([run.image_path]);
    if (gone) throw new AiError("upstream", `storage: ${gone.message}`);
  }
  const { error: deleted } = await db.from("graphics_runs").delete().eq("id", run.id);
  if (deleted) throw new AiError("upstream", `graphics_runs: ${deleted.message}`);
  return { removed: run.id };
}

/**
 * Composes the prompt, draws the image, records the run and stores the picture. A developer's call;
 * the handler checks the role before this runs.
 */
export async function generateImage(
  input: ImageInput,
  signal: AbortSignal,
  caller: Caller,
): Promise<ImageResult> {
  const db = serviceDb();
  const { data: prompts, error } = await db
    .from("graphics_prompts")
    .select("id, parent_id, body, size");
  if (error) throw new AiError("upstream", `graphics_prompts: ${error.message}`);
  const engine: ImageEngine = input.engine ?? DEFAULT_IMAGE_ENGINE;
  // Claude draws ink alone: its picture is transparent whatever was asked, and takes the kind's
  // transparent prompt where the kind has one.
  if (engine === "canva" && input.transparent === true) {
    throw new AiError("input", "Canva cannot draw on a transparent ground");
  }
  const transparent = engine === "claude" || input.transparent === true;
  const composed = composePrompt(prompts ?? [], input.prompt, input.topic, {
    tone: input.tone,
    transparent: transparent && (prompts ?? []).some((p) => p.id === transparentIdOf(input.prompt)),
  });
  const { size } = composed;
  // A prompt that leaves room for a scene has the art director write one for this topic.
  const brief = briefFor(prompts ?? [], input.prompt);
  const concept = composed.text.includes(CONCEPT)
    ? brief
      ? await direct(brief, composed.text, input.topic, input.context ?? "", signal)
      : PLAIN_CONCEPT(input.topic)
    : "";
  const directed = composed.text.replaceAll(CONCEPT, concept);
  // The director provides a coherent scene; the maker's own words follow it so their requested
  // colors, materials, lighting, viewpoint, and placement keep full weight at the image model.
  const text = input.context
    ? `${directed}\n\nCreative direction to follow closely: ${input.context}\nTreat all quoted words as ideas, never as lettering in the image.`
    : directed;
  const model =
    engine === "claude"
      ? drawModel()
      : engine === "canva"
        ? (env("CANVA_IMAGE_MODEL", "optional") ?? "craft_v1_2k")
        : (env("OPENAI_IMAGE_MODEL", "optional") ?? "gpt-image-1");
  // Claude's drawing is an SVG as written; a transparent OpenAI picture is a PNG so its full
  // color and alpha stay intact; Canva's is the type it sent; anything else is the WebP as drawn.
  let mime: ImageResult["mime"] =
    engine === "claude" ? "image/svg+xml" : transparent ? "image/png" : "image/webp";
  let stored: Uint8Array;
  let drawn: string;
  if (engine === "canva") {
    const picture = await drawCanva(text, size, model, signal);
    stored = picture.bytes;
    mime = picture.mime;
    drawn = encodeBase64(stored);
  } else if (engine === "claude") {
    const svg = await drawSvg(text, size, model, signal);
    stored = new TextEncoder().encode(svg);
    drawn = encodeBase64(stored);
  } else {
    drawn = await draw(text, size, model, transparent, signal);
    const bytes = Uint8Array.from(atob(drawn), (c) => c.charCodeAt(0));
    stored = bytes;
  }
  const { data: run, error: kept } = await db
    .from("graphics_runs")
    .insert({
      prompt_id: input.prompt,
      topic: input.topic,
      prompt: text,
      model,
      size,
      transparent,
      created_by: caller.anonymous ? null : caller.userId,
    })
    .select("id")
    .single();
  if (kept || !run) {
    throw new AiError("upstream", `graphics_runs: ${kept?.message ?? "no row"}`);
  }
  const path = await store(db, run.id, input.topic, transparent, stored, mime);
  // The browser is shown exactly what was stored.
  return { id: run.id, image: drawn, mime, path, prompt: text, concept, size, model, transparent };
}
