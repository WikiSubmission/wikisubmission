// What a search reaches and what it finds: the scopes the site's one field narrows to, which the
// results, the overview and the chat all read, and the ranked results the `search` task answers.
import type { AiSource } from "./ai.ts";

/**
 * Everything, or one section of the Library. The scopes are the Library's sections, read from its
 * shelves wherever a search narrows (the service and the site each read them), never a list of
 * their own: a scope's id is the section's slug, a wire value (`in=` in the site's search address,
 * `scope` to the ai service), its label the section's title and its note the section's
 * description. Everything is the one scope that is not a shelf.
 */
export interface Scope {
  id: string;
  label: string;
  /** What the scope reaches, beneath its name in the scope menu. */
  note: string;
}

export type ScopeId = string;

export const EVERYTHING: ScopeId = "everything";
export const EVERYTHING_SCOPE: Scope = {
  id: EVERYTHING,
  label: "Everything",
  note: "Every section at once",
};

/** The scopes a list of sections makes: Everything, then each section in the Library's order. */
export const scopesOf = (
  sections: ReadonlyArray<{ slug: string; title: string; description?: string | null }>,
): Scope[] => [
  EVERYTHING_SCOPE,
  ...sections.map((s) => ({ id: s.slug, label: s.title, note: s.description || "" })),
];

/** A scope by its id among those given, or Everything for anything else. */
export const scopeIn = (scopes: ReadonlyArray<Scope>, raw: unknown): Scope =>
  scopes.find((s) => s.id === raw) ?? EVERYTHING_SCOPE;

/**
 * How much the reader's search favors a source past its shelf's weight, which the database
 * already leans by (its fourth root: the Quran's shelf, set to 3, counts 1.32). The Quran's lean is
 * that weight, set on the dashboard; its introduction and appendices, which explain it and whose
 * shelf has no weight of its own, count a tenth more. A nudge for what is about as close, never
 * enough to put a passage that merely shares a word above one that answers the query.
 */
export const SEARCH_PRIORITY: Readonly<Record<string, number>> = {
  appendices: 1.1,
};

/**
 * How near Scripture's best result must come to the closest result of all for Scripture to lead
 * the bodies under Everything, the others ordered by their best: within this share of it, it leads.
 * Scripture is what a reader most often comes for, but a verse is one short passage, and by
 * meaning alone a long article about a subject sits nearer a short query than the verse naming
 * it: for "Nineteen" a newsletter scored 0.72 and 74:30 0.59, so Archives and Community stood
 * above Scripture. A section's order only; Top match is still the closest result, wherever it is.
 * The app keeps the same share (`RankedHit.byBody`).
 */
export const SCRIPTURE_LEADS_WITHIN = 0.75;

/** The marks around the words a search matched in a place's text, as the database sets them. */
export const MATCH_OPEN = "⟦";
export const MATCH_CLOSE = "⟧";

/** One place inside a found document: a verse, a minute of a recording, a page of an issue. */
export interface SearchPlace {
  /** The passage's key. */
  id: string;
  /** Where it is and where it opens, as an answer's sources are read. */
  at: AiSource;
  /** Where in its document: "12:34", "Page 3", "2:255"; empty for a post. */
  locator: string;
  /** A window of its text around what matched, the matched words between the marks. */
  text: string;
}

/**
 * A document the search found, ranked by how well its best places answer the query. Where the
 * query reads as a line (three words or more, not a question unless quoted), one that holds it
 * word for word scores above every one that does not, so ranking by score keeps it first.
 */
export interface SearchHit {
  /** The library source: "recordings", "quran". */
  source: string;
  /** The Library section the document's work is shelved under: its slug, or null without a work. */
  section: string | null;
  title: string;
  /** Its author, or the blog it is from, when it names one. */
  credit?: string;
  /** Where the document itself opens, when it has an address. */
  url?: string;
  score: number;
  places: SearchPlace[];
}

export interface SearchResults {
  query: string;
  scope: ScopeId;
  /** Best first. Under Everything, the best few of each source. */
  hits: SearchHit[];
  /**
   * Whether the query's meaning ranked them, or its words alone (the embeddings were out of reach):
   * a ranking by words is shown but never kept, so the next ask has the meaning again.
   */
  byMeaning: boolean;
}

/** How many documents a scope's search answers at most, and how many of each source under Everything. */
export const SEARCH_LIMIT = 30;
export const SEARCH_EACH = 3;
