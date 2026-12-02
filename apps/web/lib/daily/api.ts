import { browserAuth } from "../auth/client";
import { DAY_COLUMNS, type DayRow, dayOfRow, type QuranDay, type Study, studyOf } from ".";
import { cardsOf, type DeckCard } from "./cards";

/*
 * The Daily reading's reads from the browser, as whoever is signed in or as a guest. The days are
 * public to read (`quran_days`). Each throws on a failed call, for the page to offer a retry.
 */

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

/** The days written from one date to another, in order. */
export async function daysBetween(from: string, to: string): Promise<QuranDay[]> {
  const { data, error } = await browserAuth()
    .from("quran_days")
    .select(DAY_COLUMNS)
    .gte("date", from)
    .lte("date", to)
    .order("date");
  fail(error);
  return ((data ?? []) as unknown as DayRow[]).map(dayOfRow);
}

/** A day whole, as Learn and the deck read it: the day, its study and its cards. */
export interface DayDetail {
  day: QuranDay;
  study: Study | null;
  cards: DeckCard[];
}

/** One day with its study and its cards; null for a date with no day written. */
export async function dayDetail(date: string): Promise<DayDetail | null> {
  const { data, error } = await browserAuth()
    .from("quran_days")
    .select(`${DAY_COLUMNS},study,cards`)
    .eq("date", date)
    .maybeSingle();
  fail(error);
  if (!data) return null;
  const row = data as unknown as DayRow & { study: unknown; cards: unknown };
  return { day: dayOfRow(row), study: studyOf(row.study), cards: cardsOf(row.cards) };
}
