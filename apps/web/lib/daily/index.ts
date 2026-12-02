import { addDays } from "./days.ts";

/*
 * The Daily reading as the browser holds it: the day for everyone (`quran_days`, read in the
 * browser since a reader's today is their own calendar's), its study and the calendar's cells.
 * Pure, so a test runs it without a browser.
 */

/** A passage day reads one passage chosen for its subject; a topic day, a subject across the Quran. */
export type DayKind = "passage" | "topic";

/** A day as the calendar and its card show it. */
export interface QuranDay {
  date: string;
  title: string;
  kind: DayKind;
  /** The sura whose cover stands for the day. */
  cover: number | null;
  /** The passage's first and last verse keys; null for a topic without one. */
  from: string | null;
  to: string | null;
  /** Whether the day is written with its cards. */
  cards: boolean;
}

/** A row of `quran_days` as read for a month: the columns the calendar and the card need. */
export interface DayRow {
  date: string;
  theme: string;
  kind: string;
  cover_chapter: number | null;
  passage_from: string | null;
  passage_to: string | null;
  /** The first card's front: whether the day has cards, without reading the deck. */
  lead: string | null;
}

/**
 * The columns of `quran_days` a month is read with; of the deck, only its first front, since a
 * day holds six to ten cards or none (`day_cards_ok`).
 */
export const DAY_COLUMNS =
  "date,theme,kind,cover_chapter,passage_from,passage_to,lead:cards->0->>front";

export const dayOfRow = (row: DayRow): QuranDay => ({
  date: row.date,
  title: row.theme,
  kind: row.kind === "passage" ? "passage" : "topic",
  cover: row.cover_chapter,
  from: row.passage_from,
  to: row.passage_to,
  cards: !!row.lead,
});

/** A verse the study quotes, set after the paragraph at `after`, else at the end. */
export interface StudyQuote {
  key: string;
  text: string;
  after: number | null;
}

/** A reading elsewhere the study sends a reader on to: one sura's verses, and why. */
export interface StudyReading {
  from: string;
  to: string;
  why: string;
}

/**
 * What the Learn sheet shows (`quran_days.study`, checked on the way in by `day_study_ok`): a
 * paragraph placing the passage, the paragraphs that teach it, the verses quoted among them, and
 * readings to go on to. A study written before the context and the readings has neither.
 */
export interface Study {
  context: string | null;
  paragraphs: string[];
  quotes: StudyQuote[];
  further: StudyReading[];
}

const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/** The most readings a study offers, and the most verses one runs, as `day_reading_ok` holds them. */
const READINGS = 3;
const READING_VERSES = 40;

/** A reading as stored, or null where it is not one sura's verses in order, short enough. */
function readingOf(value: unknown): StudyReading | null {
  if (!value || typeof value !== "object") return null;
  const { from, to, why } = value as { from?: unknown; to?: unknown; why?: unknown };
  if (!text(from) || !text(to) || !text(why)) return null;
  const a = keyOf(from);
  const b = keyOf(to);
  if (!a || !b || a.chapter !== b.chapter || b.verse < a.verse) return null;
  if (b.verse - a.verse >= READING_VERSES) return null;
  return { from, to, why: why.trim() };
}

/** A day's study as stored, or null for none or one that does not hold its shape. */
export function studyOf(value: unknown): Study | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const s = value as Record<string, unknown>;
  if (!Array.isArray(s.paragraphs)) return null;
  const paragraphs = s.paragraphs.filter(text);
  if (!paragraphs.length) return null;
  const quotes = (Array.isArray(s.quotes) ? s.quotes : []).flatMap((q) => {
    if (!q || typeof q !== "object") return [];
    const { key, text: words, after } = q as { key?: unknown; text?: unknown; after?: unknown };
    if (!text(key) || !text(words)) return [];
    const at = Number.isInteger(after) && (after as number) >= 0 ? (after as number) : null;
    return [{ key, text: words, after: at !== null && at < paragraphs.length ? at : null }];
  });
  const further = (Array.isArray(s.further) ? s.further : [])
    .flatMap((r) => readingOf(r) ?? [])
    .slice(0, READINGS);
  return { context: text(s.context) ? s.context.trim() : null, paragraphs, quotes, further };
}

/**
 * A card of the Learn sheet's Read on row: a sura's cover, name and range, and why to read it.
 * `why` is null for the day's own, which the words of the page name.
 */
