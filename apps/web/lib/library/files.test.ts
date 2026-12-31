import assert from "node:assert/strict";
import { test } from "node:test";
import {
  byteRange,
  errorDetail,
  etagMatches,
  fileAddress,
  fileCache,
  fileDisposition,
  fileEtag,
  fileHref,
  fileName,
  fileType,
  linkHostable,
  linkKindFor,
  satisfiable,
  storagePath,
} from "./files.ts";

test("a download is saved under the work's title with the file's extension", () => {
  assert.equal(
    fileName("Quran: The Final Testament", "", "application/pdf", "files/a.pdf"),
    "Quran: The Final Testament.pdf",
  );
  assert.equal(fileName("Sermon.mp4", "", "video/mp4", "files/a.mp4"), "Sermon.mp4");
  assert.equal(fileName(null, "Stored copy", "text/vtt", "files/a.vtt"), "Stored copy.vtt");
  assert.equal(fileName(null, null, null, "files/a.bin"), "file.bin");
  assert.equal(fileName('a"b\\c/d\r\ne', "", null, "files/x"), "a_b_c_d__e");
});

test("a file's address carries the work's title after its code", () => {
  const file = {
    code: "M4X7QT",
    label: "",
    media_type: "application/pdf",
    storage_path: "files/a.pdf",
  };
  assert.equal(
    fileHref(file, "Quran: The Final Testament"),
    "/library/file/M4X7QT/Quran%3A%20The%20Final%20Testament.pdf",
  );
  assert.equal(fileHref(file, "Sermon", true), "/library/file/M4X7QT/Sermon.pdf?download");
  assert.equal(fileAddress(file), "/library/file/M4X7QT");
  assert.equal(fileAddress(file, "a-work"), "/library/file/M4X7QT?link=a-work");
});

test("only a kept type is shown in place, and text says its encoding", () => {
  assert.deepEqual(fileType("application/pdf"), { type: "application/pdf", inline: true });
  assert.deepEqual(fileType("text/plain"), { type: "text/plain; charset=utf-8", inline: true });
  assert.deepEqual(fileType("text/html"), { type: "application/octet-stream", inline: false });
  assert.deepEqual(fileType(null), { type: "application/octet-stream", inline: false });
});

test("the disposition names the file in UTF-8", () => {
  assert.equal(
    fileDisposition("Ayah 2:255.pdf", true),
    "inline; filename*=UTF-8''Ayah%202%3A255.pdf",
  );
  assert.equal(fileDisposition("a.pdf", false), "attachment; filename*=UTF-8''a.pdf");
});

test("a public file is cached for an hour and anything else is private", () => {
  assert.equal(fileCache(true), "public, max-age=300");
  assert.equal(fileCache(false), "private, no-store");
});

test("a validator matches a list, a weak tag, or a star", () => {
  const etag = fileEtag("abc");
  assert.equal(etag, '"abc"');
  assert.equal(fileEtag(null), null);
  assert.equal(etagMatches('"abc"', etag), true);
  assert.equal(etagMatches('"x", W/"abc"', etag), true);
  assert.equal(etagMatches("*", etag), true);
  assert.equal(etagMatches('"x"', etag), false);
  assert.equal(etagMatches(null, etag), false);
  assert.equal(etagMatches('"abc"', null), false);
});

test("a Storage path keeps its slashes and encodes each segment", () => {
  assert.equal(
    storagePath("library", "files/a b#.pdf"),
    "/storage/v1/object/authenticated/library/files/a%20b%23.pdf",
  );
});

test("a range is satisfiable only inside the file", () => {
  assert.equal(satisfiable("bytes=0-99", 100), true);
  assert.equal(satisfiable("bytes=99-", 100), true);
  assert.equal(satisfiable("bytes=0-999", 100), true);
  assert.equal(satisfiable("bytes=-50", 100), true);
  assert.equal(satisfiable("bytes=100-", 100), false);
  assert.equal(satisfiable("bytes=-0", 100), false);
  assert.equal(satisfiable("bytes=9-3", 100), false);
  assert.equal(satisfiable("bytes=0-", 0), false);
});

