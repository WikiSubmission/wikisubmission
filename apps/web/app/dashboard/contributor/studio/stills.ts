"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { browserAuth } from "../../../../lib/auth/client";
import { BUCKET, stillOf, type TeamFile } from "../../../../lib/studio";
import { visual } from "./filing";
import { drawn, look, telling, whole } from "./look";

/** As large as a still is shown: a large card on a sharp screen, and a share card. */
const SIDE = 1280;
/** A picture lighter than this is its own still. */
const LIGHT = 400_000;

/**
 * Looks at a picture or a clip once and keeps its shape and a small still of it, so its page and its
 * tile hold their place and show it at once. A picture with see-through parts, or a light one, keeps
 * its shape alone and goes on being shown as it is.
 */
export async function keepStill(
  a: { id: string; mime: string; bytes: number },
  src: string,
  signal: AbortSignal,
) {
  const { width, height, shots } = await look(src, a.mime, SIDE, signal);
  const db = browserAuth();
  const [best] = shots.length > 1 ? shots.sort((x, y) => telling(y) - telling(x)) : shots;
  const needed = !!best && whole(best) && (a.mime.startsWith("video/") || a.bytes > LIGHT);
  if (needed) {
    const made = await new Promise<Blob | null>((done) => best.toBlob(done, "image/jpeg", 0.85));
    if (!made) throw new Error("No still could be made.");
    const { error } = await db.storage
      .from(BUCKET)
      .upload(stillOf(a.id), made, { contentType: "image/jpeg", cacheControl: "31536000" });
    // One kept before and never said is as good.
    if (error && !/exists|duplicate/i.test(error.message)) throw error;
  }
  const { error } = await db.rpc("show_studio_asset", {
    p_id: a.id,
    p_width: width,
    p_height: height,
    p_still: needed,
  });
  if (error) throw error;
}

/** Capture the exact frame under the player head, including the start of a short clip. */
export async function capture(video: HTMLVideoElement) {
  video.pause();
  if (video.seeking || video.readyState < 2) return null;
  const shot = drawn(video, video.videoWidth, video.videoHeight, SIDE);
  if (!whole(shot)) return null;
  return new Promise<Blob | null>((done) => shot.toBlob(done, "image/jpeg", 0.85));
}

export async function replaceStill(id: string, width: number, height: number, blob: Blob) {
  const db = browserAuth();
  const { error } = await db.storage
    .from(BUCKET)
    .upload(stillOf(id), blob, { contentType: "image/jpeg", cacheControl: "0", upsert: true });
  if (error) return "Could not save this thumbnail.";
  const { error: failed } = await db.rpc("show_studio_asset", {
    p_id: id,
    p_width: width,
    p_height: height,
    p_still: true,
  });
  return failed ? "Could not refresh this thumbnail. Reload the page." : null;
}

/** Those looked at since the site was opened, so one this browser cannot read is not asked again. */
const tried = new Set<string>();

/**
 * Gives the files on a page that came before stills were kept theirs, one after another and unseen,
 * then draws the page again. What fails is left for another browser.
 */
export function useStills(files: readonly TeamFile[], editable: boolean) {
  const router = useRouter();
  const wanting = editable
    ? files.filter((a) => a.src && a.width === null && visual(a) && !tried.has(a.id))
    : [];
  const key = wanting.map((a) => a.id).join(" ");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the files are told apart by their ids
  useEffect(() => {
    if (!key) return;
    const control = new AbortController();
    void (async () => {
      let made = 0;
      for (const { id, mime, bytes, src } of wanting) {
        if (control.signal.aborted) return;
        if (!src || !mime) continue;
        try {
          await keepStill({ id, mime, bytes }, src, control.signal);
          made += 1;
        } catch (error) {
          if (control.signal.aborted) return;
          console.warn("studio: no still for", id, error);
        }
        tried.add(id);
      }
      if (made) router.refresh();
    })();
    return () => control.abort();
  }, [key, router]);
}
