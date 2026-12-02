import {
  EVERYTHING,
  EVERYTHING_SCOPE,
  type Scope,
  type ScopeId,
  scopeIn,
  scopesOf,
} from "@ws/db/contract";
import { aiConfigured } from "../ai";
import { plainState, type ReaderState, searchHref } from "../reader/href";
import { settingsParams, withQuery, writeParams } from "../reader/params";

/**
 * The scopes are the Library's sections, read from its shelves: the site reads them once a
 * request (`siteScopes`, server side) and hands them to its client components (`ScopesProvider`,
 * `useScopes`). Nothing here names a section.
 */
export { EVERYTHING, EVERYTHING_SCOPE, type Scope, type ScopeId, scopeIn, scopesOf };

/** A scope's label among the scopes given, or Everything's for one they do not know. */
export const scopeLabel = (scopes: ReadonlyArray<Scope>, id: ScopeId) => scopeIn(scopes, id).label;

/**
 * Where a search in a scope lives: the site's results page at `/search`, the Quran included, so a
 * reader who narrows a search there stays there. Inside the reader (`reader`), a search in the
 * Quran is the reader's own results page instead. Without an AI service there is nothing to rank
 * the library with, so every search is the reader's. The reader's settings ride along either way,
 * so a search in French run again from History or Recent is searched in French. `rows` asks for
 * more of the Quran's matches than the closest 100.
 */
export function scopedSearchHref(
  query: string,
  scope: ScopeId,
  state: ReaderState = plainState,
  { reader = false, rows }: { reader?: boolean; rows?: number } = {},
) {
  if ((reader && scope === "scripture") || !aiConfigured)
    return searchHref(state, query, undefined, rows);
  const params = writeParams({ q: query, ...(rows ? { n: rows } : {}) }, settingsParams(state));
  if (scope !== EVERYTHING) params.set("in", scope);
  return withQuery("/search", params);
}

const ASKS =
  /^(who|what|why|how|when|where|which|whom|whose|is|are|was|were|do|does|did|can|could|should|would|will|explain|tell|define|describe|compare)\b/i;

/** Whether a query reads as a question, which SubmissionAI is offered to answer. */
export const asksQuestion = (raw: string) => {
  const q = raw.trim();
  return q.endsWith("?") || (ASKS.test(q) && q.split(/\s+/).length >= 3);
};

/**
 * How a query is read, said while it is searched: a question is answered by meaning, a quoted
 * phrase is looked for whole, a quoted word stands whole, and a word after a minus is left out.
 */
export function readQuery(raw: string): string {
  const q = raw.trim();
  const leaving = /(^|\s)-\S/.test(q) ? ", leaving out what follows a minus" : "";
  if (asksQuestion(q)) return `Read as a question${leaving}`;
  if (/"[^"]*\s[^"]*"/.test(q)) return `Read as a phrase${leaving}`;
  if (/"[^"\s]+"/.test(q)) return `Read as a whole word${leaving}`;
  return `Read as ${q.split(/\s+/).length > 1 ? "words" : "a word"}${leaving}`;
}
