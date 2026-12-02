"use client";

import { browserAuth } from "../../../../../../lib/auth/client";
import { RECITATION_BUCKET } from "../../../../../../lib/quran/recitations";

/** The bucket's own limit, so a file past it is refused by name before it is sent. */
export const LARGEST = 25 * 1024 * 1024;
/**
 * How long a browser or a cache keeps a verse's file: a week for a new one, which nothing replaces
 * often, and an hour for one that replaces a file, so a corrected recitation reaches readers the
 * same day rather than a week later.
 */
export const NEW_MAX_AGE = String(7 * 24 * 60 * 60);
export const REPLACED_MAX_AGE = String(60 * 60);

/** Whether Storage refused an upload because the name is taken. */
export const taken = (error: {
  message: string;
  statusCode?: string | undefined;
  status?: number | undefined;
}) =>
  error.statusCode === "409" ||
  error.status === 409 ||
  /already exists|duplicate/i.test(error.message);

/** Adds or replaces one verse's file as the contributor; the words of what went wrong, or null. */
export async function putVerse(
  reciter: string,
  chapter: number,
  verse: number,
  file: File,
): Promise<string | null> {
  if (file.size > LARGEST) return "Past 25 MB.";
  const path = `${reciter}/${chapter}-${verse}.mp3`;
  const bucket = browserAuth().storage.from(RECITATION_BUCKET);
  let { error } = await bucket.upload(path, file, {
    contentType: "audio/mpeg",
    cacheControl: NEW_MAX_AGE,
    upsert: false,
  });
  if (error && taken(error))
    ({ error } = await bucket.upload(path, file, {
      contentType: "audio/mpeg",
      cacheControl: REPLACED_MAX_AGE,
      upsert: true,
    }));
  return error ? "Not saved." : null;
}

/** Removes one verse's file; the words of what went wrong, or null. */
export async function removeVerse(
  reciter: string,
  chapter: number,
  verse: number,
): Promise<string | null> {
  const { error } = await browserAuth()
    .storage.from(RECITATION_BUCKET)
    .remove([`${reciter}/${chapter}-${verse}.mp3`]);
  return error ? "Not removed." : null;
}
