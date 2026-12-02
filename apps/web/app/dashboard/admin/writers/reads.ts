import "server-only";

import { authClient } from "../../../../lib/auth/server";
import { isDay } from "../../../../lib/daily/days";
import { profileName } from "../../../../lib/dashboard/profiles";
import { overviewOf, type WriterId, type WriterOverview } from "./writers";

/**
 * A writer's settings, what it spent today and its latest jobs (`writer_overview`, an admin's
 * alone), with the name of whoever asked for each job requested by hand.
 */
export async function writerOverview(
  writer: WriterId,
): Promise<WriterOverview & { names: Record<string, string> }> {
  const db = await authClient();
  const { data, error } = await db.rpc("writer_overview", { p_writer: writer, p_limit: 50 });
  if (error) throw new Error(`writer overview: ${error.message}`);
  const overview = overviewOf(data);
  const ids = [...new Set(overview.jobs.flatMap((j) => (j.requestedBy ? [j.requestedBy] : [])))];
  const { data: people, error: named } = ids.length
    ? await db.from("profiles").select("id, display_name, email").in("id", ids)
    : { data: [], error: null };
  if (named) throw new Error(`writer jobs, who: ${named.message}`);
  return { ...overview, names: Object.fromEntries(people.map((p) => [p.id, profileName(p)])) };
}

/** A day of the Daily reading as the Days list shows it: written or not, and whether a person edited it. */
export interface DayLine {
  date: string;
  title: string | null;
  kind: string | null;
  from: string | null;
  to: string | null;
  edited: boolean;
}

/** The Daily reading's days from `first` to `last`, each written one as it stands; a date without one is not written. */
export async function dayLines(first: string, last: string): Promise<Map<string, DayLine>> {
  const db = await authClient();
  const { data, error } = await db
    .from("quran_days")
    .select("date, theme, kind, passage_from, passage_to, edited_at")
    .gte("date", first)
    .lte("date", last);
  if (error) throw new Error(`days: ${error.message}`);
  return new Map(
    (data ?? []).map((d) => [
      d.date,
      {
        date: d.date,
        title: d.theme,
        kind: d.kind,
        from: d.passage_from,
        to: d.passage_to,
        edited: d.edited_at !== null,
      },
    ]),
  );
}

/** One day whole, with its verse's English, or null when it is not written. */
export async function dayByDate(date: string) {
  if (!isDay(date)) return null;
  const db = await authClient();
  const { data, error } = await db
    .from("quran_days")
    .select(
      "*, verse:quran_verses!quran_days_verse_id_fkey(english), cover:quran_chapters(title_english)",
    )
    .eq("date", date)
    .maybeSingle();
  if (error) throw new Error(`day: ${error.message}`);
  return data;
}
