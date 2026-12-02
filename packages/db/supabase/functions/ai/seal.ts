// The service's seal on an answer it gave: an overview, or a guest's chat answer. A reader hands it
// back with the answer (a signed-in reader following an overview up, a guest sharing a chat), and
// a seal that holds is the service's word that it wrote those words, with those sources, to that
// question, so they are kept as its own: read back as context and shown on a share link. The
// question is sealed with the answer, so no other question can be put above it. Keyed with
// AI_GUEST_SECRET under its own label, so a seal and a guest's hashed address never share a message.
import { decodeBase64Url, encodeBase64Url } from "@std/encoding/base64url";
import {
  type AiSource,
  type ChatTurn,
  MAX_TURN_CHARS,
  MAX_TURNS,
} from "../_shared/contract/index.ts";
import { asMessage, asOverviewQuery } from "./bounded.ts";
import { AiError } from "./errors.ts";

/** What the service sealed: the question as the task read it, the answer's words, its sources. */
export interface Sealed {
  question: string;
  text: string;
  sources: AiSource[];
}

export interface SealContext {
  scope?: string;
  work?: string;
  turns?: readonly ChatTurn[];
  kind?: "overview" | "chat";
}

const LABEL = "answer seal 3\n";
const LIFETIME = 30 * 86400;
const encoder = new TextEncoder();

let key: Promise<CryptoKey> | null = null;
function sealKey(): Promise<CryptoKey> {
  const secret = Deno.env.get("AI_GUEST_SECRET");
  if (!secret) throw new AiError("config", "AI_GUEST_SECRET is required");
  key ??= crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  return key;
}

const sealed = (answer: Sealed, context: SealContext, issued: number) =>
  encoder.encode(
    `${LABEL}${JSON.stringify([
      issued,
      context.kind ?? "chat",
      context.scope ?? "everything",
      context.work ?? null,
      (context.turns ?? [])
        .slice(-MAX_TURNS)
        .map((turn) => [turn.role, turn.text.slice(0, MAX_TURN_CHARS)]),
      answer.question,
      answer.text,
      answer.sources,
    ])}`,
  );

/** The seal binds the answer to its task, scope, work and preceding context for 30 days. */
export async function sealOf(answer: Sealed, context: SealContext = {}): Promise<string> {
  const issued = Math.floor(Date.now() / 1000);
  const bytes = await crypto.subtle.sign("HMAC", await sealKey(), sealed(answer, context, issued));
  return `${issued}.${encodeBase64Url(bytes)}`;
}

export async function sealHolds(
  answer: Sealed,
  seal: string,
  context: SealContext = {},
): Promise<boolean> {
  const match = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(seal);
  if (!match?.[2]) return false;
  const issued = Number(match[1]);
  const now = Math.floor(Date.now() / 1000);
  if (issued > now + 60 || issued < now - LIFETIME) return false;
  return crypto.subtle.verify(
    "HMAC",
    await sealKey(),
    decodeBase64Url(match[2]),
    sealed(answer, context, issued),
  );
}

const single = (text: string) => text.trim().split(/\s+/).filter(Boolean).join(" ");

/**
 * The question a sealed answer may stand under, or null when the seal is not the service's on it.
 * A reader hands the question back as they typed it, and the service sealed it as its task read
 * it (a chat's message, an overview's words), so each reading is tried. The reader's own words are
 * kept where they differ from what was sealed only in their spacing; otherwise the sealed reading
 * is, so nothing the service did not read is ever shown above its answer.
 */
export async function sealedQuestion(
  asked: string,
  answer: { text: string; sources: AiSource[] },
  seal: string | undefined,
  context: SealContext = {},
): Promise<string | null> {
  if (!seal) return null;
  const kinds = context.kind
    ? [context.kind]
    : !context.turns?.length && !context.work
      ? (["chat", "overview"] as const)
      : (["chat"] as const);
  for (const kind of kinds) {
    const question = (kind === "overview" ? asOverviewQuery : asMessage)(asked);
    if (question && (await sealHolds({ question, ...answer }, seal, { ...context, kind })))
      return single(asked) === question ? asked.trim() : question;
  }
  return null;
}
