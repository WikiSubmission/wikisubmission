// The files a contributor adds to the library bucket as a source: text, Markdown, subtitles, PDF.

import { captions, paragraphs, stamp, windows } from "../text.ts";
import {
  bucketFiles,
  FILE_TYPES,
  fileMaterial,
  LIBRARY_BUCKET,
  pagePassages,
  pdfPieces,
  type Reader,
  titleFromName,
} from "./common.ts";

/**
 * Files added to the library bucket. Text and Markdown are cut by paragraph, SRT and WebVTT by
 * caption with timestamps, PDF by page. A Markdown file's first heading is its title; otherwise
 * the file name is. A folder is kept as the file's collection.
 */
export const files: Reader = async function* (db) {
  for await (const f of bucketFiles(db)) {
    const ext = f.path.split(".").at(-1)?.toLowerCase() ?? "";
    if (!(FILE_TYPES as readonly string[]).includes(ext)) continue;
    if (f.path.startsWith("retained/") || /^[0-9a-f-]{36}\//.test(f.path)) continue;
    const folder = f.path.includes("/") ? f.path.split("/").slice(0, -1).join("/") : null;
    let title = titleFromName(f.path);
    let fileBytes: Promise<Uint8Array> | undefined;
    const bytes = () =>
      (fileBytes ??= db.storage
        .from(LIBRARY_BUCKET)
        .download(f.path)
        .then(({ data, error }) => {
          if (error || !data) throw new Error(`${f.path}: ${error?.message ?? "no data"}`);
          return data.arrayBuffer().then((b) => new Uint8Array(b));
        }));
    yield {
      key: f.path,
      get title() {
        return title;
      },
      meta: { path: f.path, type: ext, size: f.size, ...(folder ? { collection: folder } : {}) },
      fingerprint: `${f.etag}:${f.size}`,
      artifact: async () => ({
        bytes: await bytes(),
        name: f.path.split("/").at(-1) ?? f.path,
        kind: ext === "pdf" ? "pdf" : ["srt", "vtt"].includes(ext) ? "transcript" : "text",
        media_type: ext === "pdf" ? "application/pdf" : "text/plain",
      }),
      material: async () => {
        const content = await bytes();
        const heading =
          ext === "md"
            ? new TextDecoder()
                .decode(content)
                .match(/^#\s+(.+)$/m)?.[1]
                ?.trim()
            : undefined;
        if (heading) title = heading;
        return fileMaterial(content, f.path);
      },
      passages: async () => {
        const { data, error } = await db.storage.from(LIBRARY_BUCKET).download(f.path);
        if (error || !data) throw new Error(`${f.path}: ${error?.message ?? "no data"}`);
        if (ext === "pdf")
          return pagePassages(await pdfPieces(new Uint8Array(await data.arrayBuffer())), title);
        const text = await data.text();
        if (ext === "srt" || ext === "vtt") {
          return windows(captions(text)).map((w) => ({
            body: w.text,
            locator: w.at !== undefined ? stamp(w.at) : "",
            meta: w.at !== undefined ? { start: w.at } : {},
            context: title,
          }));
        }
        const heading = ext === "md" ? text.match(/^#\s+(.+)$/m)?.[1]?.trim() : undefined;
        if (heading) title = heading;
        return pagePassages(paragraphs(text.replace(/^#+\s+/gm, "")), title).map((p) => ({
          ...p,
          locator: "",
          meta: {},
        }));
      },
    };
  }
};
