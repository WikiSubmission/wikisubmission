import { ASK_ACTION } from "../../content/assistant";
import { scopeExamples } from "../../content/search";
import { aiConfigured } from "../ai";
import { chatHref, plainState } from "../reader/href";
import { asksQuestion } from "./questions";
import { quranTarget } from "./quran";
import { EVERYTHING, type Scope, type ScopeId, scopedSearchHref, scopeLabel } from "./scopes";
import { siteTarget } from "./site";
import type { SearchSuggestion, SearchTarget } from "./types";

/**
 * The targets that name things as a query is typed (a verse key, a sura, an appendix by title, the
 * site's own places, an artist or a track), in the order their suggestions are offered. Search itself reaches every scope (`scopes.ts`); a target
 * is what makes the options above the field. A body of material with names worth suggesting (the
 * Bible's books) joins by adding its target here.
 */
export const TARGETS: readonly SearchTarget[] = [quranTarget, siteTarget];

const MAX_SUGGESTIONS = 10;

/** What each target loaded for suggesting, by target id. */
export type TargetContexts = Record<string, unknown>;

/** Each target's lists as they load, by id, kept for as long as the page is open. */
const loads = new Map<string, Promise<unknown>>();

/**
 * Loads every target's lists once per page. A target that fails is left out of suggestions and
 * forgotten, so the next time search opens it is asked again; the search itself still runs.
 */
export async function loadTargets(): Promise<TargetContexts> {
  const entries = await Promise.all(
    TARGETS.map(async (t) => {
      let load = loads.get(t.id);
      if (!load) {
        load = t.load().catch((error: unknown) => {
          loads.delete(t.id);
          throw error;
        });
        loads.set(t.id, load);
      }
      try {
        return [t.id, await load] as const;
      } catch {
        return null;
      }
    }),
  );
  return Object.fromEntries(entries.filter((e) => e !== null));
}

/** The search itself in a scope: the query's words, and where they are looked for. */
export const searchOption = (
  query: string,
  scope: ScopeId,
  scopes: ReadonlyArray<Scope>,
): SearchSuggestion => ({
  id: "search",
  label: query,
  meta: scope === EVERYTHING ? "Everything" : `In ${scopeLabel(scopes, scope)}`,
  kind: "search",
  href: scopedSearchHref(query, scope),
});

/** The words handed to SubmissionAI, offered with every search; the row leads when they ask. */
export const askOption = (query: string): SearchSuggestion | null =>
  aiConfigured
    ? { id: "ask", label: query, meta: ASK_ACTION, kind: "ask", href: chatHref(plainState, query) }
    : null;

/** What the whole-word row says it does. */
export const WHOLE_WORD = "The word alone";

/** A single word of three letters or more, with no quotes yet, which the Quran's search can take whole. */
export const wholeWord = (query: string) => /^[\p{L}\p{M}']{3,}$/u.test(query);

/**
 * One word searched whole, in quotes, so "read" finds no bread: offered in Everything and in
 * Scripture, where the Quran's search reads the quotes. `href` is the search's own address where
 * the reader's dock has one.
 */
export const wholeWordOption = (
  query: string,
  scope: ScopeId,
  href = scopedSearchHref(`"${query}"`, scope),
): SearchSuggestion | null =>
  wholeWord(query) && (scope === EVERYTHING || scope === "scripture")
    ? { id: "word", label: `"${query}"`, meta: WHOLE_WORD, kind: "word", href }
    : null;

/** The same search in another scope, as its row says it. */
const inScope = (query: string, s: Scope): SearchSuggestion => ({
  id: `scope-${s.id}`,
  label: query,
  meta: s.id === EVERYTHING ? "Everything" : `In ${s.label}`,
  kind: "search" as const,
  href: scopedSearchHref(query, s.id),
});

/**
 * The same search over everything, where a scope narrows it: the way back out, offered right after
 * the search and SubmissionAI, ahead of Scripture and the other scopes, as the app offers it.
 */
export const everythingOption = (
  query: string,
  scope: ScopeId,
  scopes: ReadonlyArray<Scope>,
): SearchSuggestion[] => {
  const all = scopes.find((s) => s.id === EVERYTHING);
  return aiConfigured && all && scope !== EVERYTHING ? [inScope(query, all)] : [];
};

/**
 * The same search in Scripture, where another scope is searched: the Quran's own words, offered
 * right after the ways to search and ask, ahead of the other scopes (`scopeOptions`), as the app
 * offers it.
 */
export const scriptureOption = (
  query: string,
  scope: ScopeId,
  scopes: ReadonlyArray<Scope>,
): SearchSuggestion[] => {
  const scripture = scopes.find((s) => s.id === "scripture");
  return aiConfigured && scripture && scope !== "scripture" ? [inScope(query, scripture)] : [];
};

/**
 * The same search in each other scope but Everything and Scripture, which stand higher
 * (`everythingOption`, `scriptureOption`): the way to aim a search at one section without opening
 * the scope menu, offered last, so what the words name stands before them.
 */
export const scopeOptions = (
  query: string,
  scope: ScopeId,
  scopes: ReadonlyArray<Scope>,
): SearchSuggestion[] =>
  aiConfigured
    ? scopes
        .filter((s) => s.id !== scope && s.id !== EVERYTHING && s.id !== "scripture")
        .map((s) => inScope(query, s))
    : [];

/**
 * The search and SubmissionAI together: the search leads, and Enter runs it, unless the words
 * read as a question, when asking leads.
 */
export const searchAndAsk = (search: SearchSuggestion, ask: SearchSuggestion | null) =>
  ask && asksQuestion(search.label) ? [ask, search] : ask ? [search, ask] : [search];

/**
 * The site search's options for a query in a scope: what it names outright first, then the search
 * itself and SubmissionAI (asking leads when the words read as a question), the same search in
 * Scripture where another scope is searched, the word alone where it is one, then what the words
 * name by title, then the same search in each other scope.
 * Targets speak only in a scope they belong to, or in Everything. The first is what Enter chooses.
 */
export function siteSuggestions(
  raw: string,
  contexts: TargetContexts,
  scope: ScopeId,
  scopes: ReadonlyArray<Scope>,
): SearchSuggestion[] {
  const query = raw.trim();
  if (!query) return [];
  const answers = TARGETS.flatMap((t) =>
    t.id in contexts && (scope === EVERYTHING || scope === t.id)
      ? [t.suggest(query, contexts[t.id])]
      : [],
  );
  const whole = wholeWordOption(query, scope);
  return [
    ...answers.flatMap((a) => a.exact),
    ...searchAndAsk(searchOption(query, scope, scopes), askOption(query)),
    ...scriptureOption(query, scope, scopes),
    ...(whole ? [whole] : []),
    ...answers.flatMap((a) => a.related),
    ...scopeOptions(query, scope, scopes),
  ].slice(0, MAX_SUGGESTIONS);
}

/** Queries worth trying in a scope, shown before anything is typed. */
export const siteExamples = (scope: ScopeId = EVERYTHING) =>
  !aiConfigured ? scopeExamples("scripture") : scopeExamples(scope);

/**
 * The field's placeholder in a scope. Short, since on a phone the scope's own name takes part of
 * the field: the scope says where, the placeholder only what to do.
 */
export const sitePlaceholder = (scope: ScopeId, scopes: ReadonlyArray<Scope>) =>
  scope === "scripture" || !aiConfigured
    ? quranTarget.placeholder
    : scope === EVERYTHING
      ? "Search or ask"
      : `Search ${scopeLabel(scopes, scope)}`;