test("a link is hostable when it is a kept kind of file on a public https host", () => {
  assert.deepEqual(linkHostable("https://cdn.wikisubmission.org/books/quran.pdf"), {
    media: "application/pdf",
    ext: "pdf",
    kind: "pdf",
    name: "quran.pdf",
  });
  assert.equal(linkHostable("https://www.youtube.com/watch?v=abc")?.kind, undefined);
  assert.equal(linkHostable("http://cdn.wikisubmission.org/a.pdf"), null);
  assert.equal(linkHostable("https://10.0.0.1/a.pdf"), null);
  assert.equal(linkHostable("https://storage.railway.internal/a.pdf"), null);
  assert.equal(linkHostable("https://localhost/a.pdf"), null);
  assert.equal(linkHostable("https://masjidtucson.org/audio/talk.mp3")?.kind, "audio");
  assert.equal(linkHostable(null), null);
});

test("a YouTube address is a video link; any other says nothing of its kind", () => {
  assert.equal(linkKindFor("https://www.youtube.com/watch?v=abc"), "video");
  assert.equal(linkKindFor("https://youtu.be/abc"), "video");
  assert.equal(linkKindFor("https://masjidtucson.org/publications"), null);
  assert.equal(linkKindFor("not a url"), null);
});

test("an error's body is read only so far, and a stalled one is cut off", async () => {
  const huge = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(new TextEncoder().encode("x".repeat(1024)));
    },
  });
  assert.equal((await errorDetail(huge, () => undefined)).length, 4096);

  const small = new Response("Object not found").body;
  assert.equal(await errorDetail(small, () => undefined), "Object not found");
  assert.equal(await errorDetail(null, () => undefined), "");

  // A body that sends a little then nothing ends when the abort cuts it.
  let stop: () => void = () => undefined;
  const stalled = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("partial"));
      stop = () => controller.error(new Error("aborted"));
    },
  });
  const read = errorDetail(stalled, () => stop());
  stop();
  assert.equal(await read, "partial");
});

test("the framework keeps the length a file's route sets, so a player can ask for byte ranges", async () => {
  // Next drops every route's own content-length from 16.4.5 on; the CDN then serves no byte range
  // of a recording and no player starts it. patches/next.patch keeps it, and this reads the
  // installed framework, so an upgrade the patch no longer covers fails here, not in the players. The smoke suite
  // asks the built server itself: HEAD, a 206 with its Content-Range, a seek and a 416.
  const { readFile } = await import("node:fs/promises");
  const { createRequire } = await import("node:module");
  // Both copies: the server runs the CommonJS one, and the bundler builds routes from the ESM one.
  const resolve = createRequire(import.meta.url).resolve;
  for (const copy of [
    "next/dist/server/send-response.js",
    "next/dist/esm/server/send-response.js",
  ]) {
    const source = await readFile(resolve(copy), "utf8");
    const forbidden = /FORBIDDEN_HEADERS\s*=\s*\[([^\]]*)\]/.exec(source)?.[1];
    assert.ok(forbidden !== undefined, `${copy} no longer lists the headers it drops`);
    assert.ok(!/content-length/.test(forbidden), `${copy} strips a route's content-length`);
  }
});

test("a range is read as its first and last byte", () => {
  assert.deepEqual(byteRange("bytes=0-1", 100), { start: 0, end: 1 });
  assert.deepEqual(byteRange("bytes=90-", 100), { start: 90, end: 99 });
  assert.deepEqual(byteRange("bytes=90-500", 100), { start: 90, end: 99 });
  assert.deepEqual(byteRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(byteRange("bytes=-500", 100), { start: 0, end: 99 });
  for (const range of ["bytes=100-", "bytes=5-2", "bytes=-0", "bytes=0-1,4-5", "chars=0-1", ""])
    assert.equal(byteRange(range, 100), null, range);
});
