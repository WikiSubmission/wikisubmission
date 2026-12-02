/*
 * Days of the calendar as YYYY-MM-DD: the Daily reading's arithmetic, which its pages and the
 * writers' tools share. Pure, so a test runs it without a browser.
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, "0");

/** The day a moment falls on in the browser's own calendar. */
export const localDay = (at: Date = new Date()) =>
  `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;

/** The day a moment falls on in UTC. */
export const utcDay = (at: Date = new Date()) => at.toISOString().slice(0, 10);

/** Whether a string is a day of the calendar: 2026-02-30 is not. */
export function isDay(value: string): boolean {
  const m = DAY.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && utcDay(d) === value;
}

/** A day `n` days after another (before, for a negative `n`). */
export const addDays = (day: string, n: number) =>
  utcDay(new Date(Date.parse(`${day}T00:00:00Z`) + n * MS_PER_DAY));

/**
 * The latest day any calendar can be on now: tomorrow in UTC, since the earliest time zones run
 * a day ahead of it. A later day is in everyone's future.
 */
export const latestDay = (at: Date = new Date()) => addDays(utcDay(at), 1);

/** The time from a moment to the start of the next day in the browser's own calendar, in ms. */
export function untilTomorrow(at: Date = new Date()): number {
  const next = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1);
  return next.getTime() - at.getTime();
}
