import { SuggestError } from "./errors.ts";
import { type Kind, MAX_NOTE, MAX_QUESTION, MAX_TITLE, type Section, SLOTS } from "./shelves.ts";
import { clean, foreignTerm, MAX_VERSE_WORDS, tidy, VERSE_LENGTH, words } from "./text.ts";
import type { Card, Context, Proposal } from "./types.ts";

/** A card from the shelves, as `validate` would make it today, or undefined when it fails. */
export async function stillValid(
  row: {
    slot: string;
    section: string;
    kind: string;
    title: string;
    note: string;
    chapter_number: number | null;
    verse_number: number | null;
    appendix_number: number | null;
  },
  context: Context,
): Promise<Card | undefined> {
  const proposal: Proposal = {
    section: row.section as Section,
    slot: row.slot,
    kind: row.kind as Kind,
    title: row.title,
    note: row.note,
    chapter: row.chapter_number,
    verse: row.verse_number,
    appendix: row.appendix_number,
  };
  const { cards } = await validate(new Map([[row.slot, proposal]]), context);
  return cards.find((c) => c.slot === row.slot);
}

/**
 * Every slot against the tables and the brief. Cards that pass come back in shelf order;
 * failures name the slot and the reason, in the words the model is handed for a repair.
 */
export async function validate(
  bySlot: Map<string, Proposal>,
  { db, deadline, verseCount, appendixNumbers, subjects }: Context,
): Promise<{ cards: Card[]; failures: string[] }> {
  const cards: Card[] = [];
  const failures: string[] = [];
  const usedTitles = new Map<Section, Set<string>>();
  const usedAppendices = new Set<number>();
  for (const [position, expected] of SLOTS.entries()) {
    const p = bySlot.get(expected.slot);
    if (!p) {
      failures.push(`${expected.slot}: missing`);
      continue;
    }
    if (p.section !== expected.section || p.kind !== expected.kind) {
      failures.push(
        `${expected.slot}: is ${p.section}/${p.kind}, wants ${expected.section}/${expected.kind}`,
      );
      continue;
    }
    const base: Card = {
      slot: expected.slot,
      section: expected.section,
      kind: expected.kind,
      title: clean(p.title, MAX_TITLE),
      note: clean(p.note, MAX_NOTE),
      topic_id: null,
      chapter_number: null,
      verse_number: null,
      appendix_number: null,
      query: null,
      position,
    };
    const term = foreignTerm(`${p.title} ${p.note}`);
    if (term) {
      failures.push(`${expected.slot}: says "${term}"; say Submission or Submitters instead`);
      continue;
    }
    if (expected.kind === "question") {
      // A question is its title: the reader's words, whole, ending on its question mark. One
      // too long is sent back saying so, never cut short of its question mark.
      const question = tidy(p.title);
      const titles = usedTitles.get(expected.section) ?? new Set<string>();
      if (question.length > MAX_QUESTION) {
        failures.push(
          `${expected.slot}: "${question}" is ${question.length} characters; the limit is ${MAX_QUESTION}`,
        );
        continue;
      }
      if (!question.endsWith("?") || question.length < 12) {
        failures.push(`${expected.slot}: "${p.title}" is not a question`);
        continue;
      }
      if (titles.has(question.toLowerCase())) {
        failures.push(`${expected.slot}: "${question}" is already on the shelf`);
        continue;
      }
      titles.add(question.toLowerCase());
      usedTitles.set(expected.section, titles);
      cards.push({ ...base, title: question, note: "" });
    } else if (expected.kind === "search") {
      // A theme or a figure whose topic holds passages; the card opens them, in their order.
      const shelf = expected.section === "themes" ? subjects.themes : subjects.figures;
      const subject = shelf.find((t) => t.title.toLowerCase() === p.title.trim().toLowerCase());
      if (!subject) {
        failures.push(`${expected.slot}: "${p.title}" is not on the list`);
        continue;
      }
      const title = subject.title;
      const titles = usedTitles.get(expected.section) ?? new Set<string>();
      if (titles.has(title)) {
        failures.push(`${expected.slot}: "${title}" is already on the shelf`);
        continue;
      }
      titles.add(title);
      usedTitles.set(expected.section, titles);
      cards.push({ ...base, title, topic_id: subject.id, query: subject.passages.join(", ") });
    } else if (expected.kind === "appendix") {
      if (p.appendix === null || !appendixNumbers.has(p.appendix)) {
        failures.push(`${expected.slot}: appendix ${p.appendix} does not exist`);
        continue;
      }
      if (usedAppendices.has(p.appendix)) {
        failures.push(`${expected.slot}: appendix ${p.appendix} is already on the shelf`);
        continue;
      }
      usedAppendices.add(p.appendix);
      cards.push({ ...base, appendix_number: p.appendix });
    } else {
      const verses = p.chapter === null ? undefined : verseCount.get(p.chapter);
      if (
        p.chapter === null ||
        verses === undefined ||
        p.verse === null ||
        p.verse < 1 ||
        p.verse > verses
      ) {
        failures.push(`${expected.slot}: verse ${p.chapter}:${p.verse} does not exist`);
        continue;
      }
      // A verse the tables know by count is a verse the tables hold, but the one card that names
      // a single verse is checked against the text itself: the row is what the page will read.
      const row = await db
        .from("quran_verses")
        .select("verse_number, english")
        .eq("chapter_number", p.chapter)
        .eq("verse_number", p.verse)
        .abortSignal(deadline)
        .maybeSingle();
      if (row.error) throw new SuggestError("database", row.error.message);
      if (!row.data) {
        failures.push(`${expected.slot}: verse ${p.chapter}:${p.verse} has no text`);
        continue;
      }
      // Its card stands beside the place to continue; a long verse stretches the row.
      const length = words(String(row.data.english ?? ""));
      if (length > MAX_VERSE_WORDS) {
        failures.push(
          `${expected.slot}: verse ${p.chapter}:${p.verse} runs ${length} words; choose a verse of ${VERSE_LENGTH}`,
        );
        continue;
      }
      cards.push({ ...base, chapter_number: p.chapter, verse_number: p.verse });
    }
  }
  return { cards, failures };
}
