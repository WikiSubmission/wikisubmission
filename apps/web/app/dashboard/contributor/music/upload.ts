// A file sent from this computer straight to the music's bucket, as the contributor signed in.

import { browserAuth } from "../../../../lib/auth/client";
import { MUSIC_BUCKET, MUSIC_LARGEST, PICTURE_TYPES, TRACK_TYPES } from "../../../../lib/music";

type Types = Readonly<Record<string, string>>;

/** A file's type as the bucket takes it, by its own type or, failing that, its extension. */
function typed(file: File, types: Types) {
  if (types[file.type]) return { type: file.type, ext: types[file.type] as string };
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = Object.keys(types).find((t) => types[t] === ext);
  return type ? { type, ext } : null;
}

export const RECORDINGS = TRACK_TYPES;
export const PICTURES = PICTURE_TYPES;
/** What a file field takes, by type and by extension. */
export const accepting = (types: Types) =>
  [...Object.keys(types), ...new Set(Object.values(types).map((e) => `.${e}`))].join(",");

/** Why a file cannot be taken, or null; asked before anything is made for it. */
export function refusal(file: File, types: Types): string | null {
  if (!typed(file, types))
    return `Not a file this can take: ${[...new Set(Object.values(types))].join(", ")}.`;
  return file.size > MUSIC_LARGEST ? "At most 50 MB." : null;
}

/**
 * Sends a file to `folder` under a new name, so no cache keeps the one it replaces, and answers
 * where it is.
 */
export async function sendFile(
  folder: string,
  file: File,
  types: Types,
  bucket: string = MUSIC_BUCKET,
): Promise<{ path: string } | { error: string }> {
  const why = refusal(file, types);
  const as = typed(file, types);
  if (why || !as) return { error: why ?? "Not a file this can take." };
  const path = `${folder}/${crypto.randomUUID()}.${as.ext}`;
  // A file is sent under its own type whatever `contentType` says, and some have none.
  const sent = file.slice(0, file.size, as.type);
  const { error } = await browserAuth()
    .storage.from(bucket)
    .upload(path, sent, { contentType: as.type, cacheControl: "31536000", upsert: false });
  return error ? { error: "Not sent. Try again." } : { path };
}

/** How long a recording runs, in seconds, as this browser reads it. */
export function recordingLength(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    const done = () => URL.revokeObjectURL(url);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      done();
      if (Number.isFinite(audio.duration) && audio.duration > 0) resolve(audio.duration);
      else reject(new Error("no length"));
    };
    audio.onerror = () => {
      done();
      reject(new Error("unreadable"));
    };
    audio.src = url;
  });
}
