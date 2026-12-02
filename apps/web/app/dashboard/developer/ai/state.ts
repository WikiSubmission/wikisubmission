import type { GeometryTone } from "@ws/ui";
import type { SourceState } from "./actions";

/** A connector's indexing switch. */
export const stateOf = (s: { enabled: boolean | null }): SourceState => (s.enabled ? "on" : "off");

/** Each state as it is named and explained, wherever a source's state is shown or chosen. */
export const STATES: ReadonlyArray<{ id: SourceState; label: string; note: string }> = [
  { id: "on", label: "On", note: "Enabled for indexing and retrieval" },
  { id: "off", label: "Off", note: "Nothing reads it" },
];

export const stateLabel = (s: SourceState) => STATES.find((x) => x.id === s)?.label ?? s;

/** The weights offered, each with its name: 1 counts a source evenly, below less, above more. */
export const WEIGHTS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0.5, label: "Less" },
  { value: 1, label: "Even" },
  { value: 1.5, label: "More" },
  { value: 2, label: "Much more" },
  { value: 3, label: "Most" },
];

/**
 * The tile tones a share bar draws the Library's sections in, in the sections' own order: one tone
 * a section, so they read apart, and round again past six.
 */
const TONES: readonly GeometryTone[] = ["indigo", "amber", "teal", "rose", "sage", "plum"];
export const toneAt = (index: number): GeometryTone => TONES[index % TONES.length] ?? "indigo";

/** Documents drawn at once: a source's table pages on the server, so one of thousands stays quick. */
export const DOCUMENT_PAGE = 50;

/** What a source's documents can be narrowed to: those turned off, those the indexer could not read. */
export type DocumentShow = "off" | "failed";
export const DOCUMENT_SHOWS: ReadonlyArray<{ id: DocumentShow; label: string }> = [
  { id: "off", label: "Off" },
  { id: "failed", label: "Not indexed" },
];
export const isDocumentShow = (value: unknown): value is DocumentShow =>
  DOCUMENT_SHOWS.some((s) => s.id === value);

/**
 * Words to find a document by, as a quoted PostgREST `ilike` value inside an `or` filter. A quote
 * or a backslash would end the value, and a star or a percent sign would widen it, so they are
 * dropped; a comma, a slash or a period stays, since titles and keys are written with them. Null
 * when nothing is left to search for.
 */
export function documentPattern(query: string): string | null {
  const words = query
    .replace(/["\\*%]/g, "")
    .trim()
    .slice(0, 100);
  return words ? `"*${words}*"` : null;
}
