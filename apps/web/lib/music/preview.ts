import { createHash } from "node:crypto";
import { satisfiable } from "../library/files.ts";
import { trackHref } from "./index.ts";

/*
 * A track's preview: its card with the recording playing, as an MP4 under the track's own address,
 * which a messenger plays where the link is posted. It is made when asked for and never stored
 * (`preview-file.ts`), so there is none to make ahead, and none left when a track goes.
 */

/**
 * The longest track given one, in seconds. Messages takes ten megabytes at most, and past this the
 * sound would have to be too thin to fit.
 */
export const PREVIEW_LONGEST = 12 * 60;

/** Changed when the way a preview is made changes, as `CARD_VERSION` is when a card's look does. */
const PREVIEW_VERSION = 1;

/** What a preview shows and plays, all of it read from the track. */
export interface Previewed {
  slug: string;
  title: string;
  artists: ReadonlyArray<{ name: string }>;
  artwork: string | null;
  genre: { name: string } | null;
  released: string | null;
  src: string;
  duration: number;
}

/** Names what a preview holds, so one made before the track changed is never taken for this one. */
export const previewKey = (t: Previewed) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        PREVIEW_VERSION,
        t.title,
        t.artists.map((a) => a.name),
        t.artwork,
        t.genre?.name ?? null,
        t.released,
        t.src,
      ]),
    )
    .digest("hex")
    .slice(0, 16);

/**
 * A preview's address, or null for a track too long to have one. A messenger keeps the video it
 * first fetched from an address, so the address changes with what the preview holds; the route reads
 * the track alone.
 */
export const previewHref = (t: Previewed): string | null =>
  t.duration > 0 && t.duration <= PREVIEW_LONGEST
    ? `${trackHref(t.slug)}/preview.mp4?v=${previewKey(t)}`
    : null;

/** The bytes a range names in a file, first and last, or null for one that falls outside it. */
export function byteRange(range: string, size: number): { start: number; end: number } | null {
  if (!satisfiable(range, size)) return null;
  const [, from = "", to = ""] = /^bytes=(\d*)-(\d*)$/.exec(range) ?? [];
  if (from === "") return { start: Math.max(0, size - Number(to)), end: size - 1 };
  return { start: Number(from), end: to === "" ? size - 1 : Math.min(Number(to), size - 1) };
}
