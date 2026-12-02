import type { WsClient } from "@ws/db";

/** A line of a recording's transcript and the second it starts (`library_text_parts`, timed). */
export interface TranscriptCue {
  position: number;
  body: string;
  start: number;
}

/**
 * The line being said at `at`: the last that has started, by its place in `cues`, or -1 before
 * the first. The lines are in order, so it is found by halving rather than read through.
 */
export function currentCue(cues: readonly TranscriptCue[], at: number): number {
  let low = 0;
  let high = cues.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if ((cues[mid]?.start ?? 0) <= at) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}

/** How many lines are read at a time, under the API's row cap. */
const PAGE = 1000;

/**
 * A recording's transcript, as the viewer may read it: every timed part of its text in order, a
 * page at a time past the API's row cap. A part with no moment is left out.
 */
export async function transcriptCues(db: WsClient, work: string): Promise<TranscriptCue[]> {
  const rows: Array<{ position: number; body: string; start_seconds: number | null }> = [];
  for (;;) {
    const { data, error } = await db
      .from("library_text_parts")
      .select("position, body, start_seconds")
      .eq("work_id", work)
      .eq("location_kind", "time")
      .order("position")
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows.flatMap((r) =>
    r.start_seconds === null
      ? []
      : [{ position: r.position, body: r.body, start: Number(r.start_seconds) }],
  );
}
