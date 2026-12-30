import { namedBy } from "@ws/db";
import { authClient } from "../../../../lib/auth/server";
import { refusal } from "../../../../lib/library/files";
import { everyRow } from "../../../../lib/rows";

/** A moment as WebVTT writes it: hours, minutes, seconds and thousandths. */
const stamp = (seconds: number) => {
  const whole = Math.max(0, seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${s.toFixed(3).padStart(6, "0")}`;
};

/** A cue's text, with the line breaks WebVTT reads as its own. */
const cueText = (body: string) =>
  body
    .replace(/\r?\n+/g, " ")
    .replace(/-->/g, "->")
    .trim();

/**
 * A recording's transcript as a captions track for its player: every timed part of the work's
 * text as one cue, from its moment to the next part's or ten seconds on. Read as the viewer,
 * so a work only its staff may open answers nothing to anyone else. A work with no timed text
 * is an empty track, which the player ignores. A long recording's parts are read a page at a
 * time, past the API's row cap.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ work: string }> }) {
  const { work } = await params;
  const named = namedBy(work);
  if (!named) return refusal(404, "Not found");
  const db = await authClient();
  let parts: { body: string; start_seconds: number | null; end_seconds: number | null }[];
  try {
    parts = await everyRow(
      (from, to) =>
        db
          .from("library_text_parts")
          .select("position,body,start_seconds,end_seconds,library_works!inner()")
          .eq(named.by === "id" ? "work_id" : "library_works.code", named.key)
          .eq("location_kind", "time")
          .order("position")
          .order("id")
          .range(from, to),
      `library captions ${work}`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return refusal(503, "The Library is unavailable. Try again.");
  }
  const cues = parts.map((p, i, all) => {
    const start = Number(p.start_seconds ?? 0);
    const next = all[i + 1];
    const end = Number(p.end_seconds ?? (next ? next.start_seconds : null) ?? start + 10);
    return `${stamp(start)} --> ${stamp(Math.max(end, start + 0.5))}\n${cueText(p.body)}`;
  });
  return new Response(`WEBVTT\n\n${cues.join("\n\n")}\n`, {
    headers: {
      "content-type": "text/vtt; charset=utf-8",
      "cache-control": "private, max-age=3600",
    },
  });
}
