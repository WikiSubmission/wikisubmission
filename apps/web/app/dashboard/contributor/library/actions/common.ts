// What the Library's dashboard actions share: the pages' refresh, a refusal in a person's words,
// what a source must be, and the credit of a work to an author, which adding a work and crediting
// one both do. Not a server action module itself: its exports are values the action modules read.

import { isUuid, librarySlug } from "@ws/db";
import { revalidatePath, revalidateTag } from "next/cache";
import { NOT_SAVED } from "../../../../../content/errors";
import type { authClient } from "../../../../../lib/auth/server";
import { NEWER_CHANGE, type Refusal, refusalOf } from "../../../../../lib/dashboard/refusals";
import { tabById } from "../../../../../lib/dashboard/tools";
import { LIBRARY_TAG } from "../../../../../lib/library";
import { CACHE_TAG } from "../../../../../lib/quran";
import type { SourceInput } from "./works";

/**
 * The pages a save shows on. `counts` is whether the save can change what the topics count: the
 * topics and their counts of works are a day's cache under the Quran's tag (lib/quran/topics.ts),
 * which a work published, hidden or filed under a topic changes, and a shelf renamed, switched or
 * put in a new order does not, so the Quran's whole cache is not emptied for those.
 */
const refresh = (counts: boolean) => {
  revalidatePath(tabById("library").href, "layout");
  if (counts) revalidateTag(CACHE_TAG, { expire: 0 });
  revalidateTag(LIBRARY_TAG, { expire: 0 });
};

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["changed since", NEWER_CHANGE],
  ["external public links", "Linked to a public source, so it stays public."],
  ["text is required", "Add its text before using it in AI."],
  ["only an empty shelf", "Move its works and series elsewhere first."],
  ["a file of the same type", "Choose a file of the same type, since its link names it."],
  ["already a source", "This work already has that file."],
  ["domain reader", "Correct this text in the Quran reader."],
];

/**
 * A refusal in the words a person reads, or null once saved (and the pages refreshed). A save of
 * the shelves alone passes `counts` false (see `refresh`).
 */
export const refusal = (error: { message: string; code?: string } | null, counts = true) => {
  if (!error) {
    refresh(counts);
    return null;
  }
  if (error.code === "23505") return "That name is already in use.";
  const known = refusalOf(error, REFUSALS);
  if (known) return known;
  // Read after the table: a shelf's own "only an empty shelf" is said there first.
  if (/only (a|an) /.test(error.message)) return "Your role cannot make this change.";
  console.error("Library save:", error);
  return NOT_SAVED;
};

export const RESOURCE_KINDS = ["pdf", "audio", "video", "text", "transcript", "original"];
export const sourceRefused = (s: SourceInput) =>
  !RESOURCE_KINDS.includes(s.kind) ||
  s.label.length > 500 ||
  (s.url !== undefined && !/^https:\/\//.test(s.url)) ||
  (s.storage_path !== undefined && !/^files\/[a-f0-9]{64}\.[a-z0-9]{1,5}$/.test(s.storage_path)) ||
  (s.url === undefined && s.storage_path === undefined);

/** Credits a work to an author, naming a new author first where none is chosen; says who. */
export async function credit(
  db: Awaited<ReturnType<typeof authClient>>,
  work: string,
  author: string | null,
  name: string,
): Promise<{ error: string; id?: string } | { id: string }> {
  let id = author;
  if (!id) {
    const given = name.trim();
    if (!given || given.length > 500) return { error: "Name the author." };
    // A name typed whole that someone already has is theirs, never a twin.
    const { data: held } = await db
      .from("library_authors")
      .select("id")
      .ilike("name", given.replace(/[\\%_]/g, "\\$&"))
      .limit(1)
      .maybeSingle();
    id = held?.id ?? null;
  }
  if (!id) {
    const given = name.trim();
    const made = await db.rpc("save_library_author", {
      p_revision: 0,
      p_name: given,
      p_slug: librarySlug(given),
    });
    if (made.error || !made.data) return { error: refusal(made.error) ?? "Not added." };
    id = made.data;
  }
  if (!isUuid(id)) return { error: "Choose an author." };
  const { error } = await db.rpc("set_library_author", {
    p_work: work,
    p_author: id,
    p_link: true,
  });
  const why = refusal(error);
  // A new author made but not linked is named, so a retry links it rather than making another.
  return why ? { error: why, id } : { id };
}
