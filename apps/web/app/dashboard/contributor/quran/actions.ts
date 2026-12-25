"use server";

import { isUuid } from "@ws/db";
import { editionOf, TRANSLATIONS } from "@ws/quran";
import { revalidatePath, revalidateTag } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import {
  GONE,
  NEWER_CHANGE,
  NOT_YOURS,
  type Refusal,
  refusalOf,
} from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import { LIBRARY_TAG } from "../../../../lib/library";
import { CACHE_TAG } from "../../../../lib/quran";
import {
  PICTURE_BUCKET,
  RECITATION_LANGUAGES,
  RECITER_ID,
  reciterId,
} from "../../../../lib/quran/recitations";
import { recitationHref } from "./links";

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["once every verse", "Every verse needs its file before readers hear it."],
  ["a picture is being drawn", "One is being drawn. See it first."],
  ["the picture a reciter wears", "Choose another picture first."],
  ["readers start with", "Readers start with this one. Make another the default first."],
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

/** A recitation's name, short name or language, or whether the voice is a woman's or a man's. */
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
  } else if (key === "gender") {
    if (!["", "female", "male"].includes(value)) return NOT_SAVED_SHORT;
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

/** The recitation readers hear until they choose one. */
export async function setDefaultRecitation(id: string): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id)) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("set_default_quran_reciter", { p_id: id });
  if (error) return error.code === "55000" ? "Make it live first." : said(error);
  refresh();
  return null;
}

/** Every reciter in the order readers are offered them, a language's together. */
export async function orderRecitations(ids: string[]): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!Array.isArray(ids) || !ids.every((id) => RECITER_ID.test(id))) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("order_quran_reciters", { p_ids: ids });
  if (error) return error.code === "40001" ? NEWER_CHANGE : said(error);
  refresh();
  return null;
}

/** A reciter's picture, by where it was sent, or none. */
export async function setRecitationPicture(id: string, path: string): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id) || typeof path !== "string") return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("set_quran_reciter_picture", {
    p_id: id,
    p_path: path,
  });
  if (error) return said(error);
  refresh();
  return null;
}

/** Asks the studio to draw a picture for a reciter, from what it should show or of its own choosing. */
export async function drawRecitationPicture(id: string, note: string): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!RECITER_ID.test(id) || typeof note !== "string") return NOT_SAVED_SHORT;
  if (note.trim().length > 2000) return "At most 2,000 characters.";
  const { error } = await (await authClient()).rpc("request_quran_reciter_picture", {
    p_reciter: id,
    p_note: note,
  });
  if (error) return said(error);
  revalidatePath(tabById("quran").href, "layout");
  return null;
}

/** A picture drawn for a reciter and not worn, removed with its file. */
export async function removeRecitationPicture(picture: string): Promise<string | null> {
  await requireViewer(toolById("quran-recitations").minimum);
  if (!isUuid(picture)) return NOT_SAVED_SHORT;
  const db = await authClient();
  const { data: path, error } = await db.rpc("remove_quran_reciter_picture", {
    p_picture: picture,
  });
  if (error) return said(error);
  const { error: left } = await db.storage.from(PICTURE_BUCKET).remove([path]);
  // One left behind is only space.
  if (left) console.error(`recitations: ${path} not removed`, left);
  revalidatePath(tabById("quran").href, "layout");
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

const HASH = /^[0-9a-f]{64}$/;

/**
 * An edition built in the viewer's browser and already kept in the Library's files, put where the
 * reader and the Library find it. The database checks the file is there and who may publish it.
 */
export async function publishEdition(
  key: string,
  built: { from: string; hash: string; size: number },
): Promise<string | null> {
  await requireViewer(toolById("quran-translations").minimum);
  const edition = typeof key === "string" ? editionOf(key) : null;
  if (
    !edition ||
    !HASH.test(built?.from) ||
    !HASH.test(built.hash) ||
    !Number.isSafeInteger(built.size)
  )
    return NOT_SAVED_SHORT;
  const t = TRANSLATIONS[edition.language];
  const { error } = await (await authClient()).rpc("publish_quran_edition", {
    p_key: key,
    p_hash: built.hash,
    p_size: built.size,
    p_built_from: built.from,
    // Its work in the Library, where a language alone has none yet; one there keeps its words.
    p_title: t.label,
    p_description: `Quran: The Final Testament in ${t.label} (${t.native}), the whole translation with its sura titles, subtitles and footnotes, as a PDF to read, print and share.`,
    p_position: Object.keys(TRANSLATIONS).indexOf(edition.language),
    p_meta: {
      language: edition.language,
      native: t.native,
      lang: t.lang,
      dir: t.dir,
      arabic: false,
    },
  });
  if (error) return said(error);
  refresh();
  revalidateTag(LIBRARY_TAG, { expire: 0 });
  return null;
}

/** Takes away an edition of two languages. Those a reader is offered are only ever built again. */
export async function removeEdition(key: string): Promise<string | null> {
  await requireViewer(toolById("quran-translations").minimum);
  if (typeof key !== "string" || !editionOf(key)?.beside) return NOT_SAVED_SHORT;
  const { error } = await (await authClient()).rpc("remove_quran_edition", { p_key: key });
  if (error) return said(error);
  refresh();
  return null;
}
