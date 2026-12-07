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

/** How many names Storage is asked to list, and to remove, at a time. */
const BATCH = 100;

/**
 * Removes a recitation's files: every verse's of one sura (`chapter`), or of the whole recitation.
 * The folder is listed first, so a file under any name in it goes with the whole, and a sura's are
 * its own verses' alone (`2-5.mp3`, never `22-5.mp3`). The words of what went wrong, or null; a
 * removal cut short leaves what it had not reached, to be removed again.
 */
export async function removeFiles(reciter: string, chapter?: number): Promise<string | null> {
  const bucket = browserAuth().storage.from(RECITATION_BUCKET);
  const names: string[] = [];
  for (let offset = 0; ; offset += BATCH) {
    const { data, error } = await bucket.list(reciter, {
      limit: BATCH,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) return "Not removed.";
    names.push(...data.filter((f) => f.id !== null).map((f) => f.name));
    if (data.length < BATCH) break;
  }
  const own = chapter === undefined ? null : new RegExp(`^${chapter}-\\d+\\.mp3$`);
  const paths = names.filter((n) => !own || own.test(n)).map((n) => `${reciter}/${n}`);
  for (let i = 0; i < paths.length; i += BATCH) {
    const { error } = await bucket.remove(paths.slice(i, i + BATCH));
    if (error) return "Not every file was removed.";
  }
  return null;
}
