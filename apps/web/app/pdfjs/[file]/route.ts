import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The decoders pdf.js fetches as a document needs them (its `wasmUrl`), served from the package
 * the reader runs, so the version always matches: JBIG2 for a scanned book's pages, OpenJPEG for
 * JPEG 2000 images, QCMS for embedded color profiles, each with the script pdf.js falls back to
 * where WebAssembly is unavailable. Traced into the standalone build by
 * `outputFileTracingIncludes` in next.config.ts.
 */
const FILES: Record<string, string> = {
  "jbig2.wasm": "application/wasm",
  "jbig2_nowasm_fallback.js": "text/javascript",
  "openjpeg.wasm": "application/wasm",
  "openjpeg_nowasm_fallback.js": "text/javascript",
  "qcms_bg.wasm": "application/wasm",
};

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const type = FILES[file];
  if (!type) return new Response(null, { status: 404 });
  const bytes = await readFile(
    join(/*turbopackIgnore: true*/ process.cwd(), "node_modules/pdfjs-dist/wasm", file),
  );
  return new Response(bytes, {
    headers: {
      "Content-Type": type,
      // A redeploy may bring a new pdf.js, so a day, not forever.
      "Cache-Control": "public, max-age=86400",
    },
  });
}