export interface ReadOn {
  chapter: number;
  /** The first and last verse; null for a whole sura (a topic day written without a passage). */
  from: string | null;
  to: string | null;
  why: string | null;
}

/**
 * The Read on row: the day's own passage first, from the row itself, so every day has a card,
 * old days included; then the study's readings, any that falls on the day's own passage or
 * another's left out. A passage across suras is drawn by its first sura's cover.
 */
export function readOnOf(day: QuranDay, study: Study | null): ReadOn[] {
  const own = keyOf(day.from)?.chapter ?? day.cover;
  const cards: ReadOn[] = own ? [{ chapter: own, from: day.from, to: day.to, why: null }] : [];
  const covered = (r: { from: string; to: string }) => {
    const a = keyOf(r.from);
    const b = keyOf(r.to);
    return (c: ReadOn) => {
      if (!a || !b || c.chapter !== a.chapter) return false;
      const x = keyOf(c.from);
      const y = keyOf(c.to);
      if (!x || !y) return false;
      // A range that crosses into the next sura covers the rest of the one it starts in.
      const end = y.chapter === x.chapter ? y.verse : Number.POSITIVE_INFINITY;
      return a.verse <= end && b.verse >= x.verse;
    };
  };
  for (const r of study?.further ?? []) {
    if (cards.some(covered(r))) continue;
    const chapter = keyOf(r.from)?.chapter;
    if (chapter) cards.push({ chapter, from: r.from, to: r.to, why: r.why });
  }
  return cards;
}

/**
 * A study as it reads: each paragraph with the quotes set after it, those that name no paragraph
 * (or one past the last) after the last.
 */
export function studyFlow(study: Study): { paragraph: string; quotes: StudyQuote[] }[] {
  const last = study.paragraphs.length - 1;
  return study.paragraphs.map((paragraph, i) => ({
    paragraph,
    quotes: study.quotes.filter((q) => (q.after ?? last) === i),
  }));
}

/** A verse key's sura and verse: "12:4" is 12 and 4; null for anything else. */
export function keyOf(key: string | null): { chapter: number; verse: number } | null {
  const m = key ? /^(\d{1,3}):(\d{1,3})$/.exec(key) : null;
  return m ? { chapter: Number(m[1]), verse: Number(m[2]) } : null;
}

/** A passage as a line says it: "12:4 to 20" within a sura, "12:100 to 13:2" across two. */
export function passageLabel(from: string | null, to: string | null): string | null {
  const a = keyOf(from);
  const b = keyOf(to);
  if (!a || !b) return null;
  if (a.chapter === b.chapter) return a.verse === b.verse ? from : `${from} to ${b.verse}`;
  return `${from} to ${to}`;
}

/** The month a day falls in, as YYYY-MM. */
export const monthOf = (day: string) => day.slice(0, 7);

/** The first day of a month `by` months from another, as YYYY-MM. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const at = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Every day of a month, first to last. */
export function monthDays(month: string): string[] {
  const days: string[] = [];
  for (let d = `${month}-01`; monthOf(d) === month; d = addDays(d, 1)) days.push(d);
  return days;
}

/** The weekday of a day, Monday 0 to Sunday 6. */
export const weekdayOf = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * A month as the calendar lays it out, Monday first: blanks (null) before its first day and after
 * its last, so every week is a full row of seven.
 */
export function monthCells(month: string): (string | null)[] {
  const days = monthDays(month);
  const first = days[0];
  const cells: (string | null)[] = [
    ...Array.from({ length: first ? weekdayOf(first) : 0 }, () => null),
    ...days,
  ];
  while (cells.length % 7) cells.push(null);
  return cells;
}

/**
 * The phone's rolling strip: seven days, the five before the earlier of the day chosen and today,
 * that day, and the one after, so today and tomorrow stand at the end.
 */
export function stripDays(selected: string, today: string): string[] {
  const start = addDays(selected < today ? selected : today, -5);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * The days the calendar shows, first and last: the phone's strip, else the month, so an old
 * day's address reads its own days and none between it and today.
 */
export function visibleRange(
  month: string,
  selected: string,
  today: string,
  strip: boolean,
): { from: string; to: string } {
  const days = strip ? stripDays(selected, today) : monthDays(month);
  return { from: days[0] ?? selected, to: days.at(-1) ?? selected };
}

/**
 * The day chosen once the browser's day turns: today's reader moves on to the new today, and a
 * reader on an earlier day stays on it.
 */
export const followToday = (selected: string, was: string, now: string) =>
  selected === was ? now : selected;
