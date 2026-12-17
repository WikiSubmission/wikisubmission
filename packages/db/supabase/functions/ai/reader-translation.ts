// The Quran in the translation a reader reads, beside the English the library holds: a verse's
// card shows that translation, so the words an answer marks on the card are copied from it. Only a
// chat whose client draws cards asks for it, and only where the translation is not the English.

import { VERSE_LANGUAGES, type VerseLanguage } from "../_shared/contract/index.ts";
import { warn } from "../_shared/log.ts";
import { inert } from "./citations.ts";
import { publicDb } from "./library/db.ts";
import type { LibraryPassage } from "./library/search.ts";

/** A translation's text without the marks its footnotes attach at, which are not its words. */
const unmarked = (text: string) => text.replaceAll("±", "").trim();

/** A passage that is a verse itself, not its footnote or a work that quotes it. */
const isVerse = (p: LibraryPassage) => p.kind === "quran" && !p.meta.footnote;

export class ReaderTranslation {
  /** What has been read, by key, so a verse two searches find is read once. */
  private readonly texts = new Map<string, string>();

  constructor(
    readonly column: Exclude<VerseLanguage, "english">,
    private readonly signal: AbortSignal,
  ) {}

  /** The language as it is named to the model. */
  get language(): string {
    return VERSE_LANGUAGES[this.column];
  }

  /**
   * Reads the verses among these passages. A read that fails leaves them in English alone: the
   * answer stands, and its cards mark nothing.
   */
  async read(passages: readonly LibraryPassage[]): Promise<void> {
    const keys = [...new Set(passages.filter(isVerse).map((p) => p.locator))].filter(
      (key) => !this.texts.has(key),
    );
    if (!keys.length) return;
    const { data, error } = await publicDb()
      .from("quran_verses")
      .select(`verse_id,${this.column}`)
      .in("verse_id", keys)
      .abortSignal(this.signal);
    if (error) {
      if (!this.signal.aborted) warn("ai reader translation", error);
      return;
    }
    for (const row of (data ?? []) as unknown as Array<Record<string, string | null>>)
      this.texts.set(String(row.verse_id), unmarked(row[this.column] ?? ""));
  }

  /** A verse's line in this language, from its text; empty where there is none. */
  line(text: string | null | undefined): string {
    const words = unmarked(text ?? "");
    return words ? `In ${this.language}, as the reader's card shows it: ${inert(words)}` : "";
  }

  /** The line for a passage already read; empty for one that is no verse. */
  lineFor(p: LibraryPassage): string {
    return isVerse(p) ? this.line(this.texts.get(p.locator)) : "";
  }
}
