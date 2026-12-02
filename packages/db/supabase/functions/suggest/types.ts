import type { Db, Row } from "../_shared/db.ts";
import type { Subject } from "../_shared/subjects.ts";
import type { Kind, Section } from "./shelves.ts";

export interface Proposal {
  section: Section;
  slot: string;
  kind: Kind;
  title: string;
  note: string;
  chapter: number | null;
  verse: number | null;
  appendix: number | null;
}

export type Card = Pick<
  Row<"quran_suggestions">,
  | "slot"
  | "section"
  | "kind"
  | "title"
  | "note"
  | "topic_id"
  | "chapter_number"
  | "verse_number"
  | "appendix_number"
  | "query"
  | "position"
> & { section: Section; kind: Kind };

/** What a run can be handed for a test: another fetch, another clock. */
export interface SuggestDeps {
  fetch?: typeof fetch;
  now?: () => Date;
  /** The pause before the second model attempt. A test sets it to nothing. */
  retryDelayMs?: number;
}

/** What a run reports: the count written and what was corrected on the way. */
export interface SuggestResult {
  written: number;
  rejected: string[];
}

export type Message = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface Context {
  db: Db;
  deadline: AbortSignal;
  verseCount: Map<number, number>;
  appendixNumbers: Set<number>;
  /** The themes and figures a card may name: those whose topic holds passages. */
  subjects: { themes: Subject[]; figures: Subject[] };
}
