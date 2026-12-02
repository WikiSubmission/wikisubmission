import "server-only";

import { site } from "@ws/site";
import { tenets } from "../../../../content/beliefs";
import { authClient } from "../../../../lib/auth/server";
import { GRAPHICS, tonesOf } from "../../../../lib/dashboard/artwork";

/** Every prompt, in the order they are listed: the house prompt, then each kind beneath it. */
async function allPrompts() {
  const db = await authClient();
  const { data, error } = await db
    .from("graphics_prompts")
    .select("id, parent_id, title, body, size, updated_at")
    .order("position")
    .order("id");
  if (error) throw new Error(`artwork prompts: ${error.message}`);
  return data;
}

export type ArtworkPrompt = Awaited<ReturnType<typeof allPrompts>>[number];

/** Pictures the history draws at once; Show more reads as many again. */
const HISTORY_PAGE = 24;

const RUN_COLUMNS =
  "id, prompt_id, topic, prompt, model, size, transparent, image_path, created_at" as const;

/**
 * The stored pictures the site's own pages show, by their path in the bucket: the home's tenets
 * (`content/beliefs.ts`). One of them is not removed from here, so a page never loses its picture
 * and no later drawing of the topic takes its freed name.
 */
const ON_SITE = new Set(
  tenets.flatMap((t) =>
    t.graphic?.src.startsWith(`${site.artwork}/`)
      ? [t.graphic.src.slice(site.artwork.length + 1)]
      : [],
  ),
);

type Db = Awaited<ReturnType<typeof authClient>>;
type RunRow = { image_path: string | null };

/**
 * A run with its link. Every picture is stored publicly by the ai service when it is drawn, so
 * the link is its stored path in the artwork bucket, made by Supabase's `getPublicUrl` as the
 * studio makes a new picture's. A run without a path (one whose picture could not be stored) has
 * no picture. `onSite` says a page of the site shows it, so it is not removed.
 */
const withLink = <T extends RunRow>(db: Db, r: T) => {
  const link = r.image_path
    ? db.storage.from("artwork").getPublicUrl(r.image_path).data.publicUrl
    : null;
  return { ...r, link, picture: link ?? null, onSite: ON_SITE.has(r.image_path ?? "") };
};

/**
 * A page of the history, newest first. `before` is the oldest run already shown, and the page is
 * the runs before it by id, so a picture drawn or removed meanwhile shifts nothing. `more` says
 * whether older runs remain.
 */
export async function graphicRuns(before?: string) {
  const db = await authClient();
  let read = db
    .from("graphics_runs")
    .select(RUN_COLUMNS)
    .in("prompt_id", [...GRAPHICS.variants]);
  if (before) read = read.lt("id", before);
  const { data, error } = await read.order("id", { ascending: false }).limit(HISTORY_PAGE + 1);
  if (error) throw new Error(`artwork runs: ${error.message}`);
  return {
    runs: data.slice(0, HISTORY_PAGE).map((r) => withLink(db, r)),
    more: data.length > HISTORY_PAGE,
  };
}

export type GraphicRun = Awaited<ReturnType<typeof graphicRuns>>["runs"][number];

/** One run by its id, for a link to a picture older than the history's first page. */
export async function graphicRun(id: string): Promise<GraphicRun | null> {
  const db = await authClient();
  const { data, error } = await db
    .from("graphics_runs")
    .select(RUN_COLUMNS)
    .in("prompt_id", [...GRAPHICS.variants])
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`artwork run: ${error.message}`);
  return data ? withLink(db, data) : null;
}

/** The prompts, the casts, and the history's first page. */
export async function graphicsData() {
  const [prompts, history] = await Promise.all([allPrompts(), graphicRuns()]);
  return { prompts, tones: tonesOf(prompts), ...history };
}
