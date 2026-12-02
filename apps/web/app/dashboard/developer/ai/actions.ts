"use server";

import { isUuid } from "@ws/db";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { type ToolId, tabById, toolById } from "../../../../lib/dashboard/tools";
import { type DocumentPage, documentPage } from "./reads";
import { type Provider, rereadSpend } from "./spend";
import { isDocumentShow } from "./state";

/**
 * A source's state and a document's switch show across the tab (the overview, the sources, the
 * sheets, the Search tool's chips), so the whole tab is read again. The address comes from the
 * registry, so moving the tab cannot strand it.
 */
const refresh = () => revalidatePath(tabById("ai").href, "layout");

/**
 * The least role that saves in a tool, read from its registry entry, which the pages' closed
 * controls read too, so the two never disagree.
 */
const savesIn = (id: ToolId) => {
  const tool = toolById(id);
  return tool.changes ?? tool.minimum;
};

/** Whether this connector is enabled for indexing and retrieval. Library controls access. */
export type SourceState = "on" | "off";
const STATE: Record<SourceState, { enabled: boolean }> = {
  on: { enabled: true },
  off: { enabled: false },
};

/**
 * Each change answers with what went wrong, in the dashboard's words, or null once a row was
 * written. A refusal is returned rather than thrown: a production build replaces a thrown
 * action's message with a generic one, so the control could never say why. An update that matched
 * no row (gone since the sheet opened, or refused by the table's policy) is not a save.
 */
async function saved(
  write: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  what: string,
): Promise<string | null> {
  const { data, error } = await write;
  if (error) {
    console.error(`${what}:`, error);
    return NOT_SAVED_SHORT;
  }
  if (!data?.length) return `No such ${what}.`;
  refresh();
  return null;
}

/** An admin sets whether a connector is enabled. */
export async function setSourceState(id: unknown, state: unknown): Promise<string | null> {
  await requireViewer(savesIn("submissionai"));
  if (typeof id !== "string") return "No such source.";
  if (typeof state !== "string" || !Object.hasOwn(STATE, state)) return "Choose on or off.";
  const db = await authClient();
  return saved(
    db
      .from("ai_sources")
      .update(STATE[state as SourceState])
      .eq("id", id)
      .select("id"),
    "source",
  );
}

/**
 * An admin sets how a shelf answers: whether its works are in answers at all, and how much its
 * passages count (0 to 5, 1 even), or that a series counts as its section does (`inherit`). The
 * tab reads again, as for a source or a document, so a later visit shows the choice.
 */
export async function setShelfAi(
  id: unknown,
  change: { enabled?: boolean; weight?: number; inherit?: boolean },
): Promise<string | null> {
  await requireViewer(savesIn("submissionai"));
  if (!isUuid(id)) return "No such shelf.";
  if (change.enabled !== undefined && typeof change.enabled !== "boolean")
    return "Choose on or off.";
  if (
    change.weight !== undefined &&
    (typeof change.weight !== "number" ||
      !Number.isFinite(change.weight) ||
      change.weight < 0 ||
      change.weight > 5)
  )
    return "A weight is a number from 0 to 5.";
  const db = await authClient();
  const { error } = await db.rpc("set_library_shelf_ai", {
    p_shelf: id,
    ...(change.enabled !== undefined ? { p_enabled: change.enabled } : {}),
    ...(change.weight !== undefined ? { p_weight: change.weight } : {}),
    p_inherit: change.inherit === true,
  });
  if (error) {
    if (error.message.includes("no such shelf")) return "No such shelf.";
    console.error("shelf:", error);
    return NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}

/** An admin turns one document on or off; the indexer keeps its passages either way. */
export async function setDocumentEnabled(id: unknown, enabled: unknown): Promise<string | null> {
  await requireViewer(savesIn("submissionai"));
  if (!isUuid(id)) return "No such document.";
  if (typeof enabled !== "boolean") return "Choose on or off.";
  const db = await authClient();
  return saved(db.from("ai_documents").update({ enabled }).eq("id", id).select("id"), "document");
}

/**
 * A source's next page of documents, or a new search: what the browser sends is checked, not
 * trusted. Developers open the tool, so they may page it.
 */
export async function findDocuments(
  source: unknown,
  query: unknown,
  offset: unknown,
  show: unknown,
): Promise<DocumentPage> {
  await requireViewer(toolById("submissionai").minimum);
  if (typeof source !== "string" || !source) return { documents: [], total: 0 };
  return documentPage(
    source,
    typeof query === "string" ? query : "",
    typeof offset === "number" && Number.isInteger(offset) && offset >= 0 ? offset : 0,
    isDocumentShow(show) ? show : null,
  );
}

/**
 * A developer asks for a provider's bill again, from Refresh beneath its table. The read is
 * made at once unless the provider is rate limiting the organization or the last one is under
 * a minute old; what came back is said in the control's words, and a fresh read redraws the tab.
 */
export async function refreshSpend(provider: unknown): Promise<string | null> {
  await requireViewer(toolById("external").minimum);
  if (provider !== "claude" && provider !== "openai") return "No such provider.";
  const why = await rereadSpend(provider as Provider);
  if (!why) refresh();
  return why;
}
