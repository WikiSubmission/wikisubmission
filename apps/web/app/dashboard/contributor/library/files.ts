import { LIBRARY_MEDIA } from "@ws/db";
import { NO_WORDS } from "@ws/db/contract";
import { browserAuth } from "../../../../lib/auth/client";
import type { SourceInput } from "./actions/works";

/** The files the Library keeps, by extension, from the one list of types it serves. */
const KINDS: Record<string, { kind: string; media: string }> = Object.fromEntries(
  Object.entries(LIBRARY_MEDIA).map(([media, { ext, kind }]) => [ext, { kind, media }]),
);
export const FILE_TYPES = Object.values(LIBRARY_MEDIA)
  .map((m) => `.${m.ext}`)
  .join(",");
/**
 * The bucket allows four gigabytes, but a browser sends a file in one request, and the edge in
 * front of Storage refuses one past 100 MB; a longer recording is hosted with pnpm db
 * library:media, which uploads in pieces.
 */
const LIMIT = 100 * 1024 * 1024;

/**
 * Keep a file in Storage under its own hash, so the same file is kept once however often it is
 * added, and say what it is as a source. A file already kept is used as it is. The answer is the
 * source, or why the file was refused.
 */
export async function storeFile(file: File): Promise<SourceInput | string> {
  const ext = file.name.split(".").at(-1)?.toLowerCase() ?? "";
  const type = KINDS[ext];
  if (!type) return "Choose a PDF, text, subtitle, audio or video file.";
  if (file.size > LIMIT)
    return "Choose a file smaller than 100 MB. A longer recording is hosted from the command line.";
  const bytes = await file.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const path = `files/${hash}.${ext}`;
  const { error } = await browserAuth()
    .storage.from("library")
    .upload(path, file, { contentType: type.media, upsert: false });
  // A file kept already answers that it exists, and is the same file by its hash.
  if (error && !/exists|duplicate/i.test(error.message))
    return "The file could not be kept. Try again.";
  return {
    kind: type.kind,
    label: file.name.slice(0, 500),
    storage_path: path,
    file_hash: hash,
    media_type: type.media,
    size_bytes: file.size,
  };
}

/**
 * Read a kept file's text into the work, as the contributor, replacing the text it had. The answer
 * is why it was not read, or null; `NO_WORDS` where there is nothing in it to read.
 */
export async function extractText(work: string, resource: string, revision: number) {
  const endpoint = process.env.NEXT_PUBLIC_AI_URL;
  if (!endpoint) return "Text extraction is unavailable here.";
  const {
    data: { session },
  } = await browserAuth().auth.getSession();
  if (!session) return "Sign in to read the file's text.";
  const response = await fetch(`${endpoint}?task=library-extract`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ work, resource, revision }),
  });
  const result = await response.json().catch(() => ({}));
  if (response.ok && result.ok) return null;
  // The service before it said this in the words it shares with the dashboard.
  if (/^No readable text/.test(result.message ?? "")) return NO_WORDS;
  return result.message ?? "The text could not be read. Try again.";
}
