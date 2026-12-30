"use server";

import { isUuid } from "@ws/db";
import { APP_VERSION } from "@ws/db/contract";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { justMade } from "../../../../lib/dashboard/coded";
import { GONE, type Refusal, refusalOf } from "../../../../lib/dashboard/refusals";
import { tabById, toolById } from "../../../../lib/dashboard/tools";
import {
  DEFAULT_SYMBOL,
  type FeatureDraft,
  isLivePlatform,
  LEADS,
  MAX_EDITION_TITLE,
  MAX_FEATURE_BODY,
  MAX_FEATURE_TITLE,
  MAX_FEATURES,
  PICTURE,
  SYMBOL,
} from "./fields";
import { editionHref } from "./links";

/** The list and its sheets read what these change; the app reads the database itself. */
const refresh = () => revalidatePath(tabById("whats-new").href, "layout");

const saves = () => {
  const tool = toolById("whats-new");
  return tool.changes ?? tool.minimum;
};

const FORBIDDEN = /[!\u2013\u2014]/;
const NO_MARKS = "No exclamation marks or dashes.";
const NO_EDITION = "No such edition.";

/** What the database refuses, as the editor says it. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["whats_new_editions_version", "That version has an edition already."],
  ["needs a feature", "Add a feature before it is published."],
  ["keeps a feature", "A published edition keeps one feature. Take it back to a draft first."],
  ["features at most", `An edition holds ${MAX_FEATURES} features.`],
  ["not the edition's features", "The features changed. Reload and order them again."],
  GONE,
];

const said = (what: string, error: { message: string }) => {
  console.error(`${what}:`, error);
  return refusalOf(error, REFUSALS) ?? NOT_SAVED_SHORT;
};

/** A version as an edition keeps it, or what is wrong with it. */
function readVersion(value: unknown): { version: string } | { problem: string } {
  const version = typeof value === "string" ? value.trim() : "";
  return APP_VERSION.test(version)
    ? { version }
    : { problem: "A version is numbers between dots, as 4.5." };
}

/**
 * Begins an edition for a version of one app, a draft. Answers where it is, or what went wrong.
 */
export async function addEdition(
  value: unknown,
  platform: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireViewer(saves());
  const read = readVersion(value);
  if ("problem" in read) return { error: read.problem };
  if (!isLivePlatform(platform)) return { error: "Choose the app it is for." };
  const db = await authClient();
  const { data, error } = await db.rpc("save_whats_new_edition", {
    p_version: read.version,
    p_platform: platform,
  });
  if (error || !data) return { error: said("edition", error ?? { message: "no id" }) };
  refresh();
  return { href: editionHref(justMade(data)) };
}

/** Changes an edition's version or its title. Null once saved, else why not. */
export async function setEdition(
  id: unknown,
  key: "version" | "title",
  next: unknown,
): Promise<string | null> {
  await requireViewer(saves());
  if (typeof id !== "string" || !isUuid(id)) return NO_EDITION;
  const db = await authClient();
  const { data: was, error: gone } = await db
    .from("whats_new_editions")
    .select("version, title")
    .eq("id", id)
    .maybeSingle();
  if (gone || !was) return NO_EDITION;
  let { version, title } = was;
  if (key === "version") {
    const read = readVersion(next);
    if ("problem" in read) return read.problem;
    version = read.version;
  } else {
    title = typeof next === "string" ? next.trim() : "";
    if (title.length > MAX_EDITION_TITLE)
      return `A title is ${MAX_EDITION_TITLE} characters at most.`;
    if (FORBIDDEN.test(title)) return NO_MARKS;
  }
  const { error } = await db.rpc("save_whats_new_edition", {
    p_edition: id,
    p_version: version,
    p_title: title,
  });
  if (error) return said("edition", error);
  refresh();
  return null;
}

/** Publishes an edition or takes it back to a draft. */
export async function setEditionPublished(id: unknown, published: boolean): Promise<string | null> {
  await requireViewer(saves());
  if (typeof id !== "string" || !isUuid(id)) return NO_EDITION;
  const db = await authClient();
  const { error } = await db.rpc("set_whats_new_published", {
    p_edition: id,
    p_published: published,
  });
  if (error) return said("edition published", error);
  refresh();
  return null;
}

