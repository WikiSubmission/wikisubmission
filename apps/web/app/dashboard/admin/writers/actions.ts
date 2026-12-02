"use server";

// The Writers tool's saves, an admin's alone: how a writer runs, a target written again with an
// optional note, and a queued job cancelled. The database checks the role again.

import { isUuid } from "@ws/db";
import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { authClient, requireViewer } from "../../../../lib/auth/server";
import { isDay } from "../../../../lib/daily/days";
import { type Refusal, refusalOf } from "../../../../lib/dashboard/refusals";
import { tabById } from "../../../../lib/dashboard/tools";
import { LIMITS, type WriterSettings, writerById } from "./writers";

/** The database's refusals, in the dashboard's words. */
const REFUSALS: ReadonlyArray<Refusal> = [
  ["only an admin", "Your role cannot make this change."],
  ["no such writer", "There is no such writer."],
  ["a date", "Choose a day."],
];

/** A refusal in the words a person reads, or null once saved and the page refreshed. */
const refusal = (error: { message: string; code?: string } | null, what: string) => {
  if (!error) {
    revalidatePath(tabById("writers").href, "layout");
    return null;
  }
  const known = refusalOf(error, REFUSALS);
  if (known) return known;
  console.error(`Writer ${what}:`, error);
  return NOT_SAVED_SHORT;
};

/** How a writer runs: on or off, how many days ahead it keeps written, and its daily cap. */
export async function saveWriterSettings(writer: string, settings: WriterSettings) {
  await requireViewer("admin");
  if (!writerById(writer)) return "There is no such writer.";
  const { enabled, ahead, dailyDollars } = settings;
  if (!Number.isInteger(ahead) || ahead < 0 || ahead > LIMITS.ahead)
    return `Days ahead is a whole number from 0 to ${LIMITS.ahead}.`;
  if (!Number.isFinite(dailyDollars) || dailyDollars < 0 || dailyDollars > LIMITS.dailyDollars)
    return `The daily cap is from $0 to $${LIMITS.dailyDollars}.`;
  const { error } = await (await authClient()).rpc("save_writer_settings", {
    p_writer: writer,
    p_enabled: enabled,
    p_ahead: ahead,
    p_daily_dollars: Math.round(dailyDollars * 100) / 100,
  });
  return refusal(error, "settings");
}

/**
 * An admin asks a writer to write a target again, with a note for that job alone. A target
 * already queued keeps its job with the note replaced; one running keeps its job as it is.
 */
export async function requestWriterJob(writer: string, target: string, note: string) {
  await requireViewer("admin");
  if (!writerById(writer)) return "There is no such writer.";
  if (!isDay(target)) return "Choose a day.";
  const words = note.trim();
  if (words.length > LIMITS.note) return `Write the note in at most ${LIMITS.note} characters.`;
  const { error } = await (await authClient()).rpc("request_writer_job", {
    p_writer: writer,
    p_target: target,
    p_note: words,
  });
  return refusal(error, "request");
}

/** An admin cancels a job still queued; one already running finishes. */
export async function cancelWriterJob(id: string) {
  await requireViewer("admin");
  if (!isUuid(id)) return "Choose a job.";
  const { error } = await (await authClient()).rpc("cancel_writer_job", { p_id: id });
  return refusal(error, "cancel");
}
