import { STUDIO_PREVIEW_LENGTH, type StudioSuggestion } from "../_shared/contract/index.ts";
import { isUuid } from "../_shared/ids.ts";
import { spendReservation } from "./allowances.ts";
import { claude, Spending } from "./claude.ts";
import { AiError } from "./errors.ts";
import { publicDb, serviceDb } from "./library/db.ts";
import { fastModel } from "./models.ts";
import { loadPrompts, promptsNow } from "./prompts.ts";
import type { AskContext } from "./tasks.ts";

type TagRequest =
  | { quote: true }
  | {
      quote: false;
      id: string;
      updated: string;
      preview: string;
      model: string;
      budget: number;
    };

export function readTagRequest(input: unknown): TagRequest {
  const x = (input ?? {}) as Record<string, unknown>;
  if (x.quote === true) return { quote: true };
  if (
    x.consent !== true ||
    typeof x.id !== "string" ||
    !isUuid(x.id) ||
    typeof x.updated !== "string" ||
    typeof x.model !== "string" ||
    typeof x.budget !== "number" ||
    !Number.isSafeInteger(x.budget) ||
    x.budget <= 0 ||
    typeof x.preview !== "string" ||
    x.preview.length > STUDIO_PREVIEW_LENGTH ||
    (x.preview && !/^\/9j\/[a-z0-9+/]+={0,2}$/i.test(x.preview))
  ) {
    throw new AiError("input", "Check the file and confirm permission to use AI.");
  }
  return {
    quote: false,
    id: x.id,
    updated: x.updated,
    preview: x.preview,
    model: x.model,
    budget: x.budget,
  };
}

const tool = {
  name: "suggest_tags",
  description: "Tags for review on this file only.",
  input_schema: {
    type: "object",
    required: ["tags"],
    properties: {
      tags: {
        type: "array",
        items: {
          type: "object",
          required: ["field", "label", "reason"],
          properties: {
            field: { type: "string", enum: ["subjects", "moods", "uses"] },
            label: { type: "string" },
            reason: { type: "string" },
          },
        },
      },
    },
  },
};

export function validTags(input: unknown): StudioSuggestion[] {
  if (!Array.isArray(input)) throw new AiError("upstream", "Missing Studio suggestions");
  const seen = new Set<string>();
  const result: StudioSuggestion[] = [];
  for (const item of input) {
    if (
      !item ||
      !["subjects", "uses", "moods"].includes(item.field) ||
      typeof item.label !== "string" ||
      typeof item.reason !== "string"
    )
      continue;
    const label = item.label.trim().replace(/\s+/g, " ");
    const reason = item.reason.trim();
    const key = item.field + ":" + label.toLowerCase();
    if (
      !label ||
      label.length > 48 ||
      label.includes(",") ||
      !reason ||
      reason.length > 220 ||
      seen.has(key)
    )
      continue;
    seen.add(key);
    result.push({ field: item.field, label, reason });
    if (result.length === 6) break;
  }
  return result;
}

function request(model: string, text: string, preview: string) {
  return {
    model,
    system: promptsNow()["studio-tags"],
    max_tokens: 640,
    tools: [tool],
    tool_choice: { type: "tool", name: tool.name },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text },
          ...(preview
            ? [
                {
                  type: "image",
                  source: { type: "base64", media_type: "image/jpeg", data: preview },
                },
              ]
            : []),
        ],
      },
    ],
  };
}

export async function suggestTags(input: TagRequest, signal: AbortSignal, ctx: AskContext) {
  const { caller } = ctx;
  if (caller.anonymous) throw new AiError("auth", "Sign in to edit Studio.");
  const token = `Bearer ${caller.token}`;
  const { data: allowed } = await publicDb()
    .rpc("can_contribute", { p_concern: "studio" })
    .setHeader("authorization", token)
    .abortSignal(signal);
  if (allowed !== true) throw new AiError("auth", "Studio editing permission is required.");
  await loadPrompts(signal);
  const model = fastModel();
  if (input.quote) {
    const [limits, usage] = await Promise.all([
      serviceDb().rpc("ai_limit_settings").abortSignal(signal).single(),
      serviceDb()
        .from("ai_service_usage")
        .select("microdollars,answers")
        .eq("day", new Date().toISOString().slice(0, 10))
        .abortSignal(signal)
        .maybeSingle(),
    ]);
    if (!limits.data || usage.error || !Deno.env.get("ANTHROPIC_API_KEY"))
      throw new AiError("config", "Studio tagging unavailable");
    const bound = (n: number) => spendReservation(request(model, "x".repeat(8192), "x".repeat(n)));
    return {
      quote: {
        model,
        text: bound(0),
        visual: bound(STUDIO_PREVIEW_LENGTH),
        remaining: Math.max(0, limits.data.service_microdollars - (usage.data?.microdollars ?? 0)),
        available: Math.max(0, limits.data.service_answers - (usage.data?.answers ?? 0)),
      },
    };
  }
  const { data: a } = await publicDb()
    .from("studio_assets")
    .select("title,description,kind,medium,mime,updated_at,state")
    .eq("id", input.id)
    .setHeader("authorization", token)
    .abortSignal(signal)
    .maybeSingle();
  if (!a?.mime || a.updated_at !== input.updated || a.state === "archived")
    throw new AiError("input", "This file has changed or is unavailable. Reopen the batch.");
  if (input.preview && !/^(image|video)\//.test(a.mime))
    throw new AiError("input", "Unexpected preview.");
  const text = JSON.stringify({
    title: a.title,
    description: a.description.slice(0, 800),
    medium: a.medium,
    type: a.kind.slice(0, 80),
  });
  const body = request(model, text, input.preview);
  if (input.model !== model || spendReservation(body) > input.budget)
    throw new AiError("input", "Get a new cost estimate.");
  await ctx.spend();
  const spending = new Spending("answers");
  try {
    const reply = await claude(body, signal, { spending, onModelStart: ctx.onModelStart });
    const block = reply.content.find((b) => b.type === "tool_use" && b.name === tool.name);
    const tags = block && "input" in block ? (block.input as { tags?: unknown })?.tags : null;
    return { suggestions: validTags(tags) };
  } finally {
    spending.settle();
  }
}
