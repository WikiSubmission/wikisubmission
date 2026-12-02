import { connect, json } from "../_shared/db.ts";
import { env } from "../_shared/env.ts";
import { readSubjects } from "../_shared/subjects.ts";
import { SuggestError } from "./errors.ts";
import { propose } from "./model.ts";
import { BATCH_SIZE, brief, RULES, RUN_DEADLINE_MS, SLOTS } from "./shelves.ts";
import type { Card, Context, Message, Proposal, SuggestDeps, SuggestResult } from "./types.ts";
import { stillValid, validate } from "./validation.ts";

/**
 * Fills the shelves once. Resolves with what was written and what was corrected on the way (a
 * card sent back once, a slot that kept its card); rejects with a SuggestError when nothing was
 * published. A theme's or a figure's card opens the passages its topic holds, which were read
 * against it when they were written, so the model chooses the subjects and words their notes.
 */
export async function suggest(deps: SuggestDeps = {}): Promise<SuggestResult> {
  const fetcher = deps.fetch ?? globalThis.fetch;
  const now = deps.now ?? (() => new Date());
  const deadline = AbortSignal.timeout(RUN_DEADLINE_MS);
  const db = connect(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), fetcher);

  const [chapters, appendices, subjects] = await Promise.all([
    db
      .from("quran_chapters")
      .select("chapter_number, verse_count, title_english, title_transliterated")
      .order("chapter_number")
      .abortSignal(deadline),
    db
      .from("quran_documents")
      .select("appendix_number, title")
      .not("appendix_number", "is", null)
      .order("appendix_number")
      .abortSignal(deadline),
    readSubjects(db, undefined, deadline).catch((error) => {
      throw new SuggestError("database", String(error));
    }),
  ]);
  if (chapters.error) throw new SuggestError("database", chapters.error.message);
  if (appendices.error) throw new SuggestError("database", appendices.error.message);
  if (!chapters.data.length || !appendices.data.length)
    throw new SuggestError("database", "the reference tables are empty");

  const verseCount = new Map<number, number>(
    chapters.data.map((c) => [c.chapter_number, c.verse_count]),
  );
  const appendixNumbers = new Set<number>(
    appendices.data.flatMap((a) => (a.appendix_number === null ? [] : [a.appendix_number])),
  );
  const opened = subjects.filter((s) => s.passages.length);
  const shelved = {
    themes: opened.filter((s) => s.kind === "theme"),
    figures: opened.filter((s) => s.kind === "figure"),
  };
  // A shelf with fewer subjects to choose from than slots can never be filled.
  for (const [section, list] of Object.entries(shelved)) {
    const slots = SLOTS.filter((s) => s.section === section).length;
    if (list.length < slots)
      throw new SuggestError(
        "database",
        `${list.length} ${section} have passages; the shelf takes ${slots}`,
      );
  }

  const system = [
    RULES,
    "Suras: " +
      chapters.data
        .map(
          (c) =>
            `${c.chapter_number} ${c.title_english} (${c.title_transliterated}, ${c.verse_count} verses)`,
        )
        .join("; "),
    `Appendices: ${appendices.data.map((a) => `${a.appendix_number} ${a.title}`).join("; ")}`,
  ].join("\n");

  const user = `Today is ${now().toISOString().slice(0, 10)}.\n${brief(
    shelved.themes.map((s) => s.title),
    shelved.figures.map((s) => s.title),
  )}`;

  const schema = {
    type: "object",
    additionalProperties: false,
    properties: {
      proposals: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            section: {
              type: "string",
              enum: ["today", "themes", "figures", "questions", "appendices"],
            },
            slot: { type: "string" },
            kind: { type: "string", enum: ["verse", "chapter", "appendix", "search", "question"] },
            title: { type: "string" },
            note: { type: "string" },
            chapter: { type: ["integer", "null"] },
            verse: { type: ["integer", "null"] },
            appendix: { type: ["integer", "null"] },
          },
          required: ["section", "slot", "kind", "title", "note", "chapter", "verse", "appendix"],
        },
      },
    },
    required: ["proposals"],
  };

  const retryDelayMs = deps.retryDelayMs ?? 15_000;
  const messages: Message[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  const first = await propose(fetcher, messages, schema, deadline, retryDelayMs);

  // Every slot, once, with the section and kind the brief gave it.
  const bySlot = new Map<string, Proposal>();
  const rejected: string[] = [];
  const take = (proposals: Proposal[]) => {
    for (const p of proposals) bySlot.set(p.slot, p);
  };
  take(first.proposals);
  const context: Context = {
    db,
    deadline,
    verseCount,
    appendixNumbers,
    subjects: shelved,
  };
  // Against the tables and the topics: a card that passes is a card; a card that fails names
  // its slot and the reason.
  let outcome = await validate(bySlot, context);
  let failures = outcome.failures;

  // One repair round: the slots that failed go back to the model with the reasons, and the
  // titles already on the shelves so it does not repeat them. Anything still wrong ends the run.
  if (failures.length) {
    const kept = outcome.cards
      .filter((c) => !failed(c.slot, failures))
      .map((c) => c.title)
      .join(", ");
    messages.push(
      { role: "assistant", content: first.raw },
      {
        role: "user",
        content: `These cards did not pass:\n${failures.join("\n")}\nReturn proposals for only these slots, corrected, with the same section and kind each slot had. Titles already on the shelves, not to be used again: ${kept}.`,
      },
    );
    const repair = await propose(fetcher, messages, schema, deadline, retryDelayMs);
    rejected.push(...failures.map((f) => `${f} (sent back once)`));
    const sentBack = failures;
    take(repair.proposals.filter((p) => failed(p.slot, sentBack)));
    outcome = await validate(bySlot, context);
    failures = outcome.failures;
  }
  const cards = outcome.cards.filter((c) => !failed(c.slot, failures));
  for (const p of bySlot.keys())
    if (!SLOTS.some((s) => s.slot === p)) rejected.push(`${p}: not a slot, dropped`);

  // A slot that still fails keeps a card from the shelves now, so one stubborn card does not
  // hold back the rest: its own card, or, where the new set already uses that title elsewhere
  // (Joseph moved from slot 6 to slot 8), any card of the same shelf whose title the new set does
  // not use. A slot with nothing left to keep still ends the run.
  if (failures.length) {
    const current = await db
      .from("quran_suggestions")
      .select("slot, section, kind, title, note, chapter_number, verse_number, appendix_number")
      .abortSignal(deadline);
    if (current.error) throw new SuggestError("database", current.error.message);
    const titles = new Set(cards.map((c) => c.title));
    // The appendices shelf names three different appendices, kept cards included.
    const appendices = new Set(cards.map((c) => c.appendix_number).filter((n) => n !== null));
    for (const s of SLOTS) {
      if (!failed(s.slot, failures)) continue;
      // Its own card first, then the rest of its shelf, each held to today's rules: a title
      // whose topic no longer holds passages, or a word the brief now refuses, is not kept. A
      // kept theme or figure opens its topic's passages as they stand.
      const shelf = current.data.filter((r) => r.section === s.section && r.kind === s.kind);
      let old: Card | undefined;
      for (const r of [
        ...shelf.filter((r) => r.slot === s.slot),
        ...shelf.filter((r) => r.slot !== s.slot),
      ]) {
        if (titles.has(r.title)) continue;
        if (r.appendix_number !== null && appendices.has(r.appendix_number)) continue;
        old = await stillValid({ ...r, slot: s.slot }, context);
        if (old && !titles.has(old.title)) break;
        old = undefined;
      }
      if (!old) continue;
      cards.push(old);
      titles.add(old.title);
      if (old.appendix_number !== null) appendices.add(old.appendix_number);
      for (const f of failures)
        if (f.startsWith(`${s.slot}:`)) rejected.push(`${f} (kept the previous card)`);
      failures = failures.filter((f) => !f.startsWith(`${s.slot}:`));
    }
  }

  if (failures.length || cards.length !== BATCH_SIZE) {
    throw new SuggestError(
      "incomplete",
      `${cards.length} of ${BATCH_SIZE} cards passed; the previous set stays`,
      [...failures, ...rejected],
    );
  }

  // One call, one transaction: the old set goes and the new one lands together, or neither.
  const published = await db.rpc("replace_quran_suggestions", {
    p_batch: json(cards),
    p_expected: BATCH_SIZE,
  });
  if (published.error) throw new SuggestError("database", published.error.message);

  // The site reads the shelves per request, so a publish shows on its next load with no call.
  return { written: cards.length, rejected };
}

/** Whether a failure line names this slot. Lines read "slot: reason". */
const failed = (slot: string, failures: string[]) => failures.some((f) => f.startsWith(`${slot}:`));
