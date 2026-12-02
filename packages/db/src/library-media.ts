/**
 * The files the Library keeps, by media type: the extension a download is saved with and the
 * source kind it is. The site serves every kept file from its own origin, so nothing a browser
 * would run (HTML, SVG, script) is here. The check on `library_resources.media_type` and the
 * bucket's allowed types name the same list, and the test holds the migration to it.
 */
export const LIBRARY_MEDIA = {
  "application/pdf": { ext: "pdf", kind: "pdf" },
  "text/plain": { ext: "txt", kind: "text" },
  "text/markdown": { ext: "md", kind: "text" },
  "text/vtt": { ext: "vtt", kind: "transcript" },
  "application/x-subrip": { ext: "srt", kind: "transcript" },
  "audio/mpeg": { ext: "mp3", kind: "audio" },
  "audio/mp4": { ext: "m4a", kind: "audio" },
  "audio/ogg": { ext: "ogg", kind: "audio" },
  "audio/wav": { ext: "wav", kind: "audio" },
  "audio/flac": { ext: "flac", kind: "audio" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
  "video/quicktime": { ext: "mov", kind: "video" },
} as const;

export type LibraryMediaType = keyof typeof LIBRARY_MEDIA;

/** What a stored media type is, or null for one the Library does not keep. */
export const libraryMedia = (type: string | null | undefined) =>
  type && Object.hasOwn(LIBRARY_MEDIA, type) ? LIBRARY_MEDIA[type as LibraryMediaType] : null;
