import { createHash } from "node:crypto";
import { fileHref, isVideo, type StudioFile } from "./index.ts";

/*
 * What a messenger is given of Studio where a link is posted: a mark that changes a card's address
 * with what the card shows, and a clip as a small MP4 to play there. The clip itself will not do: it
 * may be gigabytes, or in a form only its maker's own machine opens.
 */

const digest = (of: unknown) => createHash("sha256").update(JSON.stringify(of)).digest("hex");

type Shown = Pick<StudioFile, "id" | "updated_at">;
/** A messenger keeps the card it first fetched from an address, so the address says which it is. */
export const cardMark = (files: readonly Shown[], ...said: ReadonlyArray<string | null>) =>
  digest([files.map((f) => [f.id, f.updated_at]), said]).slice(0, 8);

/** The largest clip read to make one from. */
const MOST = 300_000_000;
/** The shorter side it is drawn at. */
const SIDE = 480;

type Clip = Pick<StudioFile, "id" | "code" | "mime" | "bytes" | "width" | "height">;

/** The size a clip's preview is drawn at, in the even numbers its picture needs, or null for none. */
export function previewSize(a: Clip): { width: number; height: number } | null {
  if (!isVideo(a) || a.bytes > MOST || !a.width || !a.height) return null;
  const scale = Math.min(1, SIDE / Math.min(a.width, a.height));
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(a.width), height: even(a.height) };
}

/** How much of a clip is shown, in seconds: a sharper one takes the server longer to read. */
export function previewSeconds({ width, height }: Pick<Clip, "width" | "height">): number {
  const points = (width ?? 0) * (height ?? 0);
  return points <= 1_000_000 ? 120 : points <= 2_100_000 ? 60 : 20;
}

/** Changed when the way a preview is made changes. */
const PREVIEW_VERSION = 1;
/** Names what a preview holds. The file at an id is never another one. */
export const previewKey = (a: Clip) =>
  digest([PREVIEW_VERSION, a.id, a.bytes, a.width, a.height]).slice(0, 16);

export const previewHref = (a: Clip): string | null =>
  previewSize(a) ? `${fileHref(a)}/preview.mp4?v=${previewKey(a)}` : null;
