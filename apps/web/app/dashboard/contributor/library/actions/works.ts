"use server";

// A work itself on the Library's dashboard: adding one with its first credit and source, its
// facts, its publication, its AI preface, a hosting request, its parts, and its removal.

import { isUuid, type Json, LIBRARY_FORMATS, librarySlug } from "@ws/db";
import { isCreditRole } from "@ws/db/contract";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { justMade } from "../../../../../lib/dashboard/coded";
import { toolById } from "../../../../../lib/dashboard/tools";
import { workHref } from "../links";
import { credit, refusal, sourceRefused } from "./common";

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

/** What a new work starts with: its place, its credits, and the file or link it comes from. */
export type NewWork = {
  title: string;
  shelf: string;
  format: string;
  credit: FirstCredit | null;
  published_on: string;
  description: string;
  listed: boolean;
};

/** A work's first credit as the Add a work form takes it: an author there is, or a new name. */
export type FirstCredit = { author: string | null; name: string; role: string };

/**
 * What an added work still lacks: the credit and the source that did not go through, each to try
 * again, and why. A credit whose author was made names it, so a retry does not make another.
 */
export type Unfinished = {
  credit: FirstCredit | null;
  source: SourceInput | null;
  problems: string[];
};

/** Add a work, its first credit and its first source in one step, and say where its sheet is. */
export async function addWork(input: NewWork, source: SourceInput | null) {
  await gate();
  const title = input.title.trim();
  if (!title || title.length > 500) return { error: "Give the work a title." };
  if (!isUuid(input.shelf)) return { error: "Choose where it goes." };
  if (!LIBRARY_FORMATS.some((f) => f === input.format)) return { error: "Choose what kind it is." };
  if (input.published_on && !/^\d{4}-\d{2}-\d{2}$/.test(input.published_on))
    return { error: "Give the date as year, month and day." };
  const refused = given(input.credit, source);
  if (refused) return { error: refused };
  const db = await authClient();
  const { data: work, error } = await db.rpc("save_library_work", {
    p_revision: 0,
    p_data: {
      title,
      slug: `${librarySlug(title)}-${crypto.randomUUID().slice(0, 8)}`,
      shelf: input.shelf,
      format: input.format,
      description: input.description.trim().slice(0, 10000),
      published_on: input.published_on,
      status: input.listed ? "published" : "unlisted",
    },
  });
  const why = refusal(error);
  if (why || !work) return { error: why ?? "Not added." };
  return {
    href: workHref(justMade(work)),
    work,
    ...(await attach(db, work, input.credit, source)),
  };
}

/** Try again what an added work lacks: its credit, its source, or both. */
export async function finishWork(
  work: string,
  first: FirstCredit | null,
  source: SourceInput | null,
) {
  await gate();
  if (!isUuid(work)) return { error: "Choose a work." };
  const refused = given(first, source);
  if (refused) return { error: refused };
  return {
    href: workHref(justMade(work)),
    work,
    ...(await attach(await authClient(), work, first, source)),
  };
}

/** Why a credit or a source cannot be taken as given, or null. */
function given(first: FirstCredit | null, source: SourceInput | null) {
  if (source && sourceRefused(source)) return "That source cannot be added.";
  if (first && (!isCreditRole(first.role) || (first.author !== null && !isUuid(first.author))))
    return "Choose who made it.";
  return null;
}

/**
 * Credits the work and adds its source, each tried whatever became of the other, and says what
 * did not go through, with the work's revision and the source's row for reading its text.
 */
async function attach(
  db: Awaited<ReturnType<typeof authClient>>,
  work: string,
  first: FirstCredit | null,
  source: SourceInput | null,
): Promise<Unfinished & { revision: number; resource: string | null }> {
  const left: Unfinished = { credit: null, source: null, problems: [] };
  if (first) {
    const credited = await credit(db, work, first.author, first.name);
    const roled =
      "error" in credited || first.role === "author"
        ? null
        : refusal(
            (
              await db.rpc("set_library_author_role", {
                p_work: work,
                p_author: credited.id,
                p_role: first.role,
              })
            ).error,
          );
    const unsaid = "error" in credited ? credited.error : roled;
    if (unsaid) {
      left.credit = { ...first, author: credited.id ?? first.author };
      left.problems.push(`Not credited: ${unsaid}`);
    }
  }
  let resource: string | null = null;
  if (source) {
    const { data, error } = await db.rpc("add_library_resource", { p_work: work, p_data: source });
    if (error || !data) {
      left.source = source;
      left.problems.push(`Its source was not added: ${refusal(error) ?? "Try again."}`);
    } else resource = data;
  }
  const { data: added } = await db.from("library_works").select("revision").eq("id", work).single();
  return { ...left, revision: added?.revision ?? 1, resource };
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
