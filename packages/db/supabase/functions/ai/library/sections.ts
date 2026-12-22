// The Library's sections as the service reads them: the scopes a search, an overview or a chat
// narrows to. Read from the shelves once a minute, so a section added or reordered on the
// dashboard is a scope at once, and nothing here names one.

import { EVERYTHING_SCOPE, type Scope, scopeIn, scopesOf } from "../../_shared/contract/index.ts";
import { warn } from "../../_shared/log.ts";
import { AiError } from "../errors.ts";
import { publicDb } from "./db.ts";

const FRESH_MS = 60_000;
let known: Scope[] = [EVERYTHING_SCOPE];
let readAt = 0;
let unavailable = false;
let reading: Promise<void> | null = null;

/** Reads the sections if the last read is stale; a failed read keeps the last list. */
export async function loadSections(signal?: AbortSignal): Promise<void> {
  if (Date.now() - readAt < FRESH_MS) return;
  if (reading) return reading;
  reading = (async () => {
    try {
      const read = publicDb()
        .from("library_shelves")
        .select("slug,title,description,position")
        .is("parent_id", null)
        .order("position")
        .order("title")
        .limit(50);
      const { data, error } = await (signal ? read.abortSignal(signal) : read);
      if (error) throw new Error(error.message);
      known = scopesOf(data ?? []);
      unavailable = false;
      readAt = Date.now();
    } catch (error) {
      unavailable = true;
      warn("sections", error);
      // Read again on the next request rather than in a minute.
      readAt = known.length > 1 ? Date.now() - FRESH_MS + 5_000 : 0;
    } finally {
      reading = null;
    }
  })();
  return reading;
}

/** The scopes as last read: Everything, then the sections in the Library's order. */
export const scopes = (): Scope[] => known;

/** An unknown section falls back to Everything only when the list could be read. */
export function scopeOf(raw: unknown): Scope {
  const scope = scopeIn(known, raw);
  if (unavailable && typeof raw === "string" && raw && scope.id !== raw) {
    throw new AiError("upstream", "The Library sections are temporarily unavailable.");
  }
  return scope;
}
