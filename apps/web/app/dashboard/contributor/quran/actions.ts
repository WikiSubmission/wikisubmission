"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { GONE, NOT_YOURS, type Refusal, refusalOf } from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { CACHE_TAG } from "../../../../lib/quran";
import { RECITATION_LANGUAGES, RECITER_ID, reciterId } from "../../../../lib/quran/recitations";
import { recitationHref } from "./links";

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["once every verse", "Every verse needs its file before readers hear it."],
  NOT_YOURS,
  GONE,
];

function said(error: { message: string; code?: string }): string {
  if (error.code === "23505") return "A recitation by that name is here already.";
  const known = refusalOf(error, REFUSALS);
  if (!known) console.error("recitations:", error);
  return known ?? NOT_SAVED_SHORT;
}

/** The section's tables, and the reader, which lists the published recitations. */
function refresh() {
  revalidatePath(tabById("quran").href, "layout");
  revalidateTag(CACHE_TAG, { expire: 0 });
}

/**
 * A new recitation by its reciter's name and its language, its id made of both, with the short
 * name the player shows where one is given.
 */
export async function addRecitation(
  name: unknown,
  language: unknown,
  short: unknown = "",
): Promise<{ href: string } | { error: string }> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (typeof name !== "string" || !name.trim()) return { error: "The reciter's name." };
  if (name.trim().length > 80) return { error: "At most 80 characters." };
  if (typeof language !== "string" || !RECITATION_LANGUAGES.some((l) => l.id === language))
    return { error: "Choose a language." };
  if (typeof short !== "string" || short.trim().length > 30)
    return { error: "A short name of at most 30 characters." };
  const id = reciterId(language, name);
  if (!id) return { error: "Write the name in Latin letters." };
  const { error } = await (await authClient()).rpc("save_quran_reciter", {
    p_id: id,
    p_patch: { name: name.trim(), short_name: short.trim(), language },
    p_fresh: true,
  });
  if (error) return { error: said(error) };
  refresh();
  return { href: recitationHref(id) };
}

/** A recitation's name, short name or language. */
export async function setRecitation(
  id: unknown,
  key: unknown,
  value: unknown,
): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (typeof id !== "string" || !RECITER_ID.test(id) || typeof value !== "string")
    return NOT_SAVED_SHORT;
  if (key === "name") {
    if (!value.trim()) return "The reciter's name.";
    if (value.trim().length > 80) return "At most 80 characters.";
  } else if (key === "short_name") {
    if (value.trim().length > 30) return "At most 30 characters.";
  } else if (key === "language") {
    if (!RECITATION_LANGUAGES.some((l) => l.id === value)) return "Choose a language.";
  } else return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("save_quran_reciter", {
    p_id: id,
    p_patch: { [key]: value.trim() },
  });
  if (error) return said(error);
  refresh();
  return null;
}

/** Whether a recitation is still being recorded: readers may hear it with verses missing. */
export async function setRecitationInProgress(id: unknown, next: unknown): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (typeof id !== "string" || !RECITER_ID.test(id) || typeof next !== "boolean")
    return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("save_quran_reciter", {
    p_id: id,
    p_patch: { in_progress: next },
  });
  if (error) return said(error);
  refresh();
  return null;
}

/** Whether readers hear a recitation: every verse has its file, or it is in progress with one. */
export async function setRecitationPublished(id: unknown, next: unknown): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (typeof id !== "string" || !RECITER_ID.test(id) || typeof next !== "boolean")
    return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("save_quran_reciter", {
    p_id: id,
    p_patch: { published: next },
  });
  if (error) return said(error);
  refresh();
  return null;
}

/** Takes away a recitation added by mistake: one readers do not hear, with no file here or in Studio. */
export async function removeRecitation(id: string): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id)) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("remove_quran_reciter", { p_id: id });
  if (error)
    return error.code === "55000"
      ? "Take it down first."
      : error.code === "23503"
        ? "Remove its files first."
        : said(error);
  refresh();
  return null;
}
