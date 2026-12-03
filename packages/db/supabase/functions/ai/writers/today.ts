// The Daily reading's writer for the runner: a job a date, written with the same code as
// `pnpm db ai:write today` (ai/write/today.ts) and saved straight to quran_days. The window is the
// dates from today to `ahead` days on whose day is not ready: missing, or without its study or its
// cards, as a day written before the cards is; a day a person edited is never in it. A scheduled
// job never writes over an edited day, and one that finds its date ready since it was queued asks
// nothing; a job an admin asked for writes over either, its note added to the prompt, and clears
// the edit.

import { type Db, everyRow } from "../../_shared/db.ts";
import type { Tally } from "../write/common.ts";
import {
  addDays,
  type Book,
  CARDS,
  DAY_BOUND,
  datesFrom,
  deeperIn,
  type Line,
  planOf,
  promptVersion,
  readBook,
  readTodayPrompts,
  saveDay,
  TODAY_START,
  type TodayPrompts,
  writeDay,
} from "../write/today.ts";
import type { Job, Outcome, Writer } from "./runner.ts";

/** A day as the window sees it: ready with its study and at least CARDS[0] cards. */
export interface DayState {
  date: string;
  ready: boolean;
  edited: boolean;
}

/** What the Today writer reads and writes, apart from the model. */
export interface TodayStore {
  days(from: string, to: string): Promise<DayState[]>;
  /** The verses of the day of every date but `date`, so no two days share one. */
  used(date: string): Promise<Set<string>>;
  prompts(): Promise<TodayPrompts>;
  book(): Promise<Book>;
  /** Saves the day while `job` still holds its claim on the date; the database refuses it otherwise. */
  save(line: Line, force: boolean, job: string): Promise<"written" | "kept">;
}

/** How a day is written: `writeDay`, which a test replaces. */
export type WriteDay = typeof writeDay;

/** How long the Quran read for the days is kept before it is read again. */
const BOOK_MS = 3_600_000;

export function todayStore(db: Db): TodayStore {
  let kept: { at: number; book: Book } | null = null;
  return {
    async days(from, to) {
      const { data, error } = await db
        .from("quran_days")
        .select("date, study, cards, edited_at")
        .gte("date", from)
        .lte("date", to);
      if (error) throw new Error(`the days: ${error.message}`);
      return (data ?? []).map((d) => ({
        date: d.date,
        ready: d.study !== null && Array.isArray(d.cards) && d.cards.length >= CARDS[0],
        edited: d.edited_at !== null,
      }));
    },
    async used(date) {
      const rows = await everyRow((a, b) =>
        db.from("quran_days").select("date, verse_id").neq("date", date).order("date").range(a, b),
      );
      return new Set(rows.map((d) => d.verse_id));
    },
    prompts: () => readTodayPrompts(db),
    async book() {
      if (!kept || Date.now() - kept.at > BOOK_MS) {
        kept = { at: Date.now(), book: await readBook(db) };
      }
      return kept.book;
    },
    save: (line, force, job) => saveDay(db, line, { force, job }),
  };
}

const list = (label: string, xs: string[]) => (xs.length ? ` ${label}: ${xs.join("; ")}.` : "");

export function todayWriter(store: TodayStore, write: WriteDay = writeDay): Writer {
  return {
    name: "today",
    bound: DAY_BOUND,
    async missing(ahead, today) {
      // The later of today and the schedule's first day; dates compare as text.
      const from = [today, TODAY_START].sort()[1] as string;
      const to = addDays(today, ahead);
      if (to < from) return [];
      const days = new Map((await store.days(from, to)).map((d) => [d.date, d]));
      return datesFrom(
        from,
        Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1,
      ).filter((date) => {
        const d = days.get(date);
        return !d || (!d.ready && !d.edited);
      });
    },
    async run(job: Job, tally: Tally, today: string): Promise<Outcome> {
      const date = job.target;
      const force = job.reason === "request";
      if (!force) {
        if (date < today) {
          return { status: "done", detail: "Not written: the day has passed." };
        }
        const [d] = await store.days(date, date);
        if (d?.edited) {
          return { status: "done", detail: "Kept: a person edited the day." };
        }
        if (d?.ready) {
          return { status: "done", detail: "Already written; nothing asked." };
        }
      }
      const [book, prompts, used] = await Promise.all([
        store.book(),
        store.prompts(),
        store.used(date),
      ]);
      const plan = planOf(date);
      const made = await write(book, plan, {
        used,
        prompts,
        version: await promptVersion(prompts),
        note: job.note,
        tally,
      });
      if (!made.line) {
        return {
          status: "failed",
          detail: `Not written (${plan.unit}): ${made.problem}.${list("Dropped", made.dropped)}`,
        };
      }
      const saved = await store.save(made.line, force, job.id);
      if (saved === "kept") {
        return {
          status: "done",
          detail: "Kept: a person edited the day while it was written.",
        };
      }
      const { cards } = made.line.day;
      return {
        status: "done",
        detail: `Wrote "${made.line.day.theme}" (${plan.unit}), ${cards.length} cards and ${deeperIn(
          cards,
        )} deeper.${list("Dropped", made.dropped)}`,
      };
    },
  };
}
