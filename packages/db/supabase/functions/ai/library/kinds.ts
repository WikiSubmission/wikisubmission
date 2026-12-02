// Each kind of source the library reads, and what it is called where a passage is named: in the
// block Claude reads, and on the citation chip a reader sees. A kind joins here and in READERS
// (sources.ts), whose type holds the two lists to the same kinds.
import type { AiSource } from "../../_shared/contract/index.ts";

/** A source's kind as `ai_sources.kind` stores it: singular, naming what its works are. */
export type Kind = "quran" | "recording" | "newsletter" | "appendix" | "file" | "book" | "post";

interface Names {
  /** The `source` of its passage blocks. */
  passage: string;
  /** What its citation chip says it is from. The Quran and the appendices cite as themselves. */
  excerpt?: Extract<AiSource, { kind: "excerpt" }>["from"];
}

// A kind is its excerpt's name too, so a citation chip's `from` is the kind itself. A blog post's
// passage block still says `blog`, as the prompts call it.
const KINDS: Record<Kind, Names> = {
  quran: { passage: "quran" },
  recording: { passage: "recording", excerpt: "recording" },
  newsletter: { passage: "newsletter", excerpt: "newsletter" },
  appendix: { passage: "appendix" },
  file: { passage: "file", excerpt: "file" },
  book: { passage: "book", excerpt: "book" },
  post: { passage: "blog", excerpt: "post" },
};

/**
 * Passages that come from no source the indexer reads: a reviewed position (positions.ts), whose
 * citation is its work's, so it names no excerpt.
 */
const OTHERS: Record<string, Names> = {
  positions: { passage: "position" },
};

/** A kind as the database stores it, named as a file is when this code does not know it. */
export const namesOf = (kind: string): Required<Names> => {
  const names = (KINDS as Record<string, Names | undefined>)[kind] ?? OTHERS[kind];
  return { passage: names?.passage ?? "file", excerpt: names?.excerpt ?? "file" };
};
