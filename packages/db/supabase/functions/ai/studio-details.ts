import {
  STUDIO_KINDS,
  STUDIO_LISTS,
  STUDIO_PREVIEW_LENGTH,
  STUDIO_WORDS,
  type StudioFill,
  type StudioList,
  type StudioWord,
  studioGaps,
  studioSeen,
} from "../_shared/contract/index.ts";
import { isUuid } from "../_shared/ids.ts";
import { claude, Spending } from "./claude.ts";
import { AiError } from "./errors.ts";
import { publicDb } from "./library/db.ts";
import { fastModel } from "./models.ts";
import { loadPrompts, promptsNow } from "./prompts.ts";
import type { AskContext } from "./tasks.ts";

type Gap = StudioWord | StudioList;

export interface DetailsRequest {
  id: string;
  updated: string;
  preview: string;
}

export function readDetailsRequest(input: unknown): DetailsRequest {
  const x = (input ?? {}) as Record<string, unknown>;
  if (
    typeof x.id !== "string" ||
    !isUuid(x.id) ||
    typeof x.updated !== "string" ||
    typeof x.preview !== "string" ||
    x.preview.length > STUDIO_PREVIEW_LENGTH ||
    (x.preview && !/^\/9j\/[a-z0-9+/]+={0,2}$/i.test(x.preview))
  )
    throw new AiError("input", "Check the file and try again.");
  return { id: x.id, updated: x.updated, preview: x.preview };
}

const TOOL = "fill_details";
const isList = (key: Gap): key is StudioList => (STUDIO_LISTS as readonly string[]).includes(key);

const ASKS: Record<Gap, string> = {
  title: "A short, plain name in sentence case, made from the file's name.",
  description: "One or two plain sentences on what it shows, at most 300 characters.",
  kind: "The one type that fits.",
  subjects: "Up to four concrete things in it.",
  moods: "Up to three apparent moods.",
  uses: "Up to three practical creative uses.",
  framing: "How it is framed, and where there is room for words.",
  light: "The light.",
  style: "How it is drawn, and its main colors.",
  alt: "One sentence for someone who cannot see it, at most 200 characters.",
};

/** What a look always finds something to say of. With none of it required, an empty answer is allowed. */
const SURE: readonly Gap[] = ["title", "description", "subjects", "alt"];

/** The tool asks for what is still empty and for nothing else. */
export const toolFor = (gaps: readonly Gap[], medium: string) => ({
  name: TOOL,
  description: "Details of this one file, for a person to review.",
  input_schema: {
    type: "object",
    properties: Object.fromEntries(
      gaps.map((key) => [
        key,
        {
          description: ASKS[key],
          ...(isList(key)
            ? { type: "array", items: { type: "string" } }
            : { type: "string", ...(key === "kind" ? { enum: STUDIO_KINDS[medium] } : {}) }),
        },
      ]),
    ),
    required: gaps.filter((key) => SURE.includes(key)),
  },
});

const MOST_TAGS = 4;

/** Words within their room: those that run over end at the last sentence that fits, if one does. */
function within(words: string, most: number) {
  if (words.length <= most) return words;
  const end = words.slice(0, most).search(/[.?](?=[^.?]*$)/);
  return end > 0 ? words.slice(0, end + 1) : "";
}

/** What came back, kept only where it was asked for and is of a length a page can hold. */
export function validDetails(input: unknown, gaps: readonly Gap[], medium: string): StudioFill {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new AiError("upstream", "Missing Studio details");
  const said = input as Record<string, unknown>;
  const clean = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
  const fill: StudioFill = {};
  for (const key of gaps) {
    if (isList(key)) {
      const seen = new Map<string, string>();
      for (const v of Array.isArray(said[key]) ? said[key] : []) {
        const tag = clean(v);
        if (tag && tag.length <= 48 && !tag.includes(",") && !seen.has(tag.toLowerCase()))
          seen.set(tag.toLowerCase(), tag);
      }
      if (seen.size) fill[key] = [...seen.values()].slice(0, MOST_TAGS);
      continue;
    }
    const words = within(clean(said[key]), STUDIO_WORDS[key]);
    if (!words) continue;
    if (key === "kind" && !STUDIO_KINDS[medium]?.includes(words)) continue;
    fill[key] = words;
  }
  return fill;
}

export async function fillDetails(input: DetailsRequest, signal: AbortSignal, ctx: AskContext) {
  const { caller } = ctx;
  if (caller.anonymous) throw new AiError("auth", "Sign in to edit Studio.");
  const token = `Bearer ${caller.token}`;
  const { data: allowed } = await publicDb()
    .rpc("can_contribute", { p_concern: "studio" })
    .setHeader("authorization", token)
    .abortSignal(signal);
  if (allowed !== true) throw new AiError("auth", "Studio editing permission is required.");
  const { data: a } = await publicDb()
    .from("studio_assets")
    .select(
      "title,filename,description,kind,medium,mime,subjects,moods,uses,details,updated_at,state",
    )
    .eq("id", input.id)
    .setHeader("authorization", token)
    .abortSignal(signal)
    .maybeSingle();
  if (!a?.mime || a.updated_at !== input.updated || a.state === "archived")
    throw new AiError("input", "This file has changed. Reload the page and try again.");
  if (input.preview && !studioSeen(a.mime)) throw new AiError("input", "Unexpected preview.");
  // Without its picture, what only a look could tell is not asked for.
  const gaps = studioGaps(input.preview ? a : { ...a, mime: "" });
  if (!gaps.length) return { details: {} };
  await loadPrompts(signal);
  const body = {
    model: fastModel(),
    system: promptsNow()["studio-details"],
    max_tokens: 1200,
    tools: [toolFor(gaps, a.medium)],
    tool_choice: { type: "tool", name: TOOL },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: JSON.stringify({
              name: a.title,
              description: a.description.slice(0, 800),
              medium: a.medium,
              type: a.kind.slice(0, 80),
              ...(a.mime.startsWith("video/") && input.preview
                ? { picture: "three moments of one clip, in order" }
                : {}),
            }),
          },
          ...(input.preview
            ? [
                {
                  type: "image",
                  source: { type: "base64", media_type: "image/jpeg", data: input.preview },
                },
              ]
            : []),
        ],
      },
    ],
  };
  await ctx.spend();
  const spending = new Spending("answers");
  try {
    const reply = await claude(body, signal, { spending, onModelStart: ctx.onModelStart });
    const block = reply.content.find((b) => b.type === "tool_use" && b.name === TOOL);
    return {
      details: validDetails(block && "input" in block ? block.input : null, gaps, a.medium),
    };
  } finally {
    spending.settle();
  }
}