/** Removes an edition and its features. Null once it is gone. */
export async function removeEdition(id: unknown): Promise<string | null> {
  await requireViewer(saves());
  if (typeof id !== "string" || !isUuid(id)) return NO_EDITION;
  const db = await authClient();
  const { error } = await db.rpc("remove_whats_new_edition", { p_edition: id });
  if (error) {
    console.error("edition removal:", error);
    return "Not removed.";
  }
  refresh();
  return null;
}

/** What is wrong with a feature as its dialog wrote it, or its parts kept for the database. */
function readFeature(value: unknown) {
  if (!value || typeof value !== "object") return { problem: NOT_SAVED_SHORT } as const;
  const d = value as Partial<FeatureDraft>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const [title, body, picture, leads] = [
    text(d.title),
    text(d.body),
    text(d.picture),
    text(d.leads),
  ];
  const symbol = text(d.symbol) || DEFAULT_SYMBOL;
  if (!title || title.length > MAX_FEATURE_TITLE)
    return { problem: `A name is 1 to ${MAX_FEATURE_TITLE} characters.` } as const;
  if (!body || body.length > MAX_FEATURE_BODY)
    return { problem: `A line is 1 to ${MAX_FEATURE_BODY} characters.` } as const;
  if (/[\r\n]/.test(body)) return { problem: "A line is one line." } as const;
  if (FORBIDDEN.test(title) || FORBIDDEN.test(body)) return { problem: NO_MARKS } as const;
  if (!SYMBOL.test(symbol) || symbol.length > 60)
    return { problem: "A symbol is an SF Symbol's name, as book or bell.badge." } as const;
  if (picture && (!PICTURE.test(picture) || picture.length > 500))
    return { problem: "A picture is an https address." } as const;
  if (leads && (!LEADS.test(leads) || leads.length > 300))
    return { problem: "It opens a page on the site, as /quran/2." } as const;
  return { feature: { title, body, symbol, picture, leads } } as const;
}

/** Adds a feature to an edition, last, or with `id` rewrites one. Null once saved. */
export async function saveFeature(
  edition: unknown,
  id: unknown,
  value: unknown,
): Promise<string | null> {
  await requireViewer(saves());
  if (typeof edition !== "string" || !isUuid(edition)) return NO_EDITION;
  if (id !== null && (typeof id !== "string" || !isUuid(id))) return "No such feature.";
  const read = readFeature(value);
  if ("problem" in read) return read.problem;
  const f = read.feature;
  const db = await authClient();
  const { error } = await db.rpc("save_whats_new_feature", {
    ...(id ? { p_feature: id } : {}),
    p_edition: edition,
    p_title: f.title,
    p_body: f.body,
    p_symbol: f.symbol,
    ...(f.picture ? { p_image_url: f.picture } : {}),
    ...(f.leads ? { p_href: f.leads } : {}),
  });
  if (error) return said("feature", error);
  refresh();
  return null;
}

/** Removes a feature. Null once it is gone. */
export async function removeFeature(id: unknown): Promise<string | null> {
  await requireViewer(saves());
  if (typeof id !== "string" || !isUuid(id)) return "No such feature.";
  const db = await authClient();
  const { error } = await db.rpc("remove_whats_new_feature", { p_feature: id });
  if (error) return said("feature removal", error);
  refresh();
  return null;
}

/** Saves the order of an edition's features, every one of them. */
export async function orderFeatures(edition: unknown, ids: unknown): Promise<string | null> {
  await requireViewer(saves());
  if (typeof edition !== "string" || !isUuid(edition)) return NO_EDITION;
  if (!Array.isArray(ids) || !ids.every((i) => typeof i === "string" && isUuid(i)))
    return NOT_SAVED_SHORT;
  const db = await authClient();
  const { error } = await db.rpc("order_whats_new_features", { p_edition: edition, p_order: ids });
  if (error) return said("feature order", error);
  refresh();
  return null;
}
