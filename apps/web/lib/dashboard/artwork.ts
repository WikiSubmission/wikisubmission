/**
 * What the dashboard's Graphics tool knows about the kinds of image. One tool draws every kind;
 * the variants share the prompts beneath them (the house prompt and the parts it names), the palettes,
 * the `ai` service and the bucket. Plain data and pure functions, so both a page and its studio
 * read it, and it is tested.
 */

import { briefIdOf, TONE_PREFIX, transparentIdOf } from "@ws/db/contract";

/**
 * The one tool that draws images, Graphics, and the kinds of image (an `graphics_prompts` id) it
 * offers. The default is the broadest: a wide picture with no words over it, for a page. The
 * list is closed: a variant in the database that is not listed here is not offered, and its runs
 * are not shown. The ids are stored keys
 * (runs, the bucket's folders) and keep the names they were made with, whatever the tool calls
 * them.
 */
export const GRAPHICS = {
  tool: "graphics",
  default: "section-graphic",
  variants: ["section-graphic", "card-backdrop"],
} as const;

export type Variant = (typeof GRAPHICS.variants)[number];

/** The palette an image takes when none is chosen, and the longest direction the service reads. */
export { DEFAULT_TONE, MAX_CONTEXT } from "@ws/db/contract";

interface PromptLike {
  id: string;
  parent_id: string | null;
  body: string;
}

/**
 * The brief that directs a kind: its own row, `<kind>-brief`; a kind without one has none, as the
 * ai service draws it from the plain scene.
 */
export const briefId = (prompts: PromptLike[], kind: string) =>
  prompts.some((p) => p.id === briefIdOf(kind)) ? briefIdOf(kind) : null;

/**
 * The prompts one kind is drawn from, in the order they are listed: its chain up to the house
 * prompt, every part those name in braces (the recurring figure, a set of choices) and the parts
 * those name in turn, the kind's own brief when a prompt leaves room for a scene, and the
 * kind's transparent version when it has one. The
 * tones are left out: they are chosen, not named, and listed apart by `tonesOf`. Prompts that
 * belong only to another kind are never named, so they are never here.
 */
export function promptsOf<T extends PromptLike>(prompts: T[], kind: string): T[] {
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const named = new Set<string>();
  for (
    let p = byId.get(kind);
    p && !named.has(p.id);
    p = p.parent_id ? byId.get(p.parent_id) : undefined
  )
    named.add(p.id);
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of prompts) {
      if (named.has(p.id)) continue;
      if (prompts.some((x) => named.has(x.id) && x.body.includes(`{${p.id}}`))) {
        named.add(p.id);
        grew = true;
      }
    }
  }
  const brief = briefId(prompts, kind);
  if (brief && prompts.some((p) => named.has(p.id) && p.body.includes("{concept}")))
    named.add(brief);
  // A kind may have a transparent version of itself, a row named `<kind>-transparent`.
  if (canBeTransparent(prompts, kind)) named.add(transparentIdOf(kind));
  return prompts.filter((p) => named.has(p.id));
}

/** The casts, in the order they are listed. */
export const tonesOf = <T extends { id: string }>(prompts: T[]): T[] =>
  prompts.filter((p) => p.id.startsWith(TONE_PREFIX));

/** Whether a kind can be drawn as the subjects alone on a transparent ground. */
export const canBeTransparent = (prompts: Array<{ id: string }>, kind: string) =>
  prompts.some((p) => p.id === transparentIdOf(kind));

/**
 * Whether a backend address is a copy on this machine rather than production. The graphics tool
 * works on whichever backend the app points at, and its runs, pictures and links belong to that
 * copy alone (runtime data is never copied between databases), so a picture made against a local
 * stack is not on the site and its link only works here. The tool says so rather than leaving it
 * to be guessed.
 */
export function isLocalBackend(address: string): boolean {
  try {
    const host = new URL(address).hostname;
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]" ||
      host === "::1" ||
      host.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}
