"use server";

// A work itself on the Library's dashboard: adding one from its source, its
// facts, its publication, its AI preface, a hosting request, its parts, and its removal.

import { isUuid, type Json, LIBRARY_FORMATS, librarySlug } from "@ws/db";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { toolById } from "../../../../../lib/dashboard/tools";
import { refusal, sourceRefused } from "./common";

/** The Works tool's own gate, so raising the tool's minimum moves its saves with it. */
const gate = () => requireViewer(toolById("library-works").minimum);

/** A file kept in Storage, or a link to where the work lives. */
export type SourceInput = {
  kind: string;
  label: string;
  url?: string;
  storage_path?: string;
  file_hash?: string;
  media_type?: string;
  size_bytes?: number;
};

/** A work just added: its row, what reading its file needs, and its source where that failed. */
export type Added = {
  work: string;
  revision: number;
  resource: string | null;
  /** Why the file or link was not added, though the work was. */
  problem: string | null;
};

/** The kind a shelf mostly holds, which a work added to it starts as. */
async function usualFormat(db: Awaited<ReturnType<typeof authClient>>, shelf: string) {
  const { data } = await db
    .from("library_works")
    .select("format")
    .eq("shelf_id", shelf)
    .order("created_at", { ascending: false })
    .limit(200);
  const tally = new Map<string, number>();
  for (const { format } of data ?? []) tally.set(format, (tally.get(format) ?? 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "document";
}

/**
 * Add a work to a shelf from a file, a link or its title alone. It starts unlisted, as the kind
 * its shelf mostly holds, or a recording where its source is one, and the rest is said on its
 * page. A file the Library already keeps is refused with the name of the work that has it.
 */
export async function addWork(
  shelf: string,
  named: string,
  source: SourceInput | null,
): Promise<Added | { error: string }> {
  await gate();
  const title = named.trim().slice(0, 500);
  if (!title) return { error: "Give the work a title." };
  if (!isUuid(shelf)) return { error: "Choose where it goes." };
  if (source && sourceRefused(source)) return { error: "That source cannot be added." };
  const db = await authClient();
  if (source?.file_hash) {
    const { data: twin } = await db
      .from("library_resources")
      .select("library_works(title)")
      .eq("file_hash", source.file_hash)
      .limit(1)
      .maybeSingle();
    if (twin) return { error: `Already in the Library as ${twin.library_works.title}.` };
  }
  const recorded = source?.kind === "audio" || source?.kind === "video";
  const usual = recorded ? "recording" : await usualFormat(db, shelf);
  // A paper kept beside recordings is not one of them.
  const written = ["pdf", "text"].includes(source?.kind ?? "");
  const { data: work, error } = await db.rpc("save_library_work", {
    p_revision: 0,
    p_data: {
      title,
      slug: `${librarySlug(title)}-${crypto.randomUUID().slice(0, 8)}`,
      shelf,
      format: written && usual === "recording" ? "document" : usual,
      status: "unlisted",
    },
  });
  const why = refusal(error);
  if (why || !work) return { error: why ?? "Not added." };
  let resource: string | null = null;
  let problem: string | null = null;
  if (source) {
    const added = await db.rpc("add_library_resource", { p_work: work, p_data: source });
    if (added.error || !added.data) problem = refusal(added.error) ?? "Its file was not added.";
    else resource = added.data;
  }
  const { data: now } = await db.from("library_works").select("revision").eq("id", work).single();
  return { work, revision: now?.revision ?? 1, resource, problem };
}

const FIELDS = ["title", "publisher", "format", "description", "published_on", "shelf"];

/** Change one of a work's facts. */
export async function saveWork(work: string, revision: number, key: string, value: string) {
  await gate();
  if (!isUuid(work) || !FIELDS.includes(key)) return "Choose a fact to change.";
  if (key === "title" && !value.trim()) return "Give the work a title.";
  if (value.length > (key === "description" ? 10000 : 500)) return "That is too long.";
  if (key === "format" && !LIBRARY_FORMATS.some((f) => f === value)) return "Choose a kind.";
  if (key === "shelf" && !isUuid(value)) return "Choose a shelf.";
  if (key === "published_on" && value && !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return "Give the date as year, month and day.";
  const { error } = await (await authClient()).rpc("save_library_work", {
    p_work: work,
    p_revision: revision,
    p_data: { [key]: value.trim() },
  });
  return refusal(error);
}

export async function publishWork(
  work: string,
  revision: number,
  status: string,
  access: string,
  allowed: boolean,
) {
  await gate();
  if (
    !isUuid(work) ||
    !["published", "unlisted"].includes(status) ||
    !["public", "staff"].includes(access)
  )
    return "Choose a work.";
  const { error } = await (await authClient()).rpc("set_library_publication", {
    p_work: work,
    p_revision: revision,
    p_status: status,
    p_access: access,
    p_ai_allowed: allowed,
  });
  return refusal(error);
}

/**
 * Lists a work in the Library or takes it off, from a shelf's list of works, as its own sheet's
 * Listed switch does: its access and AI allowance stay as they are, read afresh with its revision.
 */
export async function setWorkListed(work: string, listed: boolean) {
  await gate();
  if (!isUuid(work)) return "Choose a work.";
  const db = await authClient();
  const { data, error } = await db
    .from("library_works")
    .select("revision, access, ai_allowed")
    .eq("id", work)
    .maybeSingle();
  if (error || !data) return "The work could not be read. Try again.";
  return publishWork(
    work,
    data.revision,
    listed ? "published" : "unlisted",
    data.access,
    data.ai_allowed,
  );
}

/** What SubmissionAI keeps in mind whenever it uses this work's text in an answer. */
export async function setAiPreface(work: string, revision: number, text: string) {
  await requireViewer("admin");
  if (!isUuid(work)) return "Choose a work.";
  if (text.length > 2000) return "Keep the preface to 2,000 characters.";
  const { error } = await (await authClient()).rpc("set_library_ai_preface", {
    p_work: work,
    p_revision: revision,
    p_text: text,
  });
  return refusal(error);
}

/**
 * Asks that a recording the Library only links to be hosted here. The dashboard cannot fetch from
 * YouTube; the media run on a laptop (`pnpm db library:media`) can, and it takes what was asked
 * for first.
 */
export async function requestHosting(work: string, revision: number) {
  await gate();
  if (!isUuid(work)) return "Choose a work.";
  const { error } = await (await authClient()).rpc("request_library_hosting", {
    p_work: work,
    p_revision: revision,
  });
  return refusal(error);
}

export async function removeWork(work: string) {
  await requireViewer("developer");
  if (!isUuid(work)) return "Choose a work.";
  const { error } = await (await authClient()).rpc("remove_library_work", { p_work: work });
  return refusal(error);
}

export async function savePart(work: string, revision: number, position: number, part: Json) {
  await gate();
  if (!isUuid(work) || !Number.isInteger(position) || position < -1) return "Choose a part.";
  const { error } = await (await authClient()).rpc("save_library_part", {
    p_work: work,
    p_revision: revision,
    p_position: position,
    p_data: part,
  });
  return refusal(error);
}

export async function removePart(work: string, revision: number, position: number) {
  await gate();
  if (!isUuid(work) || !Number.isInteger(position)) return "Choose a part.";
  const { error } = await (await authClient()).rpc("remove_library_part", {
    p_work: work,
    p_revision: revision,
    p_position: position,
  });
  return refusal(error);
}
